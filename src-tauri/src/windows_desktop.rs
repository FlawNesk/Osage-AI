//! Native operations for the selected pet monitor. The caller owns session
//! consent. Enumeration never reads window titles, contents or screen pixels.

#[cfg(not(windows))]
pub fn surfaces(_: &tauri::Monitor, _: u16) -> serde_json::Value {
    serde_json::Value::Array(Vec::new())
}

#[cfg(not(windows))]
pub fn nudge(_: &tauri::Monitor, _: &str, _: f64, _: u16, _: tokio::sync::watch::Receiver<u64>) -> f64 {
    0.0
}

#[cfg(not(windows))]
pub fn capture(_: &tauri::Monitor) -> Result<Vec<u8>, String> {
    Err("vision".into())
}

#[cfg(windows)]
pub use native::{capture, nudge, surfaces};

#[cfg(any(windows, test))]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Rect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

#[cfg(any(windows, test))]
impl Rect {
    fn contains(self, r: Self) -> bool {
        self.left <= r.left && self.top <= r.top && r.right <= self.right && r.bottom <= self.bottom
    }

    // Keep all usable pieces, including space for the plush above the edge.
    fn ledges(self, work: Self, covers: &[Self], size: i32) -> Vec<Self> {
        let mut left = self.left.max(work.left);
        let right = self.right.min(work.right);
        let bottom = self.bottom.min(work.bottom);
        let mut out = Vec::new();
        if left >= right || self.top < work.top.saturating_add(size)
            || self.top >= bottom || self.contains(work) {
            return out;
        }
        let mut spans: Vec<_> = covers.iter()
            .filter(|r| r.top <= self.top && r.bottom > self.top.saturating_sub(size)
                && r.left < right && r.right > left)
            .map(|r| (r.left,r.right)).collect();
        spans.sort_unstable();
        for (start,end) in spans.into_iter().chain([(right,right)]) {
            if start.saturating_sub(left) >= size {
                out.push(Self { left, top:self.top, right:start, bottom });
            }
            left = left.max(end);
            if left >= right {break;}
        }
        out
    }

    fn shift(self, work: Self, scale: f64, dx: f64) -> i32 {
        if !dx.is_finite() || !work.contains(self) {
            return 0;
        }
        let limit = (140.0 * scale).floor() as i32;
        let pixels = (dx.clamp(-140.0, 140.0) * scale).round() as i32;
        pixels
            .clamp(-limit, limit)
            .clamp(work.left - self.left, work.right - self.right)
    }
}

#[cfg(any(windows, test))]
fn jpeg_size(w: i32, h: i32) -> Option<(i32, i32)> {
    if w <= 0 || h <= 0 {
        return None;
    }
    let ratio = (1280.0 / w as f64).min(800.0 / h as f64).min(1.0);
    let fit = |n: i32| ((n as f64 * ratio).round() as i32).max(1);
    Some((fit(w), fit(h)))
}

#[cfg(any(windows, test))]
fn excursion(time:f64,limit:i32)->i32 {
    let t=(time/0.62).min((1.65-time)/0.72).clamp(0.0,1.0);
    (f64::from(limit)*t*t*(3.0-2.0*t)).round() as i32
}

#[cfg(windows)]
mod native {
    use super::{jpeg_size, Rect};
    use serde_json::{json, Value};
    use std::{
        collections::hash_map::RandomState, hash::BuildHasher, mem::size_of, ptr::null_mut,
        sync::OnceLock,
    };
    use tauri::Monitor;
    use windows_sys::Win32::{
        Foundation::{HWND, LPARAM, RECT},
        Graphics::{
            Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS},
            Gdi::*,
        },
        UI::{HiDpi::*, WindowsAndMessaging::*},
    };

    impl From<RECT> for Rect {
        fn from(r: RECT) -> Self {
            Self {
                left: r.left,
                top: r.top,
                right: r.right,
                bottom: r.bottom,
            }
        }
    }

    // Worker threads are reused. Leave their original DPI context intact.
    struct Dpi(DPI_AWARENESS_CONTEXT);
    impl Dpi {
        fn enter() -> Option<Self> {
            let old =
                unsafe { SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
            if old.is_null() {
                None
            } else {
                Some(Self(old))
            }
        }
    }
    impl Drop for Dpi {
        fn drop(&mut self) {
            unsafe {
                SetThreadDpiAwarenessContext(self.0);
            }
        }
    }

    // Fail closed on unplug, rearrangement or reuse of the old desktop coordinates.
    fn display(m: &Monitor) -> Option<(Rect, Rect)> {
        let rect = |x: i32, y: i32, w: u32, h: u32| -> Option<RECT> {
            if w == 0 || h == 0 {
                return None;
            }
            Some(RECT {
                left: x,
                top: y,
                right: x.checked_add(i32::try_from(w).ok()?)?,
                bottom: y.checked_add(i32::try_from(h).ok()?)?,
            })
        };
        let screen = rect(
            m.position().x,
            m.position().y,
            m.size().width,
            m.size().height,
        )?;
        let a = m.work_area();
        let work = Rect::from(rect(
            a.position.x,
            a.position.y,
            a.size.width,
            a.size.height,
        )?);
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
        let (mut x, mut y) = (0, 0);
        unsafe {
            let handle = MonitorFromRect(&screen, MONITOR_DEFAULTTONULL);
            if handle.is_null()
                || GetMonitorInfoW(handle, (&mut info as *mut MONITORINFOEXW).cast()) == 0
                || GetDpiForMonitor(handle, MDT_EFFECTIVE_DPI, &mut x, &mut y) != 0
            {
                return None;
            }
        }
        let end = info.szDevice.iter().position(|&c| c == 0)?;
        let screen = Rect::from(screen);
        if !m
            .name()?
            .encode_utf16()
            .eq(info.szDevice[..end].iter().copied())
            || screen != Rect::from(info.monitorInfo.rcMonitor)
            || work != Rect::from(info.monitorInfo.rcWork)
            || !screen.contains(work)
            || x == 0
            || x as f64 / 96.0 != m.scale_factor()
        {
            return None;
        }
        Some((screen, work))
    }

    struct Window {
        handle: HWND,
        frame: Rect,
        outer: Rect,
        id: Option<String>,
    }

    // Even ineligible windows can obscure the windows behind them.
    fn inspect(handle: HWND, shell_pid: u32) -> Option<Window> {
        let mut info = WINDOWINFO {
            cbSize: size_of::<WINDOWINFO>() as u32,
            ..Default::default()
        };
        let mut pid = 0;
        let mut cloaked = 0u32;
        let mut frame = RECT::default();
        unsafe {
            let thread = GetWindowThreadProcessId(handle, &mut pid);
            if thread == 0
                || IsWindowVisible(handle) == 0
                || IsIconic(handle) != 0
                || GetWindowInfo(handle, &mut info) == 0
                || handle == GetShellWindow()
                || handle == GetDesktopWindow()
            {
                return None;
            }
            let ex = info.dwExStyle;
            if pid == std::process::id() && ex & WS_EX_TOPMOST != 0 {
                return None;
            } // pet overlay
            let cloak_ok = DwmGetWindowAttribute(
                handle,
                DWMWA_CLOAKED as u32,
                (&mut cloaked as *mut u32).cast(),
                size_of::<u32>() as u32,
            ) == 0;
            if cloaked != 0 {
                return None;
            }
            let bounds_ok = DwmGetWindowAttribute(
                handle,
                DWMWA_EXTENDED_FRAME_BOUNDS as u32,
                (&mut frame as *mut RECT).cast(),
                size_of::<RECT>() as u32,
            ) == 0;
            let outer = Rect::from(info.rcWindow);
            let frame = if bounds_ok { Rect::from(frame) } else { outer };
            if frame.left >= frame.right || frame.top >= frame.bottom {
                return None;
            }

            let mut window = Window {
                handle,
                frame,
                outer,
                id: None,
            };
            let normal = WS_CAPTION | WS_SYSMENU | WS_THICKFRAME;
            let excluded = WS_EX_NOACTIVATE
                | WS_EX_TOOLWINDOW
                | WS_EX_TOPMOST
                | WS_EX_TRANSPARENT
                | WS_EX_DLGMODALFRAME
                | WS_EX_LAYERED;
            if !cloak_ok
                || !bounds_ok
                || !outer.contains(frame)
                || pid <= 4
                || pid == std::process::id()
                || pid == shell_pid
                || info.dwStyle & normal != normal
                || info.dwStyle & (WS_CHILD | WS_DISABLED | WS_MAXIMIZE | WS_POPUP) != 0
                || ex & excluded != 0
                || !GetWindow(handle, GW_OWNER).is_null()
                || IsZoomed(handle) != 0
                || IsHungAppWindow(handle) != 0
            {
                return Some(window);
            }
            let mut name = [0u16; 256];
            let n = GetClassNameW(handle, name.as_mut_ptr(), name.len() as i32);
            if n <= 0 {
                return Some(window);
            }
            let class = String::from_utf16_lossy(&name[..n as usize]).to_ascii_lowercase();
            if class.starts_with('#')
                || class.starts_with("windows.ui.")
                || class.starts_with("shell_")
                || matches!(
                    class.as_str(),
                    "progman"
                        | "workerw"
                        | "cabinetwclass"
                        | "applicationframewindow"
                        | "taskmanagerwindow"
                        | "taskmanager"
                        | "multitaskingviewframe"
                        | "xamlexplorerhostislandwindow"
                        | "controlcenterwindow"
                )
            {
                return Some(window);
            }

            // Keyed per run. A client can only select an eligible entry from
            // a fresh enumeration, never supply a native handle to SetWindowPos.
            static KEY: OnceLock<RandomState> = OnceLock::new();
            let hash =
                KEY.get_or_init(RandomState::new)
                    .hash_one((handle as usize, pid, thread, class));
            window.id = Some(format!("{hash:016x}"));
            Some(window)
        }
    }

    unsafe extern "system" fn collect(hwnd: HWND, data: LPARAM) -> i32 {
        // EnumWindows is synchronous and the caller lends this vector exclusively.
        let handles = unsafe { &mut *(data as *mut Vec<HWND>) };
        handles.push(hwnd);
        1
    }

    fn visit(m: &Monitor, size: u16, mut accept: impl FnMut(&Window, &str, Rect, bool, u32) -> bool) {
        let Some(_dpi) = Dpi::enter() else { return };
        let Some((_, work)) = display(m) else { return };
        let scale = m.scale_factor();
        let mut handles: Vec<HWND> = Vec::new();
        let mut shell = 0;
        unsafe {
            if GetWindowThreadProcessId(GetShellWindow(), &mut shell) == 0
                || EnumWindows(Some(collect), (&mut handles as *mut Vec<HWND>) as LPARAM) == 0
            {
                return;
            }
        }
        let mut covers = Vec::new();
        for hwnd in handles {
            let Some(win) = inspect(hwnd, shell) else {
                continue;
            };
            let f = win.frame;
            if f.left >= work.right
                || f.right <= work.left
                || f.top >= work.bottom
                || f.bottom <= work.top
            {
                continue;
            }
            if let Some(id) = win.id.as_deref() {
                let movable = work.contains(f) && (f.left > work.left || f.right < work.right)
                    && unsafe { GetForegroundWindow() != win.handle };
                for edge in f.ledges(work, &covers, (f64::from(size)*scale).ceil() as i32) {
                    if (edge.bottom - edge.top) as f64 >= 48.0 * scale
                        && accept(&win, id, edge, movable, shell)
                    {
                        return;
                    }
                }
            }
            if f.contains(work) {
                break;
            }
            covers.push(f);
        }
    }

    pub fn surfaces(m: &Monitor, size: u16) -> Value {
        let mut out = Vec::new();
        let origin = m.work_area().position;
        let logical = |v: i32| v as f64 / m.scale_factor();
        visit(m, size, |win, id, edge, movable, _| {
            out.push(json!({
                "id": id, "movable": movable,
                "left":logical(win.frame.left-origin.x), "right":logical(win.frame.right-origin.x),
                "x": logical(edge.left - origin.x), "y": logical(edge.top - origin.y),
                "w": logical(edge.right - edge.left), "h": logical(edge.bottom - edge.top)
            }));
            false
        });
        Value::Array(out)
    }

    fn move_window(win: &Window, shell: u32, previous: i32, delta: i32) -> Option<()> {
        let handle = win.handle;
        let current = inspect(handle, shell)?;
        let shifted = |r: Rect| Rect { left:r.left.saturating_add(previous),
            right:r.right.saturating_add(previous), ..r };
        // A resize, focus change or user move transfers control to the user.
        if current.id != win.id || current.outer != shifted(win.outer)
            || current.frame != shifted(win.frame) {
            return None;
        }
        // DWM excludes the invisible resize margins. Apply the visible-frame
        // delta to the outer rectangle so neither axis jumps by the border width.
        let mut gui = GUITHREADINFO {
            cbSize: size_of::<GUITHREADINFO>() as u32,
            ..Default::default()
        };
        let mut actual = RECT::default();
        unsafe {
            let tid = GetWindowThreadProcessId(handle, null_mut());
            if tid == 0 || GetForegroundWindow() == handle
                || GetGUIThreadInfo(tid, &mut gui) == 0
                || gui.flags & (GUI_INMOVESIZE | GUI_INMENUMODE) != 0
                || !gui.hwndCapture.is_null()
            {
                return None;
            }
            if SetWindowPos(
                handle,
                null_mut(),
                win.outer.left.checked_add(delta)?,
                win.outer.top,
                0,
                0,
                SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOZORDER | SWP_NOOWNERZORDER,
            ) == 0
                || GetWindowRect(handle, &mut actual) == 0
            {
                return None;
            }
        }
        (Rect::from(actual) == Rect {left:win.outer.left.checked_add(delta)?,
            right:win.outer.right.checked_add(delta)?, ..win.outer}).then_some(())
    }

    pub fn nudge(m: &Monitor, id: &str, dx: f64, size:u16, cancel:tokio::sync::watch::Receiver<u64>) -> f64 {
        use std::time::{Duration,Instant};
        if id.len() != 16 || !dx.is_finite() || dx == 0.0 {
            return 0.0;
        }
        let mut moved: f64 = 0.0;
        visit(m, size, |win, key, _, movable, shell| {
            if key != id {return false;}
            let Some((_,work))=display(m) else {return true};
            let limit=win.frame.shift(work,m.scale_factor(),dx);
            if !movable || limit==0 {return true;}
            let start=Instant::now();
            let mut previous=0;
            loop {
                let time=start.elapsed().as_secs_f64();
                let stop=cancel.has_changed().unwrap_or(true) || time>=1.65;
                let offset=if stop {0} else {super::excursion(time,limit)};
                if offset!=previous {
                    if display(m).is_none() || move_window(win,shell,previous,offset).is_none(){
                        break;
                    }
                    previous=offset;
                    if offset.abs() as f64 > moved.abs()*m.scale_factor() {
                        moved=f64::from(offset)/m.scale_factor();
                    }
                }
                if stop {break;}
                std::thread::sleep(Duration::from_millis(16));
            }
            true
        });
        moved
    }

    #[derive(Default)]
    struct CaptureDc {
        desktop: HDC,
        memory: HDC,
        bitmap: HBITMAP,
        old: HGDIOBJ,
    }

    impl Drop for CaptureDc {
        fn drop(&mut self) {
            unsafe {
                if !self.old.is_null() {
                    SelectObject(self.memory, self.old);
                }
                if !self.memory.is_null() {
                    DeleteDC(self.memory);
                }
                if !self.bitmap.is_null() {
                    DeleteObject(self.bitmap);
                }
                if !self.desktop.is_null() {
                    ReleaseDC(null_mut(), self.desktop);
                }
            }
        }
    }

    fn read_screen(m: &Monitor) -> Option<(Vec<u8>, u32, u32)> {
        let _dpi = Dpi::enter()?;
        let (screen, _) = display(m)?;
        let (sw, sh) = (screen.right - screen.left, screen.bottom - screen.top);
        let (w, h) = jpeg_size(sw, sh)?;
        let info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut bits = null_mut();
        let mut dc = CaptureDc::default();
        unsafe {
            dc.desktop = GetDC(null_mut());
            if dc.desktop.is_null() {
                return None;
            }
            dc.memory = CreateCompatibleDC(dc.desktop);
            if dc.memory.is_null() {
                return None;
            }
            dc.bitmap =
                CreateDIBSection(dc.desktop, &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
            if dc.bitmap.is_null() || bits.is_null() {
                return None;
            }
            dc.old = SelectObject(dc.memory, dc.bitmap);
            if dc.old.is_null()
                || SetStretchBltMode(dc.memory, HALFTONE) == 0
                || SetBrushOrgEx(dc.memory, 0, 0, null_mut()) == 0
                || StretchBlt(
                    dc.memory,
                    0,
                    0,
                    w,
                    h,
                    dc.desktop,
                    screen.left,
                    screen.top,
                    sw,
                    sh,
                    SRCCOPY,
                ) == 0
                || GdiFlush() == 0
            {
                return None;
            }
            display(m)?;
            // The top-down 32-bit DIB is DWORD aligned, bounded by jpeg_size
            // and stays selected and alive until all RGB bytes have been copied.
            let pixels = (w * h) as usize;
            let bytes = std::slice::from_raw_parts(bits.cast::<u8>(), pixels * 4);
            let mut rgb = Vec::with_capacity(pixels * 3);
            for pixel in bytes.chunks_exact(4) {
                rgb.extend_from_slice(&[pixel[2], pixel[1], pixel[0]]);
            }
            Some((rgb, w as u32, h as u32))
        }
    }

    pub fn capture(m: &Monitor) -> Result<Vec<u8>, String> {
        let (rgb, w, h) = read_screen(m).ok_or("vision")?;
        let mut jpeg = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 82)
            .encode(&rgb, w, h, image::ExtendedColorType::Rgb8)
            .map_err(|_| "failed")?;
        Ok(jpeg)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const WORK: Rect = Rect {
        left: -1920,
        top: 40,
        right: 0,
        bottom: 1080,
    };
    const APP: Rect = Rect {
        left: -1800,
        top: 180,
        right: -90,
        bottom: 980,
    };

    #[test]
    fn shift_stays_on_work_area_with_fractional_dpi() {
        assert_eq!(APP.shift(WORK, 1.25, -140.0), -120);
        assert_eq!(APP.shift(WORK, 1.5, 140.0), 90);
        assert_eq!(APP.shift(WORK, 1.25, 20.0), 25);
        assert_eq!(APP.shift(WORK, 1.0, f64::NAN), 0);
        assert_eq!(APP.shift(WORK, 1.0, f64::INFINITY), 0);
        let inside = Rect {
            left: -1300,
            right: -600,
            ..APP
        };
        assert_eq!(inside.shift(WORK, 1.25, -999.0), -175);
        assert_eq!(inside.shift(WORK, 1.5, 999.0), 210);
        assert_eq!(Rect { top: 0, ..APP }.shift(WORK, 1.0, 20.0), 0);
        assert_eq!(Rect { right: 1, ..APP }.shift(WORK, 1.0, -20.0), 0);
    }

    #[test]
    fn ledges_require_headroom_and_preserve_both_visible_segments() {
        let first = Rect {left:-1400,right:-1000,..APP};
        let second = Rect {left:-1200,right:-800,..APP};
        let below = Rect {top:181,..APP};
        assert_eq!(APP.ledges(WORK,&[second,below,first],108),
            vec![Rect{right:-1400,..APP}, Rect{left:-800,..APP}]);
        assert!(APP.ledges(WORK,&[APP],108).is_empty());
        assert_eq!(APP.ledges(WORK,&[below],108),vec![APP]);
        assert!(WORK.ledges(WORK,&[],108).is_empty());
        assert!(APP.ledges(WORK,&[],148).is_empty());
        assert!(APP.ledges(WORK,&[Rect{top:50,bottom:100,..APP}],108).is_empty());
        assert_eq!(Rect {left:-2000,..APP}.ledges(WORK,&[],108),
            vec![Rect{left:-1920,..APP}]);
    }

    #[test]
    fn nudge_eases_out_and_returns_without_overshoot(){
        assert_eq!(excursion(0.0,-80),0);
        assert_eq!(excursion(0.31,-80),-40);
        assert_eq!(excursion(0.8,-80),-80);
        assert_eq!(excursion(1.65,-80),0);
    }

    #[test]
    fn jpeg_bounds_preserve_orientation_without_upscaling() {
        assert_eq!(jpeg_size(3840, 2160), Some((1280, 720)));
        assert_eq!(jpeg_size(1080, 1920), Some((450, 800)));
        assert_eq!(jpeg_size(480, 320), Some((480, 320)));
        assert_eq!(jpeg_size(1, 2000), Some((1, 800)));
        assert_eq!(jpeg_size(0, 1080), None);
    }
}
