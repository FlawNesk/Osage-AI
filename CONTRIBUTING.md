# Contributing

Open an issue with the app version, operating system, steps, expected result and what happened. Omit secrets, private messages and screenshots with personal data. Prefer small changes with a regression test. Use a branch and open a pull request. Please keep UI strings available in English, Spanish, Japanese and Brazilian Portuguese.

## Theme submissions

Copy [the example](themes/after-the-train.json). Give it a short name and six colors using six-digit hex values. Files must be UTF-8 JSON smaller than 4 KiB. No scripts, URLs, CSS or additional fields are accepted. Test the import in **Appearance → Theme studio** and inspect both the composer and settings for contrast. Include a screenshot with no personal content. Submissions are reviewed before inclusion. There is no automatic download of third-party themes.

For character art, include only assets you made or have permission to distribute, state the license and remove private metadata. Test locally with the PNG import first. Avoid executable mods.

## Source map

- `src-tauri/src` contains desktop commands and native services. `chat.rs` parses streamed model responses and `sessions.rs` manages local SQLite history.
- `ui` contains the interface and motion. `bridge.js` exposes the local desktop commands.
- `mailbox` is an optional standalone Cloudflare Worker. No production credentials are needed for the offline tests.
- Keep configuration files, binaries, keys and personal data out of Git. Source contributions are offered under the project MIT license.
