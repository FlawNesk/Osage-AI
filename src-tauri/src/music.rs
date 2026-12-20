//! Orchestra. Only the output mix enters the analyser, only measurements leave it.
use rustfft::{num_complex::Complex, Fft, FftPlanner};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, VecDeque},
    sync::{Arc, Mutex, MutexGuard},
    time::{Duration, Instant},
};
use tokio::sync::oneshot;

fn remember<T>(history: &mut VecDeque<T>, limit: usize, value: T) {
    if history.len() == limit {
        history.pop_front();
    }
    history.push_back(value);
}

fn norm(values: &[f64]) -> f64 {
    values.iter().map(|v| v * v).sum::<f64>().sqrt()
}

fn rounded(v: f64) -> f64 {
    (v * 1000.).round_ties_even() / 1000.
}

// The smallest FFT bin at or above each boundary. Low sample rates can put
// several cuts at the same bin, including one past the Nyquist bin.
fn cuts<const N: usize>(hz: &[f64], edges: [f64; N]) -> [usize; N] {
    edges.map(|edge| hz.partition_point(|&bin| bin < edge))
}

#[derive(Default)]
struct Tempo {
    flux: VecDeque<f64>,
    intervals: VecDeque<u64>,
    votes: VecDeque<i32>,
    bpm: i32,
    missed: u64,
}

impl Tempo {
    fn uniform(&self) -> bool {
        self.intervals.len() >= 4
            && self.intervals.iter().max().unwrap() - self.intervals.iter().min().unwrap() <= 2
    }

    fn estimate(&self) -> i32 {
        let n = self.flux.len();
        if n < 110 || self.flux.iter().copied().fold(0., f64::max) < 0.04 {
            return 0;
        }
        let mean = self.flux.iter().sum::<f64>() / n as f64;
        let sd = (self.flux.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / n as f64).sqrt();
        let floor = mean + (sd * 0.28).min(mean * 0.23);
        let x: Vec<_> = self.flux.iter().map(|v| (v - floor).max(0.)).collect();
        let max = x.iter().copied().fold(0., f64::max);
        if x.iter().filter(|&&v| v > max * 0.25).count() < 3 {
            return 0;
        }
        let mut smooth = vec![0.; n + 4];
        for (i, v) in x.iter().enumerate() {
            for (j, w) in [0.22, 0.67, 1., 0.67, 0.22].iter().enumerate() {
                smooth[i + j] += v * w;
            }
        }
        let x = &mut smooth[2..n + 2];
        let mean = x.iter().sum::<f64>() / n as f64;
        x.iter_mut().for_each(|v| *v -= mean);
        // Only the first two multiples of the candidate periods are needed.
        let mut corr = [0.; 109];
        for (lag, value) in corr.iter_mut().enumerate() {
            *value = x.iter().zip(&x[lag..]).map(|(a, b)| a * b).sum();
        }
        let power = corr[0];
        if power < 1e-6 {
            return 0;
        }
        corr.iter_mut().for_each(|v| *v /= power);
        let uniform = self.uniform();
        let start = if uniform { 13 } else { 15 };
        let mut peaks: Vec<_> = (start..55)
            .filter(|&p| corr[p] >= 0.22_f64.max(corr[p - 1]).max(corr[p + 1]))
            .map(|p| (p, corr[p] + 0.38 * corr[2 * p]))
            .collect();
        let best = peaks.iter().map(|p| p.1).fold(f64::NEG_INFINITY, f64::max);
        peaks.retain(|p| p.1 >= best * 0.86);
        let Some(&(mut p, _)) = peaks.first() else {
            return 0;
        };
        if uniform && self.intervals.len() >= 8 {
            let gap = self.intervals.iter().sum::<u64>() as f64 / self.intervals.len() as f64;
            if gap < 13. {
                let expected = gap * if gap < 8. { 4. } else { 2. };
                let dist = |i: usize| (i as f64 - expected).abs();
                let closest = peaks
                    .iter()
                    .map(|p| p.0)
                    .min_by(|&a, &b| dist(a).total_cmp(&dist(b)))
                    .unwrap();
                if dist(closest) <= 1. {
                    p = closest;
                }
            }
        }
        let (a, b, c) = (corr[p - 1], corr[p], corr[p + 1]);
        let adjustment = (c - a) / (2. * (2. * b - a - c)).max(1e-8);
        let bpm = (3000. / (p as f64 + adjustment)).round_ties_even();
        if uniform {
            let skip = usize::from(
                self.intervals
                    .iter()
                    .skip(1)
                    .all(|v| *v == self.intervals[1]),
            );
            let measured = 3000. * (self.intervals.len() - skip) as f64
                / self.intervals.iter().skip(skip).sum::<u64>() as f64;
            if (measured - bpm).abs() < 3. {
                return measured.round_ties_even() as i32;
            }
        }
        bpm as i32
    }

    fn stabilize(&mut self, value: i32) {
        remember(&mut self.votes, 6, value);
        self.missed = if value == 0 { self.missed + 1 } else { 0 };
        if self.missed >= 7 {
            self.bpm = 0;
        }
        if value == 0 || (self.bpm - value).abs() <= 2 {
            if value != 0 && self.votes.iter().filter(|&&v| v == value).count() >= 5 {
                self.bpm = value;
            }
            return;
        }
        let mut group: Vec<_> = self
            .votes
            .iter()
            .copied()
            .filter(|&v| v != 0 && (v - value).abs() as f64 <= 2_f64.max(value as f64 * 0.022))
            .collect();
        let octave = (value * 2 - self.bpm).abs() <= 4 || (value - self.bpm * 2).abs() <= 4;
        let required = if self.bpm == 0 {
            2
        } else if !self.uniform() && (value - self.bpm).abs() * 10 > self.bpm {
            6
        } else if octave {
            5
        } else {
            4
        };
        if group.len() >= required {
            group.sort_unstable();
            let center = group[group.len() / 2];
            if (center - self.bpm).abs() > 2 {
                self.bpm = center;
                self.votes.clear();
            }
        }
    }
}

type Pulse = (u64, f64);

#[derive(Default)]
struct VocalPhrase {
    age: u64,
    absence: u64,
    duration: u64,
    evidence: VecDeque<f64>,
    center: f64,
    last: f64,
    active: bool,
    candidate: bool,
    intro: bool,
    threshold: f64,
    last_kick: Option<u64>,
    rapid: u64,
}

impl VocalPhrase {
    fn update(&mut self, frame: u64, hz: f64, confidence: f64, kick: Option<Pulse>) -> bool {
        self.age += 1;
        if kick.is_some_and(|(at, weight)| at == frame && weight >= 0.28) {
            self.rapid = if self
                .last_kick
                .is_some_and(|t| (4..=12).contains(&(frame - t)))
            {
                self.rapid + 1
            } else {
                0
            };
            self.last_kick = Some(frame);
        }
        let burst = self.rapid >= 2 && self.last_kick.is_some_and(|t| frame - t < 15);
        let threshold = if self.active || self.duration != 0 {
            self.threshold * if self.active { 0.82 } else { 0.94 }
        } else if self.center == 0. {
            350.
        } else {
            (self.center * 1.22).clamp(312., 390.)
        };
        let reliable = confidence >= if self.active { 0.21 } else { 0.32 };
        let high = reliable && hz >= threshold && !burst;
        if high {
            if self.duration == 0 {
                self.threshold = threshold;
                self.candidate = true;
                self.intro = self.age <= 150;
            }
            let continuous = self.last == 0. || (hz / self.last).log2().abs() < 0.43;
            self.last = hz;
            remember(
                &mut self.evidence,
                18,
                if continuous { confidence } else { 0. },
            );
            self.absence = 0;
        } else {
            self.absence += 1;
            if self.duration != 0 {
                remember(&mut self.evidence, 18, 0.);
            }
            if reliable && !self.active && !burst {
                self.center = if self.center == 0. {
                    hz
                } else {
                    0.95 * self.center + 0.05 * hz
                };
            }
        }
        if burst || self.absence >= if self.active { 12 } else { 7 } {
            self.active = false;
            self.candidate = false;
            self.duration = 0;
            self.last = 0.;
            self.evidence.clear();
        }
        if self.candidate {
            self.duration += 1;
            let minimum = if self.intro { 8 } else { 12 };
            let n = self.evidence.len() as f64;
            if self.duration >= minimum
                && high
                && self.evidence.iter().filter(|&&v| v > 0.).count() as f64 >= 0.78 * n
                && self.evidence.iter().sum::<f64>() >= 0.39 * n
            {
                self.active = true;
                self.candidate = false;
            } else if self.duration >= 21 {
                self.candidate = false;
            }
        }
        self.active
    }
}

const FLOORS: [f64; 5] = [0.18, 0.22, 0.12, 0.27, 0.27];
const PARTS: [&str; 5] = ["bumbo", "caixa", "pratos", "esquerda", "direita"];

struct Sections {
    bands: [usize; 5],
    hz: Vec<f64>,
    history: Vec<[f64; 5]>,
    cursor: usize,
    fundamentals: [f64; 35],
    harmonics: [[usize; 8]; 35],
    weights: [f64; 8],
    steady: Vec<f64>,
    central: Vec<f64>,
    peaks: Vec<f64>,
    previous: [f64; 5],
    floor: [f64; 5],
    peak: [f64; 5],
    events: BTreeMap<&'static str, Pulse>,
    periods: VecDeque<u64>,
    period: u64,
    phrase: VocalPhrase,
    f0: f64,
    confidence: f64,
}

impl Sections {
    fn new(hz: &[f64]) -> Self {
        let bands = cuts(hz, [35., 165., 1300., 3800., 14500.]);
        let n = bands[3];
        let fundamentals = std::array::from_fn(|i| 110. * 2_f64.powf(i as f64 / 12.));
        let harmonics = fundamentals.map(|f| {
            std::array::from_fn(|i| (f * (i + 1) as f64 / hz[1]).round_ties_even() as usize)
        });
        Self {
            bands,
            hz: hz[..n].to_vec(),
            history: vec![[0.; 5]; n],
            cursor: 0,
            fundamentals,
            harmonics,
            weights: std::array::from_fn(|i| 1. / ((i + 1) as f64).sqrt()),
            steady: vec![0.; n],
            central: vec![0.; n],
            peaks: vec![0.; n],
            previous: [0.; 5],
            floor: [0.; 5],
            peak: FLOORS,
            events: BTreeMap::new(),
            periods: VecDeque::new(),
            period: 0,
            phrase: VocalPhrase::default(),
            f0: 0.,
            confidence: 0.,
        }
    }

    fn pause(&mut self) {
        self.history.fill([0.; 5]);
        self.cursor = 0;
        self.previous = [0.; 5];
        self.floor = [0.; 5];
        self.events.clear();
        self.phrase = VocalPhrase::default();
        self.f0 = 0.;
        self.confidence = 0.;
    }

    fn reset(&mut self) {
        self.pause();
        self.peak = FLOORS;
        self.periods.clear();
        self.period = 0;
    }

    // The causal five-frame median rejects brief drum hits. Shared harmonics
    // in the centre of the mix contribute to the probable vocal line.
    fn melody(&mut self, mid: &[f64], side: &[f64]) -> Value {
        let n = self.hz.len();
        let low = self.bands[1];
        for i in 0..n {
            self.history[i][self.cursor] = mid[i];
            let mut five = self.history[i];
            five.sort_unstable_by(f64::total_cmp);
            self.steady[i] = mid[i].min(five[2]);
            self.central[i] =
                (self.steady[i] - 0.85 * side[i]).max(0.) * if i < low { 0.38 } else { 1. };
        }
        self.cursor = (self.cursor + 1) % 5;
        for i in 0..n {
            let local = &self.central[i.saturating_sub(3)..(i + 4).min(n)];
            self.peaks[i] = (self.central[i] - 0.85 * local.iter().sum::<f64>() / 7.).max(0.);
        }
        let mut best = -1.;
        let mut f0 = 0.;
        let mut line = [0.; 8];
        for (&f, indices) in self.fundamentals.iter().zip(&self.harmonics) {
            let series = indices.map(|k| {
                if k + 1 >= n {
                    return 0.;
                }
                self.peaks[k].max(0.8 * self.peaks[k - 1].max(self.peaks[k + 1]))
            });
            let rest: f64 = series[1..]
                .iter()
                .zip(&self.weights[1..])
                .map(|(x, w)| x * w)
                .sum();
            let mut score = (series[0] * rest).sqrt();
            if self.f0 > 0. {
                score *= 1. + 0.22 * (-50. * (f / self.f0).log2().powi(2)).exp();
            }
            if score > best {
                best = score;
                f0 = f;
                line = series;
            }
        }
        let support = (4. * best / (norm(&self.central) + 1e-6)).min(1.);
        let voice = 1. - (-7.5 * best * support).exp();
        self.f0 = if voice > 0.08 { f0 } else { 0. };
        let prominence = norm(&line) / (norm(&self.peaks) + 1e-7);
        let partials = line[1..].iter().filter(|&&x| x > 0.105 * line[0]).count();
        self.confidence =
            (voice * 1.65).min(1.) * (prominence * 1.9).min(1.) * (partials as f64 / 2.).min(1.);

        // Attenuate that series before estimating the accompaniment.
        let mut power = 0.;
        let mut moment = 0.;
        for (i, &s) in side.iter().enumerate().take(n).skip(low) {
            let hz = self.hz[i];
            let distance = (hz - f0 * (hz / f0).round_ties_even().max(1.)).abs();
            let mask = support * (-0.5 * ((distance - 22.).max(0.) / 34.).powi(2)).exp();
            let p = (self.steady[i] * (1. - mask)).powi(2) + s * s;
            power += p;
            moment += hz * p;
        }
        let centroid = moment / (power + 1e-9);
        json!({
            "voz": rounded(voice),
            "canto": if self.f0 > 0. { rounded((f0 / 285.).log2().tanh()) } else { 0. },
            "melodia": rounded(1. - (-2.25 * power.sqrt()).exp()),
            "nota": rounded((centroid.max(1.) / 650.).log2().tanh())
        })
    }

    fn analyze(&mut self, frame: u64, mid: &[f64], side: &[f64], channels: [f64; 2]) -> Value {
        let [g, m, bright, a, end] = self.bands;
        let mut parts = self.melody(mid, side);
        let total: Vec<_> = mid.iter().zip(side).map(|(c, s)| c.hypot(*s)).collect();
        let bass = norm(&total[g..m]);
        let body = norm(&total[m..a]);
        let width = total[m..a].iter().sum::<f64>() / ((a - m) as f64).sqrt() / (body + 1e-8);
        let snare =
            (0.25 * body + 0.75 * norm(&total[bright..a])) * ((width - 0.40) * 3.).clamp(0., 1.);
        let values = [bass, snare, norm(&total[a..end]), channels[0], channels[1]];
        for (i, &value) in values.iter().enumerate() {
            let name = PARTS[i];
            let previous = self.previous[i];
            let rise = (value - (0.65 * self.floor[i] + 0.35 * previous)).max(0.);
            self.peak[i] = (self.peak[i] * 0.996).max(value).max(FLOORS[i]);
            self.floor[i] += 0.18 * (value - self.floor[i]);
            let strength = (value * rise).sqrt() / self.peak[i].powf(0.68);
            if i == 0 && bass < 0.25 * body && self.previous == [0.; 5] {
                continue;
            }
            let threshold = if i == 0 && value > 2. * previous {
                0.095
            } else {
                0.16
            };
            if rise < threshold * self.peak[i] || value < previous * 1.08 || strength < 0.105 {
                continue;
            }
            let weight = rounded((strength * 1.09).min(1.).powf(0.83));
            let gap = if i == 0 && weight >= 0.32 && value > 1.6 * previous {
                4
            } else {
                [9, 6, 4, 6, 6][i]
            };
            if let Some(&(last, old)) = self.events.get(name) {
                let delta = frame - last;
                if delta < gap {
                    if delta <= 2 && weight > old {
                        self.events.insert(name, (last, weight));
                    }
                    continue;
                }
                if i == 0 {
                    if (12..=65).contains(&delta) {
                        remember(&mut self.periods, 3, delta * 20);
                        let mut periods: Vec<_> = self.periods.iter().copied().collect();
                        periods.sort_unstable();
                        self.period = periods[periods.len() / 2];
                    } else if delta > 65 {
                        self.periods.clear();
                        self.period = 0;
                    }
                }
            }
            self.events.insert(name, (frame, weight));
        }
        self.previous = values;
        parts["baixo"] = json!(rounded(
            1. - (-1.56 * self.floor[0] / self.peak[0].powf(0.4)).exp()
        ));
        parts["aura"] = json!(self.phrase.update(
            frame,
            self.f0,
            self.confidence,
            self.events.get("bumbo").copied()
        ));
        parts
    }
}

type Bin = Complex<f64>;

struct Analysis {
    step: usize,
    window: Vec<f64>,
    mid: Vec<f64>,
    side: Vec<f64>,
    fft: Arc<dyn Fft<f64>>,
    scratch: Vec<Bin>,
    mid_fft: Vec<Bin>,
    side_fft: Vec<Bin>,
    bands: [usize; 4],
    split: usize,
    edges: [usize; 33],
    weights: Vec<f64>,
    heights: Vec<f64>,
    center: Vec<f64>,
    lateral: Vec<f64>,
    magnitude: Vec<f64>,
    previous: Vec<f64>,
    bars: [f64; 32],
    sections: Sections,
    tempo: Tempo,
    level: f64,
    reference: f64,
    energy: f64,
    beat: u64,
    frame: u64,
    silent: u64,
}

impl Analysis {
    fn new(rate: u32) -> Self {
        let rate = rate as f64;
        let step = (rate / 50.).round_ties_even() as usize;
        let len = step * 2;
        let window = (0..len)
            .map(|i| 0.5 - 0.5 * (std::f64::consts::TAU * i as f64 / (len - 1) as f64).cos())
            .collect();
        let hz: Vec<_> = (0..=step).map(|i| i as f64 * rate / len as f64).collect();
        let bands = cuts(&hz, [35., 190., 2600., 14500.]);
        let top = (rate * 0.46).min(15500.);
        let edges = cuts(
            &hz,
            std::array::from_fn(|i| 40. * (top / 40.).powf(i as f64 / 32.)),
        );
        let weights = hz
            .iter()
            .map(|f| (f / 180. + 1.).powf(0.32).min(3.8))
            .collect();
        let heights = hz[bands[1]..bands[2]]
            .iter()
            .map(|f| (f / 700.).log2() / 2.)
            .collect();
        let fft = FftPlanner::<f64>::new().plan_fft_forward(len);
        let scratch = vec![Bin::default(); fft.get_inplace_scratch_len()];
        Self {
            step,
            window,
            mid: vec![0.; len],
            side: vec![0.; len],
            fft,
            scratch,
            mid_fft: vec![Bin::default(); len],
            side_fft: vec![Bin::default(); len],
            bands,
            split: cuts(&hz, [800.])[0],
            edges,
            weights,
            heights,
            center: vec![0.; step + 1],
            lateral: vec![0.; step + 1],
            magnitude: vec![0.; step + 1],
            previous: vec![0.; step + 1],
            bars: [0.; 32],
            sections: Sections::new(&hz),
            tempo: Tempo::default(),
            level: 0.035,
            reference: 0.035,
            energy: 0.,
            beat: 0,
            frame: 0,
            silent: 0,
        }
    }

    fn transform(&mut self, stereo: bool) -> [f64; 2] {
        let scale = 2. / self.step as f64;
        for (i, w) in self.window.iter().enumerate() {
            self.mid_fft[i] = Bin::new(self.mid[i] * w * scale, 0.);
            if stereo {
                self.side_fft[i] = Bin::new(self.side[i] * w * scale, 0.);
            }
        }
        self.fft
            .process_with_scratch(&mut self.mid_fft, &mut self.scratch);
        if stereo {
            self.fft
                .process_with_scratch(&mut self.side_fft, &mut self.scratch);
        }
        for i in 0..=self.step {
            let c = self.mid_fft[i].norm();
            let s = if stereo { self.side_fft[i].norm() } else { 0. };
            self.center[i] = c / self.reference;
            self.lateral[i] = s / self.reference;
            self.magnitude[i] = c.hypot(s) * self.weights[i];
        }
        let [_, mid, high, _] = self.bands;
        if stereo {
            [1., -1.].map(|sign: f64| {
                (mid..high)
                    .map(|i| (self.mid_fft[i] + self.side_fft[i] * sign).norm_sqr())
                    .sum::<f64>()
                    .sqrt()
                    / self.reference
            })
        } else {
            [
                norm(&self.center[mid..self.split]),
                norm(&self.center[self.split..high]),
            ]
        }
    }

    fn block(&mut self, samples: &[f32], channels: usize) -> Value {
        debug_assert_eq!(samples.len(), self.step * channels);
        self.frame += 1;
        self.mid.copy_within(self.step.., 0);
        self.side.copy_within(self.step.., 0);
        for (i, data) in samples.chunks_exact(channels).enumerate() {
            let sample = |x: &f32| if x.is_finite() { *x as f64 } else { 0. };
            self.mid[self.step + i] = data.iter().map(sample).sum::<f64>() / channels as f64;
            self.side[self.step + i] =
                (sample(&data[0]) - sample(&data[1.min(channels - 1)])) * 0.5;
        }
        let stereo = self.side.iter().any(|&s| s != 0.);
        let sum = self
            .mid
            .iter()
            .zip(&self.side)
            .map(|(c, s)| c * c + s * s)
            .sum::<f64>();
        let rms = (sum / self.mid.len() as f64).sqrt();
        self.silent = if rms < 0.00012 { self.silent + 1 } else { 0 };
        if self.silent != 0 && (self.tempo.flux.is_empty() || self.silent >= 3) {
            if self.silent == 3 {
                self.energy = 0.;
                self.previous.fill(0.);
                self.bars.fill(0.);
                self.sections.pause();
            }
            if self.silent == 85 {
                self.tempo = Tempo::default();
                self.level = 0.035;
                self.reference = 0.035;
                self.sections.reset();
            } else if !self.tempo.flux.is_empty() {
                remember(&mut self.tempo.flux, 350, 0.);
            }
            return json!({"estado":"silencio"});
        }

        self.level = (self.level * 0.992).max(0.012).max(rms);
        self.reference = (self.reference * 0.997).max(0.012).max(rms);
        let channels = self.transform(stereo);
        let last = self.sections.events.get("bumbo").copied();
        let parts = self
            .sections
            .analyze(self.frame, &self.center, &self.lateral, channels);
        let [low, mid, high, end] = self.bands;
        let mut changes = [0_f64; 3];
        for (i, &mag) in self.magnitude.iter().enumerate() {
            let spectrum = (3. * mag / self.level).ln_1p();
            let rise = (spectrum - self.previous[i]).max(0.);
            self.previous[i] = spectrum;
            if (low..end).contains(&i) {
                let band = if i < mid {
                    0
                } else if i < high {
                    1
                } else {
                    2
                };
                changes[band] += rise * rise;
            }
        }
        let flux = changes[0].sqrt() + 0.38 * changes[1].sqrt() + 0.14 * changes[2].sqrt();
        remember(&mut self.tempo.flux, 350, flux);
        if self.frame % 20 == 0 {
            self.tempo.stabilize(self.tempo.estimate());
        }
        let mut impact = 0.;
        if let Some(&(kick, weight)) = self.sections.events.get("bumbo") {
            if kick == self.frame {
                if let Some((previous, _)) = last {
                    remember(&mut self.tempo.intervals, 12, kick - previous);
                } else {
                    self.tempo.intervals.clear();
                }
                self.beat += 1;
            }
            impact = weight * 0.81_f64.powf((self.frame - kick) as f64);
        }
        let intensity =
            |a, b, gain: f64| 1. - (-gain * norm(&self.magnitude[a..b]) / self.level).exp();
        let bands = [
            intensity(low, mid, 1.28),
            intensity(mid, high, 0.53),
            intensity(high, end, 0.60),
        ];
        let (mut moment, mut power) = (0., 0.);
        for (h, m) in self.heights.iter().zip(&self.magnitude[mid..high]) {
            moment += h * m * m;
            power += m * m;
        }
        for (bar, cut) in self.bars.iter_mut().zip(self.edges.windows(2)) {
            *bar = (*bar * 0.89).max(intensity(cut[0], cut[1], 1.4));
        }
        let strength = (rms / self.reference).min(1.);
        self.energy +=
            (if strength > self.energy { 0.65 } else { 0.13 }) * (strength - self.energy);
        let vigor = (self.energy * 0.91 + 0.34 * impact).min(1.);
        json!({
            "estado":"som", "bpm":self.tempo.bpm, "batida":self.beat,
            "quadro":self.frame, "periodo":self.sections.period,
            "pulsos":self.sections.events, "partes":parts, "pulso":rounded(impact),
            "energia":rounded(vigor), "tom":rounded(moment/(power+1e-9)),
            "bandas":bands.map(rounded), "barras":self.bars.map(rounded)
        })
    }
}

// A session owns its snapshot and cancellation sender. Dropping the sender
// stops capture. An old callback cannot publish into a newer session.
struct Snapshot {
    value: Value,
    sound: Option<Instant>,
}

impl Snapshot {
    fn read(&self, now: Instant) -> Value {
        if self.value["estado"] == "som" {
            if let Some(at) = self.sound {
                let age = now.saturating_duration_since(at);
                if age <= Duration::from_millis(100) {
                    let mut value = self.value.clone();
                    value["atraso"] = json!((age.as_secs_f64() * 10000.).round() / 10.);
                    return value;
                }
            }
            return json!({"estado":"silencio"});
        }
        self.value.clone()
    }

    fn listening(&self, now: Instant) -> bool {
        matches!(self.value["estado"].as_str(), Some("som" | "silencio"))
            && self
                .sound
                .is_some_and(|at| now.saturating_duration_since(at) < Duration::from_secs(5))
    }
}

type Output = Arc<Mutex<Snapshot>>;
struct Session {
    output: Output,
    _stop: oneshot::Sender<()>,
}

static CURRENT: Mutex<Option<Session>> = Mutex::new(None);
static DEVICE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Discord should ignore an idle monitor and bridge brief pauses in the mix.
pub fn active() -> bool {
    lock(&CURRENT)
        .as_ref()
        .is_some_and(|s| lock(&s.output).listening(Instant::now()))
}

fn state(session: &Option<Session>) -> Value {
    match session {
        Some(s) => lock(&s.output).read(Instant::now()),
        None => json!({"estado":"desligado"}),
    }
}

fn enable(on: bool) -> Value {
    let mut current = lock(&CURRENT);
    if !on {
        *current = None;
    } else if current
        .as_ref()
        .is_none_or(|s| lock(&s.output).value["estado"] == "erro")
    {
        let output = Arc::new(Mutex::new(Snapshot {
            value: json!({"estado":"iniciando"}),
            sound: None,
        }));
        let (tx, mut stop) = oneshot::channel();
        *current = Some(Session {
            output: output.clone(),
            _stop: tx,
        });
        tauri::async_runtime::spawn(async move {
            // Serialize device lifetimes even during rapid off/on transitions.
            let _device = tokio::select! {
                biased;
                _ = &mut stop => return,
                guard = DEVICE.lock() => guard,
            };
            #[cfg(windows)]
            let result = {
                let out = output.clone();
                tauri::async_runtime::spawn_blocking(move || windows::capture(out, stop))
                    .await
                    .unwrap_or(Err("windows"))
            };
            #[cfg(target_os = "linux")]
            let result = linux::capture(output.clone(), stop).await;
            #[cfg(not(any(windows, target_os = "linux")))]
            let result: Result<(), &str> = Err("unsupported");
            if let Err(code) = result {
                let message = match code {
                    "parec" => "Install parec (pulseaudio-utils) to monitor the default output.",
                    "linux" => "Cannot monitor the default output. Check PulseAudio or PipeWire-Pulse and try again.",
                    "windows" => "Cannot monitor the default Windows output. Check your playback device and try again.",
                    _ => "Output monitoring requires Windows or Linux.",
                };
                lock(&output).value = json!({"estado":"erro", "codigo":code, "mensagem":message});
            }
        });
    }
    state(&current)
}

pub async fn call(_app: &tauri::AppHandle, method: &str, args: &[Value]) -> Result<Value, String> {
    match method {
        "orquestra_definir" => Ok(enable(args.first().and_then(Value::as_bool) == Some(true))),
        "orquestra_estado" => Ok(state(&lock(&CURRENT))),
        _ => Err("Unknown Orchestra command".into()),
    }
}

struct Monitor {
    analysis: Analysis,
    output: Output,
    last: Instant,
    silence: Vec<f32>,
}

impl Monitor {
    fn new(rate: u32, output: Output) -> Self {
        let analysis = Analysis::new(rate);
        let silence = vec![0.; analysis.step];
        lock(&output).value = json!({"estado":"silencio"});
        Self {
            analysis,
            output,
            last: Instant::now(),
            silence,
        }
    }

    fn update(&mut self, samples: &[f32], channels: usize, at: Instant) {
        let value = self.analysis.block(samples, channels);
        self.last = at;
        let mut snapshot = lock(&self.output);
        if value["estado"] == "som" {
            snapshot.sound = Some(at);
        }
        snapshot.value = value;
    }

    // Some endpoints stop sending packets completely when playback pauses.
    fn idle(&mut self) {
        let elapsed = self.last.elapsed();
        if elapsed < Duration::from_millis(75) {
            return;
        }
        let missed = ((elapsed.as_secs_f64() * 50.).round() as u64).max(4);
        for _ in 0..missed.min(85_u64.saturating_sub(self.analysis.silent)) {
            self.analysis.block(&self.silence, 1);
        }
        self.last = Instant::now();
        lock(&self.output).value = json!({"estado":"silencio"});
    }
}

#[cfg(windows)]
mod windows {
    use super::*;
    use cpal::{
        traits::{DeviceTrait, HostTrait, StreamTrait},
        Sample, SampleFormat,
    };
    use std::sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{sync_channel, RecvTimeoutError, SyncSender},
    };

    type Packet = (Vec<f32>, Instant);
    const ERROR: &str = "windows";

    // CPAL enables AUDCLNT_STREAMFLAGS_LOOPBACK when the endpoint is a
    // WASAPI render device. Never enumerate or request a capture endpoint.
    fn stream<T>(
        device: &cpal::Device,
        config: &cpal::StreamConfig,
        size: usize,
        tx: SyncSender<Packet>,
        failed: Arc<AtomicBool>,
    ) -> Result<cpal::Stream, &'static str>
    where
        T: cpal::SizedSample + 'static,
        f32: cpal::FromSample<T>,
    {
        let mut block = Vec::with_capacity(size);
        let mut previous = Instant::now();
        device
            .build_input_stream::<T, _, _>(
                config,
                move |samples, _| {
                    let now = Instant::now();
                    if now.duration_since(previous) >= Duration::from_millis(75) {
                        block.clear();
                    }
                    previous = now;
                    for &sample in samples {
                        block.push(f32::from_sample(sample));
                        if block.len() == size {
                            let packet = std::mem::replace(&mut block, Vec::with_capacity(size));
                            let _ = tx.try_send((packet, now));
                        }
                    }
                },
                move |_| failed.store(true, Ordering::Release),
                None,
            )
            .map_err(|_| ERROR)
    }

    pub(super) fn capture(
        output: Output,
        mut stop: oneshot::Receiver<()>,
    ) -> Result<(), &'static str> {
        let host = cpal::host_from_id(cpal::HostId::Wasapi).map_err(|_| ERROR)?;
        let device = host.default_output_device().ok_or(ERROR)?;
        let supported = device.default_output_config().map_err(|_| ERROR)?;
        let config = supported.config();
        let channels = config.channels as usize;
        let rate = config.sample_rate.0;
        if !(8000..=384000).contains(&rate) || !(1..=64).contains(&channels) {
            return Err(ERROR);
        }
        let mut monitor = Monitor::new(rate, output);
        let size = monitor.analysis.step * channels;
        let (tx, rx) = sync_channel(2);
        let failed = Arc::new(AtomicBool::new(false));
        let stream = match supported.sample_format() {
            SampleFormat::F32 => stream::<f32>(&device, &config, size, tx, failed.clone()),
            SampleFormat::I16 => stream::<i16>(&device, &config, size, tx, failed.clone()),
            SampleFormat::I32 => stream::<i32>(&device, &config, size, tx, failed.clone()),
            SampleFormat::I64 => stream::<i64>(&device, &config, size, tx, failed.clone()),
            SampleFormat::U8 => stream::<u8>(&device, &config, size, tx, failed.clone()),
            _ => return Err(ERROR),
        }?;
        stream.play().map_err(|_| ERROR)?;
        while matches!(stop.try_recv(), Err(oneshot::error::TryRecvError::Empty)) {
            if failed.load(Ordering::Acquire) {
                return Err(ERROR);
            }
            match rx.recv_timeout(Duration::from_millis(40)) {
                Ok((samples, at)) if at.elapsed() <= Duration::from_millis(100) => {
                    monitor.update(&samples, channels, at)
                }
                Ok(_) | Err(RecvTimeoutError::Timeout) => monitor.idle(),
                Err(RecvTimeoutError::Disconnected) => return Err(ERROR),
            }
        }
        Ok(())
    }
}

#[cfg(target_os = "linux")]
mod linux {
    use super::*;
    use std::process::Stdio;
    use tokio::{io::AsyncReadExt, process::Command};

    const ERROR: &str = "linux";
    const RATE: u32 = 48000;
    const CHANNELS: usize = 2;
    const ARGS: &[&str] = &[
        "--device=@DEFAULT_MONITOR@",
        "--raw",
        "--format=float32le",
        "--rate=48000",
        "--channels=2",
        "--latency-msec=20",
        "--process-time-msec=10",
        "--client-name=Osage AI",
    ];

    pub(super) async fn capture(
        output: Output,
        mut stop: oneshot::Receiver<()>,
    ) -> Result<(), &'static str> {
        // No shell, no user arguments, no default-source fallback.
        let mut child = Command::new("parec")
            .args(ARGS)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| {
                if e.kind() == std::io::ErrorKind::NotFound {
                    "parec"
                } else {
                    ERROR
                }
            })?;
        let mut pipe = child.stdout.take().ok_or(ERROR)?;
        let mut monitor = Monitor::new(RATE, output);
        let mut samples = vec![0f32; monitor.analysis.step * CHANNELS];
        let mut bytes = vec![0u8; samples.len() * 4];
        let mut filled = 0;
        let result = loop {
            tokio::select! {
                biased;
                _ = &mut stop => break Ok(()),
                read = pipe.read(&mut bytes[filled..]) => {
                    match read {
                        Ok(0) | Err(_) => break Err(ERROR),
                        Ok(n) => filled += n,
                    }
                    if filled == bytes.len() {
                        let now = Instant::now();
                        for (sample, b) in samples.iter_mut().zip(bytes.chunks_exact(4)) {
                            *sample = f32::from_le_bytes([b[0], b[1], b[2], b[3]]);
                        }
                        filled = 0;
                        monitor.update(&samples, CHANNELS, now);
                    }
                }
                _ = tokio::time::sleep(Duration::from_millis(40)) => monitor.idle(),
            }
        };
        drop(pipe);
        let _ = child.kill().await;
        let _ = child.wait().await;
        result
    }

    #[test]
    fn fixed_monitor_only() {
        assert_eq!(
            ARGS.iter()
                .filter(|a| a.starts_with("--device="))
                .copied()
                .collect::<Vec<_>>(),
            ["--device=@DEFAULT_MONITOR@"]
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(rate: u32, n: usize, frequency: f64) -> f32 {
        (0.12 * (std::f64::consts::TAU * frequency * n as f64 / rate as f64).sin()) as f32
    }

    #[test]
    fn periodic_flux_needs_repetition_and_stable_votes() {
        let mut tempo = Tempo::default();
        assert_eq!(tempo.estimate(), 0);
        for period in [20, 25, 40] {
            tempo.flux = (0..350)
                .map(|i| if i % period == 0 { 1. } else { 0. })
                .collect();
            tempo.intervals = VecDeque::from([period; 8]);
            assert_eq!(tempo.estimate(), (3000 / period) as i32);
        }
        tempo.stabilize(120);
        assert_eq!(tempo.bpm, 0);
        tempo.stabilize(120);
        assert_eq!(tempo.bpm, 120);
        for _ in 0..4 {
            tempo.stabilize(60);
        }
        assert_eq!(tempo.bpm, 120);
        for _ in 0..7 {
            tempo.stabilize(0);
        }
        assert_eq!(tempo.bpm, 0);
    }

    #[test]
    fn phrase_requires_a_sustained_onset_and_rejects_fast_kicks() {
        let mut phrase = VocalPhrase::default();
        for frame in 1..8 {
            assert!(!phrase.update(frame, 440., 0.7, None));
        }
        assert!(phrase.update(8, 440., 0.7, None));
        for frame in 9..=25 {
            let kick = ((frame - 9) % 8 == 0).then_some((frame, 0.8));
            assert_eq!(phrase.update(frame, 440., 0.7, kick), frame < 25);
        }
        let mut late = VocalPhrase::default();
        for frame in 1..=150 {
            late.update(frame, 0., 0., None);
        }
        for frame in 151..162 {
            assert!(!late.update(frame, 400., 0.8, None));
        }
        assert!(late.update(162, 400., 0.8, None));
        for frame in 163..174 {
            assert!(late.update(frame, 0., 0., None));
        }
        assert!(!late.update(174, 0., 0., None));
    }

    #[test]
    fn stereo_preserves_opposite_phase_and_localizes_attacks() {
        let mut a = Analysis::new(48000);
        let anti: Vec<_> = (0..a.step)
            .flat_map(|i| {
                let x = tone(48000, i, 600.);
                [x, -x]
            })
            .collect();
        let frame = a.block(&anti, 2);
        assert_eq!(frame["estado"], "som");
        assert_eq!(frame["barras"].as_array().unwrap().len(), 32);
        assert_eq!(frame["bandas"].as_array().unwrap().len(), 3);
        assert!(frame["bandas"][1].as_f64().unwrap() > 0.3);
        assert!(frame["pulsos"]["esquerda"].is_array());
        assert!(frame["pulsos"]["direita"].is_array());
        assert_eq!(frame["partes"]["voz"], 0.);
        let mut a = Analysis::new(44100);
        let left: Vec<_> = (0..a.step)
            .flat_map(|i| [tone(44100, i, 1000.), 0.])
            .collect();
        let frame = a.block(&left, 2);
        assert!(frame["pulsos"]["esquerda"].is_array());
        assert!(frame["pulsos"].get("direita").is_none());
    }

    #[test]
    fn harmonic_line_reaches_stage_but_a_single_tone_does_not_lift_it() {
        for harmonics in [false, true] {
            let mut a = Analysis::new(16000);
            let mut last = Value::Null;
            for frame in 0..24 {
                let samples: Vec<_> = (0..a.step)
                    .map(|i| {
                        let n = frame * a.step + i;
                        let mut s = tone(16000, n, 440.);
                        if harmonics {
                            s += 0.8 * tone(16000, n, 880.) + 0.6 * tone(16000, n, 1320.);
                        }
                        s
                    })
                    .collect();
                last = a.block(&samples, 1);
            }
            assert_eq!(last["partes"]["aura"], harmonics);
            assert!(last["partes"]["melodia"].is_number());
            assert!(last["partes"]["nota"].is_number());
        }
    }

    #[test]
    fn kick_period_uses_the_latest_three_intervals_in_time_order() {
        let hz: Vec<_> = (0..=320).map(|k| k as f64 * 25.).collect();
        let mut sections = Sections::new(&hz);
        let quiet = vec![0.; hz.len()];
        let mut kick = quiet.clone();
        kick[3] = 1.;
        for frame in [1, 31, 51, 76, 94] {
            sections.analyze(frame - 1, &quiet, &quiet, [0.; 2]);
            sections.analyze(frame, &kick, &quiet, [0.; 2]);
        }
        assert_eq!(sections.period, 400);
        assert_eq!(sections.events["bumbo"].0, 94);
        sections.analyze(95, &quiet, &quiet, [0.; 2]);
        let mut noise = quiet.clone();
        noise[sections.bands[1]..].fill(0.1);
        sections.analyze(96, &noise, &quiet, [0.; 2]);
        assert_eq!(sections.events["caixa"].0, 96);
        assert_eq!(sections.events["pratos"].0, 96);
    }

    #[test]
    fn silence_stops_motion_before_clearing_tempo() {
        let mut a = Analysis::new(8000);
        let silence = vec![0.; a.step];
        assert_eq!(a.block(&silence, 1)["estado"], "silencio");
        let kick: Vec<_> = (0..a.step).map(|i| tone(8000, i, 100.)).collect();
        assert_eq!(a.block(&kick, 1)["batida"], 1);
        a.tempo.bpm = 120;
        for _ in 0..3 {
            a.block(&silence, 1);
        }
        assert_eq!(a.block(&silence, 1)["estado"], "silencio");
        assert!(a.sections.events.is_empty());
        assert_eq!(a.tempo.bpm, 120);
        while a.silent < 85 {
            a.block(&silence, 1);
        }
        assert_eq!(a.tempo.bpm, 0);
        assert!(a.tempo.flux.is_empty());
        assert_eq!(a.bars, [0.; 32]);
    }

    #[test]
    fn old_audio_expires_before_discord_and_errors_clear_activity() {
        let now = Instant::now();
        let mut snapshot = Snapshot {
            value: json!({"estado":"som"}),
            sound: Some(now),
        };
        assert_eq!(
            snapshot.read(now + Duration::from_millis(23))["atraso"],
            23.
        );
        assert_eq!(
            snapshot.read(now + Duration::from_millis(101))["estado"],
            "silencio"
        );
        assert!(snapshot.listening(now + Duration::from_secs(4)));
        assert!(!snapshot.listening(now + Duration::from_secs(5)));
        snapshot.value = json!({"estado":"erro"});
        assert!(!snapshot.listening(now));
        assert_eq!(state(&None)["estado"], "desligado");
    }
}
