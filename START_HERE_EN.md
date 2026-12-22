# Osage AI 0.2.3 · First run

**Windows x64** · Download `Osage-AI_0.2.3_windows_x64.msi` from the [official release](https://github.com/FlawNesk/Osage-AI/releases/tag/v0.2.3). Run it and open **Osage AI** from Start. The installer is unsigned. If Windows blocks it, stop and report the warning. You need WebView2. The MSI can download it from Microsoft when missing. The optional ZIP requires an existing WebView2 installation. Extract it before starting `osage-ai.exe`.

**Linux x86_64** · The AppImage needs system EGL. On Ubuntu 24.04, install `libegl1` if `libEGL.so.1` is missing. See the [Linux guide](https://github.com/FlawNesk/Osage-AI/blob/main/docs/LINUX.md) for AppImage and Debian packages.

## Get a reply

You need internet access, your own NVIDIA account with API access and a working system keyring. You do not need a dedicated GPU or a local language model. Provider limits and charges can apply.

1. Choose **English** in the welcome window. Select **Get an NVIDIA key** to open [NVIDIA’s model page](https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b).
2. Sign in, follow NVIDIA’s instructions to generate a key and copy it. Paste it only into the **NVIDIA key** field in Osage AI.
3. Select **Test connection** once. It sends a test sentence and may use your quota. Allow up to 90 seconds. After success the app saves your key in the system keyring.
4. Select **Start chat**. Follow the tour with **Next** or skip it. Type **Reply with the word ready.** and press Enter. A model reply completes the test.

**Try without a key** or **Open preview** opens a local demo with a fixed answer. To connect later, return to **Launcher** and open **Settings → Connections**.

## If you get stuck

Check your internet access. For an invalid key, verify that the key came from NVIDIA. For rate limits or an unavailable model, wait before trying again. On Linux, unlock the desktop keyring first.

Send the following privately to your host or use **Settings → Mailbox** if you have an invite. The official address is prefilled. Saving a ZIP alone does not send it.

- App version and Windows version or Linux distribution
- Last successful step (download / open / get a key / connect / receive a reply)
- What you expected and what happened, including any error code
- Optional suggestion

**Never send your key, a screenshot showing it, private chats or unredacted logs.**
