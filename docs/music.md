# Orchestra mode

In the launcher or chat, start Orchestra from the equalizer button or the Effects panel. Play audio on the default output. The stage responds to all sounds in that mix, including games, calls and notifications. Stop Orchestra with the same control. When switching output devices, turn Orchestra off and on again.

## Windows

Osage uses CPAL 0.16 with the [WASAPI render endpoint in loopback mode](https://github.com/RustAudio/cpal/blob/v0.16.0/src/host/wasapi/device.rs). The default playback device must be available in shared mode. No separate audio utility is required.

## Linux

Run a PulseAudio server or PipeWire with its PulseAudio compatibility service (`pipewire-pulse`) in the desktop session. Install [parec](https://manpages.debian.org/bookworm/pulseaudio-utils/parec.1.en.html) and make it available on the desktop application's PATH. On Debian and Ubuntu the client utility comes from `pulseaudio-utils`.

```sh
sudo apt install pulseaudio-utils
```

Osage starts `parec` directly with fixed arguments. It requests `--device=@DEFAULT_MONITOR@` and reads 48 kHz stereo float samples from a pipe. It never retries with the default input. If the utility is missing, install it and restart the app. If the monitor cannot be opened, check the sound server and default output in the same desktop session.

```sh
pactl info
pactl list short sinks
pactl list short sources
```

Look for a monitor corresponding to the selected playback device. A sandboxed build also needs access to the PulseAudio socket and the utility. For a silent stage, check the selected output, the app's motion effects setting, and the system reduced-motion preference.

## Data and lifecycle

Capture starts only after an explicit request. A single session serves both pages. The analyzer keeps short audio buffers in memory, uses a 40 ms Hann window every 20 ms, and retains up to seven seconds of spectral changes for tempo estimation. It estimates musical cues from the mix. Audio stays local and is never written to disk, sent over the UI bridge, or read from a microphone. Disabling Orchestra cancels capture and releases the stream or child process.

- `orquestra_definir(true)` starts the session. `orquestra_definir(false)` stops it.
- `orquestra_estado()` returns the latest snapshot. The states are `desligado`, `iniciando`, `silencio`, `som` and `erro`. A sound frame older than 100 ms reads as silence.
- `music::active()` gives Discord a boolean for recent sound with a five-second grace period. Stop and error states clear it immediately.

## Verification

The Rust tests in `src-tauri/src/music.rs` use synthetic signals and require no audio hardware. Run `cargo test --manifest-path src-tauri/Cargo.toml music::` from the repository root. On each platform also check playback, pause, resume, repeated toggles, the launcher-to-chat transition and the absence of motion with reduced motion enabled. On Linux confirm that stopping Orchestra ends its `parec` process.
