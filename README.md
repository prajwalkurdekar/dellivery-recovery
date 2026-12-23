# Dellivery delivery recovery

An AccioJob contest pilot for recovering failed cash-on-delivery shipments. This revision establishes the local API and verifies a reschedule against the Dellivery sandbox, including a lost write response.

## Run the local milestone

Requires Node.js 22.14 or newer. Copy `.env.example` to `.env`, set `ENABLE_EVAL_HOOKS=true` for an isolated development run, then run `npm start`. The HTTP server binds to loopback. Both hooks are disabled by default.

- `POST /api/eval/conversations` accepts `awb` and `tms_api_key`.
- `POST /api/eval/conversations/{id}/messages` accepts `text`.

Use a sandbox tenant. The service stores its development state under the ignored `.local/` directory. The database and its encryption key are both local development files. Keep that directory out of a repository or backup shared with others.

## Verify

- Run `npm test` for local tests.
- Run `npm run test:sandbox` with `TMS_SANDBOX_KEY` in the environment, or in a local ignored `.tms-local-key` file. This creates a fresh test shipment and changes its delivery slot. The check drops one successful write response and verifies exactly one booking in the sandbox history.

See the [discovery note](docs/discovery.md) for the operational workflow, pilot goals and scope. The local milestone uses SQLite and a single server process. The planned Cloudflare and Supabase release, customer site, staff dashboard and AI provider evaluation are further milestones.
