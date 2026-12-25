# Dellivery · Failed delivery recovery

[Live application](https://dellivery-production.up.railway.app/) · [Architecture and data model](ARCHITECTURE.md) · [Discovery](docs/discovery.md) · [Evaluation](docs/evaluation.md)

An AccioJob contest pilot for recovering failed cash-on-delivery shipments. This revision includes a responsive customer chat, a multilingual delivery agent, an operations dashboard and a local API backed by the Dellivery sandbox.

[Open the live demo](https://dellivery-production.up.railway.app/demo) or choose a language and one of five scenarios on the [home page](https://dellivery-production.up.railway.app). **Live TMS sandbox** creates a synthetic failed delivery in the contest sandbox. Confirm a change and expand **Shipment timeline** to check the AWB, latest verified status and time. **Open in operations** shows the same case. Use sample details only. The sandbox dispatches no parcels and collects no payments.

If the sandbox cannot open a shipment, choose **Try again** or **Use simulation**. Simulation is clearly labelled and makes no TMS calls. **Start live** opens a fresh sandbox case. An existing live conversation keeps its AWB during outages. Unverified updates stay pending. The [How it works example](https://dellivery-production.up.railway.app/#workflow) runs entirely in the browser.

Try [a disputed refusal in Hinglish](https://dellivery-production.up.railway.app/demo?scenario=refused&language=hinglish). Follow the [multilingual chat checks](docs/chat-checks.md) to test informal replies, scheduling, address corrections, payment changes, staff handoff and interrupted connections. You can switch language mid-chat. The assistant remembers preferences for this shipment and asks for confirmation before a transport change.

## Test access and two-minute walkthrough

No signup, password or personal phone number is required for the public walkthrough. Use fictional details only.

1. Open the [customer demo](https://dellivery-production.up.railway.app/demo?scenario=reschedule&language=en) in a private window. Look for **Live TMS sandbox** and note the AWB in **Shipment timeline**.
2. Choose the suggested morning slot. Check the proposed date, then confirm. The receipt should show **Reattempt scheduled**. Select **Open in operations** to compare the AWB and timeline. A pending result means the sandbox has yet to verify the change.
3. For human takeover, start a fresh case and select **Talk to a person**. Open the case in operations, select **Take over** and send a reply. Check that it appears in the customer tab. Sending STOP makes the case read-only.
4. For a separate multi-case exercise, visit [Operations](https://dellivery-production.up.railway.app/ops) and select **Open guest dashboard**. This creates four simulated cases. Staff sign-in is restricted to provisioned accounts. No shared staff password is published.

## Feature status

| Area | What works | Boundary |
|---|---|---|
| M1 Discovery | Workflow, baseline, metrics and risks | Targets need a real pilot |
| M2 Transport | Paged polling, backoff, rate limiting, idempotent updates and readback | Contest sandbox only |
| M3 Agent | English, Hindi, Hinglish and Tamil, corrections, combined confirmations, refusal, abuse and one reminder | Outreach is in web chat. No external notifications or calls |
| M4 Outcomes | Slot, address with landmark, prepaid request, return and opt-out with a shipment timeline | Payment and final delivery are separate outcomes |
| M5 Operations | Queue filters, takeover, translation preview and metrics | Recovery actions are a proxy for deliveries saved |
| M6 Safety | Protected provider inputs, generic diagnostics, STOP and promise checks | Use synthetic data. Free text can be ambiguous |
| Additional | QR pairing, native scripts, sandbox pincode checks and 300-case replay | Full brand settings and measured cost per rescue remain future work |

## AI usage log

I chose the recovery workflows, set the rules for human takeover and tested the demo on my phone. When I found that the assistant missed informal Hinglish replies, I shared the conversation and asked for improvements across all four languages.

| Stage | How I used AI | Verification |
|---|---|---|
| Planning and design | I used ChatGPT and Codex to explore design options and chose a web chat with QR pairing, a live sandbox demo and a simulation fallback. | Reviewed the client brief and kickoff notes and tested the mobile layout |
| Implementation | I used Codex as a coding assistant to write and revise the frontend, backend, TMS integration and automated tests. It also helped with documentation and deployment. | Node tests, browser tests, GitHub Actions and live sandbox checks |
| Runtime | Guided rules handle routine turns. Gemini translates unfamiliar operations messages. Optional classifier adapters can suggest an intent. | The server validates actions. Staff review outbound translations before sending |
| Evaluation | Codex built the replay harness and used supplied examples to improve the agent. | The published result covers the supplied examples only. The replay uses no hosted model |

## Run the chat

Requires Node.js 22.14 or newer. Run `npm ci`, `npm run build` and `npm start`, then open [the local demo](http://127.0.0.1:3000/demo). Type a custom message or use a quick reply. Choose a language manually or leave detection on.

For sandbox demos, create a dedicated tenant using `POST /v1/sandbox/tenants` with a JSON `name` at the [contest TMS](https://d2fx6o52qv8n2b.cloudfront.net/). Set `DEMO_TMS_KEY` in the ignored `.env` or the host's secrets and restart. Keep the staff polling key `TMS_SANDBOX_KEY` separate. A missing demo key or `DEMO_ONLY=true` selects local simulation. The evaluation hooks use the caller's own key.

A new sandbox chat typically uses two TMS requests to create and read the shipment. A confirmed action normally uses two more to submit and verify it. Pincode checks, retries and multi-action requests can add calls. Ordinary chat, device sync and timeline views read local state. See the [release runbook](docs/release.md) for limits and recovery.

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

Take over a case to pause AI replies. Read incoming translations alongside originals. Translate an English draft into the customer's current language, edit the preview if needed and send it explicitly. Common phrases work in all four languages without provider credentials. For Gemini translation, configure `GEMINI_API_KEY` in the ignored local `.env.gemini` file or as a server environment variable. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`. Translation sends reviewed delivery vocabulary and numbered placeholders to the provider. The server restores protected details such as names, addresses and shipment references in the preview, leaving phone numbers hidden. Unrecognized words can remain in the original language. Missing, duplicated or reordered placeholders cause the preview to be rejected. Use synthetic chat data in the local demo. The conversation agent continues to use its separate delivery-word filter for AI intent detection. Resolving an operator-owned chat closes the conversation without creating a TMS booking or marking a parcel delivered.

### AI providers

Guided chat works without credentials. The server can use an OpenAI-compatible chat completions URL with `AI_PRIMARY_URL`, `AI_PRIMARY_KEY` and `AI_PRIMARY_MODEL`. Use the corresponding `AI_BACKUP_*` variables to configure a second provider. These variables are server-side. Providers see only recognized delivery words and non-identifying context. Application rules handle confirmations, safety, validation and transport writes. The `interpret(input)` interface supports additional providers through a server adapter. Live provider quality and free-tier capacity require testing with configured credentials.

### Evaluation API

For local setup, copy [the environment template](.env.example) to `.env` if the file does not exist. Set `ENABLE_EVAL_HOOKS=true` and run `npm start`. Both hooks are disabled by default locally and enabled on the public deployment. Use the base URL `https://dellivery-production.up.railway.app` and JSON content type.

- `POST /api/eval/conversations` accepts `awb` and `tms_api_key`.
- `POST /api/eval/conversations/{id}/messages` accepts `text`.

Example request bodies, in order, with placeholders for a test tenant and one of its open AWBs

```json
{"awb":"YOUR_AWB","tms_api_key":"YOUR_SANDBOX_KEY"}
```

```json
{"text":"Please try tomorrow afternoon"}
```

Use the first response's `conversation_id` for `{id}`. Both responses include `messages`, an array of objects with a `text` field. Confirm the proposal in a separate message and check the same AWB with the caller's sandbox key.

Use a sandbox tenant. The service stores its development state under the ignored `.local/` directory. The database and its encryption key are both local development files. Keep that directory out of a repository or backup shared with others.

## Verify

- Run `npm test` for local tests.
- Run `npm run test:demo:sandbox` with a dedicated `DEMO_TMS_KEY` for a live integration check. It creates one synthetic shipment, drops the successful creation and booking responses, repeats the confirmation, and checks the ops timeline against an independent TMS read.
- Run `npx playwright install chromium`, `npm run build` and `npm run test:browser` for phone-sized and desktop browser tests.
- Run `npm run eval -- <path to sample_conversations.jsonl>` for the 300-case supplied replay. See the [published results and limitations](docs/evaluation.md).
- Run `npm run test:sandbox` with `TMS_SANDBOX_KEY` in the environment, or in a local ignored `.tms-local-key` file. This creates a fresh test shipment and changes its delivery slot. The check drops one successful write response and verifies exactly one booking in the sandbox history.
- Run `npm run test:sandbox:languages` for the two independent live checks covering Tamil pincode correction and Hindi slot changes. It uses the same sandbox key and creates two fresh synthetic shipments.

See the [discovery note](docs/discovery.md) for the operational workflow and the [release runbook](docs/release.md) for public-host requirements and submission checks.
