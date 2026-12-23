# Dellivery delivery recovery

An AccioJob contest pilot for recovering failed cash-on-delivery shipments. This revision includes a responsive customer chat, a multilingual delivery agent and a local API backed by the Dellivery sandbox.

## Run the chat

Requires Node.js 22.14 or newer. Run `npm ci`, `npm run build` and `npm start`, then open http://127.0.0.1:3000. The labeled practice chat starts without any credentials. Try a scenario, type a custom message or use a quick reply, and choose a language manually or leave detection on.

To open a private chat attached to the live sandbox, configure `TMS_SANDBOX_KEY` and a long random `CUSTOMER_INVITE_SECRET` in a local `.env` file. An operator can POST `{"awb":"YOUR_SANDBOX_AWB"}` to `/api/customer/invitations` with `Authorization: Bearer <invite secret>`. Open the returned path on the same origin. The fragment contains a private access token. Share it only with the intended customer.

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
- Run `npm run test:sandbox` with `TMS_SANDBOX_KEY` in the environment, or in a local ignored `.tms-local-key` file. This creates a fresh test shipment and changes its delivery slot. The check drops one successful write response and verifies exactly one booking in the sandbox history.

See the [discovery note](docs/discovery.md) for the operational workflow, pilot goals and scope. This milestone uses SQLite and a single server process. The staff dashboard, Cloudflare and Supabase deployment, and model evaluation remain upcoming work.
