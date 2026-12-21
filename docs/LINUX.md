# Osage AI on Linux

This is a native x86_64 preview. It runs separately from the 0.1.7 Windows experiment. Keep your old profile if you still need it.

## AppImage for CachyOS and other distributions

The AppImage needs the host's EGL loader and a working graphics driver. On Ubuntu 24.04, if the terminal reports a missing `libEGL.so.1`, run `sudo apt install libegl1` and launch again. A missing library can stop the app before it can display a dialog. Software rendering with `--safe-mode` still needs the system libraries.

If the window stays black, run the AppImage from a terminal. Report the first graphics or WebKit error and whether you are using a VM. A working loader alone does not guarantee that the VM can render. Remove personal data before sharing any output.

From the [release](https://github.com/FlawNesk/Osage-AI/releases/tag/v0.2.2), download `Osage-AI_0.2.2_linux_x86_64.AppImage`. Verify its SHA-256 against the published checksums. From the download directory, run as your regular user in your desktop session.

```sh
chmod +x Osage-AI_0.2.2_linux_x86_64.AppImage
./Osage-AI_0.2.2_linux_x86_64.AppImage
```

If the AppImage runtime reports missing FUSE support, try its extraction mode with `./Osage-AI_0.2.2_linux_x86_64.AppImage --appimage-extract-and-run`. Include any error message in a private report, after checking it for personal details.

## Ubuntu 24.04 x86_64

The Debian package uses the system GTK 3 and WebKitGTK 4.1 libraries. Install it using your distribution's package manager to resolve dependencies.

```sh
sudo apt install ./Osage-AI_0.2.2_linux_amd64.deb
```

Open **Osage AI** in your app menu or run `osage-ai` as your regular user.

## Your first session

1. Select **Try without a key** to check rendering. Switch to **Settings → Appearance** and compare Weather Station with Red Signal.
2. For hosted chat, ensure a Secret Service keyring is running and unlocked on your session D-Bus. Osage AI uses this for keys and mailbox receipts. Never put your key in a plain-text file. See [First run](../START_HERE_EN.md).
3. On Wayland, the desktop companion stays within a bounded window. Optional [Orchestra](music.md) requires a working output monitor and `parec`. Neither sound capture nor Discord is required for chat.

The builds target Ubuntu 24.04. Older systems may lack compatible system libraries. CachyOS and real Wayland desktops still need hands-on testing. If something fails, mention your distribution, desktop, X11 or Wayland, package type and the last step that worked.

## If chat stops responding after the launcher

Version 0.2.2 keeps the animated intro and skips MP3 startup on Linux. On NVIDIA Wayland it also avoids the DMA-BUF rendering path when the driver is detected and there is no explicit override. If needed, launch a temporary lighter session from your downloads directory.

```sh
./Osage-AI_0.2.2_linux_x86_64.AppImage --safe-mode
```

The switch asks for software rendering, turns off the intro and reduces visual effects for that session. It keeps the same conversations and does not overwrite saved appearance settings. To test a separate new profile, add `--test-profile`. This stores separate data between test launches. Choose **Try without a key** to separate startup issues from any provider connection.
