# Private mailbox for Osage AI 0.2.2

The official client includes the public HTTPS mailbox address. Users need an invitation to send. Bot credentials, invitations and owner IDs stay outside the client. Users can disconnect, restore the official address with the Osage AI button or set a different origin. Local ZIP export remains offline and unencrypted.

## Upgrade an existing 0.1.7 mailbox

1. Back up D1 privately. Keep the existing Worker name, hostname, D1 database ID, DB binding, secret names, Discord bot, owner and schedule. Do not create a second database for this path. Keep any existing PLAYTEST_VERSION setting if old clients still use the version route.
2. In this directory copy wrangler.toml.example to the ignored wrangler.toml. Use the actual deployment settings from your private configuration, including routes or custom domains. Review the diff before deployment.
3. Apply schema.sql to that same database before updating the Worker. The SQL is repeatable. It creates the reply_media table and a partial index. Existing tickets, image data URIs, reply text, queue attempts, DM links and cursor remain in place. The regular 30-day expiry still runs. The service never touches desktop chat history.
4. Deploy the Worker with the same bindings and verify an existing text receipt from a beta client. Old clients still use POST /tickets and GET /reply. Viewing new media replies requires 0.2.0 or later. The new app uses a separate vault namespace and does not import private beta credentials. Keep the old client/account for earlier receipts.
5. For rollback, keep the added table/index and restore the previous Worker version. Drain new media notifications first, since the beta sender treats all uploads as JPEG. Do not reset the cursor or reimport data during an ordinary upgrade.

## Operator commands

Run from this directory with a recent Node.js and Wrangler. These commands affect your account. Substitute your own database name for YOUR_DB. The creation command is for a fresh deployment only.

```powershell
node test.mjs
npx wrangler login
# Fresh installation only
npx wrangler d1 create YOUR_DB
Copy-Item wrangler.toml.example wrangler.toml
# Set the Worker name, D1 name and D1 ID locally before continuing.
npx wrangler d1 execute YOUR_DB --remote --file schema.sql
npx wrangler deploy
# Fresh installation only, enter distinct random values at the prompts
npx wrangler secret put ADMIN
npx wrangler secret put INVITE
# Optional Discord DM delivery and replies
npx wrangler secret put DISCORD_BOT_TOKEN
npx wrangler secret put DISCORD_OWNER_ID
```

Keep ADMIN private to the operator. The service origin is public. Share the INVITE only with intended senders. Rotate the invitation if disclosed. Keep secrets out of source, logs and URLs. Protect the service with appropriate Cloudflare request limits. The shared invite does not identify individual users. The Worker requires both ADMIN and INVITE to serve authenticated APIs.

## Send and reply

- In **Settings → Mailbox** apply a trusted HTTPS origin without a path, credentials, query or fragment. Review the displayed host, enter a nickname, select the category, add a message and/or file, then paste the invite and send. The endpoint is saved in mailbox.txt under app data. Disconnect removes the endpoint. Invites are not saved.
- Online receipts stay in Windows Credential Manager or Linux Secret Service. The same desktop account and origin are required for retrieval. The app checks up to ten recent receipts on demand and every 25 seconds while the mailbox is visible. The client requests media only when opened. Losing vault access or the receipt prevents retrieval. A timeout can occur after acceptance, so check replies before resending.
- The bot must be able to DM the configured owner. Use Discord **Reply** on the original bot DM. Send text, one directly uploaded GIF/MP4/PNG/JPEG, or both. Links, embeds and GIF picker links do not upload a file. The next sync saves the latest valid direct reply and reacts ✅ to the original notice when first answered. A later text-only reply removes the previous media. A reaction on an older answer does not confirm a replacement.
- The built-in /inbox accepts ADMIN for reviewing incoming attachments and sending text replies. Authenticated GET /admin/discord checks configuration. POST /admin/sync runs a sync. POST /admin/discord with a ticket id retries only a due queued notification. Scheduled processing retries delivery at ten-minute intervals up to eight tries.
- Each ticket has one current answer. The client receives only metadata via GET /reply. GET /reply/media?v=VERSION requires the same receipt bearer. The Worker validates owner, DM channel, message reference, CDN host, channel and attachment ID. It stores bytes in D1 and discards signed URLs. No bot authorization header goes to the CDN.

## Limits and privacy

One file up to **1 MiB** each way. Use standalone MP4 with a supported video codec, static PNG, JPEG or GIF. Worker checks file signatures and container structure. It does not transcode or guarantee playback on every Windows or Linux WebView. Keep each dimension within 8192 and area within 16 megapixels. GIFs allow 240 frames and 96 million canvas pixels across frames. Unsupported or multiple Discord attachments skip the entire reply. Resend as a new direct reply.

There are at most 100 accepted tickets per rolling day, 96 active sender attachments and 96 stored reply attachments across the mailbox. Text remains available when media capacity is full. D1 expires tickets and linked media 30 days after ticket creation via cron. **Files retain original metadata**, possibly including location. Strip sensitive metadata first. Discord DMs, local ZIPs, backups and vault receipts have independent retention. This mailbox does not provide end-to-end encryption.

## Local checks

Use Node 24 with built-in SQLite. Tests run offline with generated fixtures, an in-memory 0.1.7 schema and mocked Discord and UI calls. The MP4 test exercises box parsing and byte transport using synthetic boxes. It does not exercise a decoder. Rust unit tests live in src-tauri/src/mail.rs and run with the desktop test suite.

Before rollout use a disposable private mailbox. Send each format from the app, verify the DM attachment, reply with an actual small file, reopen the app, check the preview and test a text-only replacement. Check MP4 playback on both target WebViews. Confirm invalid invites fail, a disconnected client stays offline, and ZIP export contains no endpoint or invitation.
