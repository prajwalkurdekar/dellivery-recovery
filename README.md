# Dellivery delivery recovery

An AccioJob contest pilot for recovering failed cash-on-delivery shipments. This revision includes a responsive customer chat, a multilingual delivery agent, an operations dashboard and a local API backed by the Dellivery sandbox.

[Open Dellivery](https://dellivery-production.up.railway.app) and choose a language below the demo button. Pick one of five illustrated scenarios to open a practice chat in that language. The [How it works example](https://dellivery-production.up.railway.app/#workflow) lets you confirm a delivery slot and see the sample timeline change on the same page. That example runs in the browser without creating a shipment.

Try [a disputed refusal in Hinglish](https://dellivery-production.up.railway.app/demo?scenario=refused&language=hinglish). Follow the [multilingual chat checks](docs/chat-checks.md) to test informal replies, scheduling, address corrections, payment changes, staff handoff and interrupted connections. You can switch language mid-chat. The assistant remembers preferences for this shipment and asks for confirmation before a transport change.

## Run the chat

Requires Node.js 22.14 or newer. Run `npm ci`, `npm run build` and `npm start`, then open http://127.0.0.1:3000. The landing page links to the instant practice demo at `/demo` and the operations dashboard at `/ops`. Choose a failure scenario, type a custom message or use a quick reply, and choose a language manually or leave detection on. Practice changes appear in the sample shipment timeline and never write to the live TMS.

The default local booking cutoffs are noon for morning, 5 pm for afternoon and 10 pm for evening in India. These are pilot settings. To change them, set `SLOT_CUTOFFS_IST` to three increasing comma-separated 24-hour times such as `12:00,17:00,22:00`. The agent checks them when preparing a suggestion and again at confirmation.

### Pair a phone

1. Open the demo on the laptop and choose **Pair a phone**.
2. Scan the QR code and tap **Request pairing**. Check that both screens show the same code and approve on the laptop.
3. Reply from the phone and open the same sample shipment via **Open in operations** on the laptop. Disconnect on either device to give customer input back to the laptop.

On a local network, the phone needs a reachable server address. Start a demo-only instance with a separate `LOCAL_DATA_DIR`, `HOST` set to the laptop’s Wi-Fi IP, a free `PORT`, `DEMO_PAIR_ORIGIN` set to that address and port, and `DEMO_ONLY=true`. Both devices must be on a network that permits connections to the laptop. Loopback addresses work for same-computer testing. Demo-only mode disables staff authentication, configured model calls, live TMS polling and the evaluation routes. Use HTTPS for deployment. Pairing invitations expire after five minutes, are single-use and grant access to one sample shipment after approval.

To open a private chat attached to the live sandbox, configure `TMS_SANDBOX_KEY` and a long random `CUSTOMER_INVITE_SECRET` in a local `.env` file. An operator can POST `{"awb":"YOUR_SANDBOX_AWB"}` to `/api/customer/invitations` with `Authorization: Bearer <invite secret>`. Open the returned path on the same origin. The fragment contains a private access token. Share it only with the intended customer.

## Run the operations dashboard

Open `/ops` on the same origin. **Open guest dashboard** creates an isolated workspace with four sample cases. Open the sample customer chat from a case. On a phone, the queue and case detail are separate screens. On desktop, they sit side by side.

The staff queue reads new open NDRs from the configured `TMS_SANDBOX_KEY` in rate-limited pages. Staff sign in with admin-provisioned accounts. Generate the salted `passwordHash` by piping a password into `node scripts/ops-hash.mjs`. Use a secure input method and keep the digest in the local environment. Set `OPS_ACCOUNTS` in `.env` as an array of objects with `email`, `name`, `passwordHash`, `role` and `brands`. Roles are `agent`, `lead` and `admin`. Agent and lead access is limited to assigned brands. Admin has access to all brands in the configured tenant. Staff sessions are local to the server process and expire after eight hours.

Take over a case to pause AI replies. Read incoming translations alongside originals. Translate an English draft into the customer's current language, edit the preview if needed and send it explicitly. Common phrases work in all four languages without provider credentials. For Gemini translation, configure `GEMINI_API_KEY` in the ignored local `.env.gemini` file or as a server environment variable. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`. The translation request hides phone numbers and sends the remaining text, including names or addresses if present. Use synthetic chat data in the local demo. The conversation agent continues to use its separate delivery-word filter for AI intent detection. Resolving an operator-owned chat closes the conversation without creating a TMS booking or marking a parcel delivered.

### AI providers

Guided chat works without credentials. The server can use an OpenAI-compatible chat completions URL with `AI_PRIMARY_URL`, `AI_PRIMARY_KEY` and `AI_PRIMARY_MODEL`. Use the corresponding `AI_BACKUP_*` variables to configure a second provider. These variables are server-side. Providers see only recognized delivery words and non-identifying context. Application rules handle confirmations, safety, validation and transport writes. The `interpret(input)` interface supports additional providers through a server adapter. Live provider quality and free-tier capacity require testing with configured credentials.

### Evaluation API

Copy `.env.example` to `.env`, set `ENABLE_EVAL_HOOKS=true` for an isolated development run, then run `npm start`. The HTTP server binds to loopback. Both hooks are disabled by default.

- `POST /api/eval/conversations` accepts `awb` and `tms_api_key`.
- `POST /api/eval/conversations/{id}/messages` accepts `text`.

Use a sandbox tenant. The service stores its development state under the ignored `.local/` directory. The database and its encryption key are both local development files. Keep that directory out of a repository or backup shared with others.

## Verify

- Run `npm test` for local tests.
- Run `npx playwright install chromium`, `npm run build` and `npm run test:browser` for phone-sized and desktop browser tests.
- Run `npm run eval -- <path to sample_conversations.jsonl>` for the 300-case supplied replay. See the [published results and limitations](docs/evaluation.md).
- Run `npm run test:sandbox` with `TMS_SANDBOX_KEY` in the environment, or in a local ignored `.tms-local-key` file. This creates a fresh test shipment and changes its delivery slot. The check drops one successful write response and verifies exactly one booking in the sandbox history.
- Run `npm run test:sandbox:languages` for the two independent live checks covering Tamil pincode correction and Hindi slot changes. It uses the same sandbox key and creates two fresh synthetic shipments.

See the [discovery note](docs/discovery.md) for the operational workflow and the [release runbook](docs/release.md) for public-host requirements and submission checks.
