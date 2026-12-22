# Osage AI

A fan-made desktop companion for Windows and Linux. Chat with a hosted model, make a little orchestra dance to your music, and take a plush along while you work. Inspired by Inabakumori. This is an independent project by Flaw, unaffiliated with the artists or the model providers.

**[Downloads](https://github.com/FlawNesk/Osage-AI/releases) · [Privacy](PRIVACY.md) · [Contributing](CONTRIBUTING.md) · [Music](docs/music.md)**

![Weather Station, the default monochrome launcher](docs/preview/launcher.png)

[First run guide](START_HERE_EN.md) · [Linux packages](docs/LINUX.md)

## First run

1. Choose a package for your platform from Releases. Windows x64 uses the MSI. Linux x86_64 uses the native build. Windows builds are unsigned. If Windows blocks the app, stop and report the warning.
2. Pick English, Español, 日本語 or Português. Try the local preview without a key to explore the interface. The preview gives a canned response.
3. For a real response, open the NVIDIA link on the welcome screen, get your own API key, paste it into the masked field and run the connection test. A successful test consumes a request. OpenRouter is also available under Settings → Connections. Providers may impose limits or charges. You do not need a dedicated GPU.
4. Start a chat and send **Reply with the word ready.**

### On Linux

The AppImage requires a working EGL stack on the host, including `libEGL.so.1` (`libegl1` on Ubuntu 24.04). Use a desktop session with WebKitGTK 4.1, GTK 3 and a working Secret Service keyring. On Wayland, a compositor can restrict window positioning. The companion has a bounded stage in this case. For music, see [output capture](docs/music.md). Linux packages are a preview. Report your distribution, desktop and whether you use Wayland or X11 with any issue.

### Moving from the private beta

The new app has a separate data directory. On Windows, open a chat, go to Settings → Appearance and choose **Import chats from 0.1.7** if the previous database is detected. This copies local text history once. It does not delete the original, import keys, grant folder access or transfer mailbox receipts. Keep your old installation until you have checked your history. The two update channels are separate.

## Build from source

Install [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/), Rust stable and Node.js 24 with npm. Linux also needs the D-Bus development headers. The [build workflow](.github/workflows/desktop.yml) lists the Ubuntu packages.

```sh
npm ci
npm run dev
```

Run `cargo test --manifest-path src-tauri/Cargo.toml --release --locked --features custom-protocol` for the Rust tests and `node mailbox/test.mjs` for offline mailbox tests. To package, run `npm run build -- --bundles msi` on Windows or `npm run build -- --bundles deb,appimage` on Linux. The app embeds the static frontend. No Python, Java runtime, Wine or local model is required.

## Customization

Weather Station pairs a black record with a gray skyline. Choose Red Signal to keep the warm white panels and red vinyl, or Anticyclone for pink and blue accents. New profiles start with the original ASCII artwork. Choose the rotatable 3D plush in **Appearance → Chat portrait**.

| Chat | Red Signal |
| --- | --- |
| ![Chat, session sidebar and ASCII plush](docs/preview/chat.png) | ![Red Signal launcher](docs/preview/red-signal.png) |

![Eight themes under Appearance](docs/preview/settings.png)

Open Settings → Appearance → Theme studio to adjust six colors. Export a JSON file or import [After the train](themes/after-the-train.json), then apply it. You can also add a local PNG companion and choose a still or animated wallpaper. Share theme files as pull requests for review.

### Images and retries

Choose a model with vision. GIF attachments use the first frame as a still image. If the provider rejects the request before replying, check the attachment preview and resend when ready. Remove the image before sending an unrelated message. Osage never switches providers or retries automatically. A provider may temporarily accept text while its image service is unavailable.

## Desktop companion

Open **Osage → Behavior** and select **Put on desktop**. Click the plush to chat without bringing up the full app. The default greeting and occasional surprises are local. Choose **Only on request** to silence them.

- Ask for a subject in your own words or use `/draw a dragon riding a bicycle`. Follow with `/edit give it a raincoat`. The last generated sketch is kept in memory for this companion and chat. The caption remains in the conversation. The Sketchbook buttons are also available offline.
- **Let the model start conversations** opts into occasional requests with recent chat context. This may use your provider quota. Paid OpenRouter routes are excluded from companion-generated ideas.
- On Windows, **Visit window edges** uses visible window geometry. **Let Osage move other windows** is separate and off by default. Osage can nudge eligible windows horizontally. Pause or exit the companion to revoke access.
- **Share this monitor with the model** allows sending a reduced image of the entire companion display. Use a vision-capable model with `/look` or `/sketch`. Enabling both online initiative and screen sharing allows automatic screenshots. Hide sensitive information first. Change monitor, pause or close to revoke. On Linux the desktop window and capture controls are unavailable.
- For feedback open **Settings → Mailbox**. The default address is prefilled. Paste the invite from the maintainer and send your message. The ZIP option only saves a local file.

## Project status

Version 0.2.3 is a public native preview. Voice and the CLI account connector remain outside this build. Browser automation requires explicit setup of a local MCP server. Updates open the public releases page for manual installation. Performance varies by device and webview.

The source code is under the [MIT license](LICENSE). Artwork, audio, character designs, names and third-party materials belong to their respective owners. Their inclusion in the app does not relicense them under MIT. For feedback with attachments, see [mailbox setup](mailbox/README.md).
