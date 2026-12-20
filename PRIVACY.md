# What leaves the device

- Chat history and preferences are local files in the app data directory. They are not encrypted by this app. Keys are kept separately using Windows Credential Manager or the desktop Secret Service. The optional NVIDIA_API_KEY and OPENROUTER_API_KEY environment variables take precedence.
- The connection test sends a short prompt to NVIDIA. Using an online model sends your messages, relevant conversation history, selected attachments, approved tool outputs and enabled skill instructions to the selected service. OpenRouter can route requests to other providers. Check the provider's terms before sending sensitive content.
- Search requests go to the selected search service. You choose which results to include. The GitHub release check makes a version request when the launcher opens unless you turn it off. Like any server, these services can see network metadata such as your IP address.
- Discord Rich Presence is optional. It sends preset labels, an app icon and a timestamp with a playful 670-hour head start to the local Discord client. No messages, file paths or track names are included.
- Music mode analyzes the system output locally, including sounds from other apps. Turn it off when done. The app does not request microphone input. The companion uses the same chat as the main window.
- Only run local MCP programs you trust. Starting a program gives it your normal operating system permissions. Review requests before approving them. The app's prompts do not sandbox a third-party server.
- Feedback is optional. A local ZIP is unencrypted. If you configure the mailbox, the operator receives the name, text and original attachment you submit, including any metadata. The operator may forward them to a private Discord inbox. The reference Worker expires tickets after 30 days. Discord copies are independent. See [mailbox details](mailbox/README.md).

Never put API keys, private conversations or unredacted logs in a public issue. For sensitive bugs use GitHub private vulnerability reporting when available, or contact the maintainer privately.
