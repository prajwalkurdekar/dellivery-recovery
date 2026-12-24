# Contest release

The [hosted pilot](https://dellivery-production.up.railway.app) includes the multilingual recovery changes from [commit 36cd859](https://github.com/prajwalkurdekar/dellivery-recovery/commit/36cd859). Its [build and test run](https://github.com/prajwalkurdekar/dellivery-recovery/actions/runs/51372694887) passed. See the [chat checks](chat-checks.md) for multilingual scenarios and expected replies.

For a landing page release, check each language and scenario combination. Confirm and reset the sample chat, verify that its timeline follows the selection and check that the preview makes no API calls. Then open a demo chat and the operations dashboard. The [landing page browser tests](../browser-tests/landing.spec.ts) cover these interactions.

The public demo completed the disputed-refusal flow in English, Hinglish, Hindi and Tamil. A paired browser session survived redeployment and a repeated message ID preserved one copy of the message. The public evaluation routes produced a single corrected booking after concurrent confirmations. A separate Hindi request switched payment mode and scheduled a new attempt, with payment still pending. These checks used synthetic shipments and phone-sized browsers. The initial release also verified employee sign-in, staff queue access and guest isolation. Credentials and sandbox keys stay outside Git.

Use one Node.js 22 server with persistent disk for the current Docker package. Serve the public origin over HTTPS. The hosting platform must keep the process and its reminder and polling jobs running between visits. Mount persistent storage at `/data` so restarts keep conversation history, operation keys and the local data key. Verify disk permissions for the container user. Use one replica while write coordination is process-local.

## Interactive sandbox demo

Set `DEMO_TMS_KEY` to a dedicated contest sandbox tenant on the server. Keep it separate from staff polling and evaluation. The guest can choose a supported scenario and language. The server assigns the synthetic customer name and gets the AWB from `POST /v1/sandbox/ndr`. It checks that AWB with `GET /v1/shipments/{awb}` before exposing the conversation. Guest chat and operations access are scoped to this case. Only status codes and timestamps from the TMS history are displayed.

The sandbox allows 30 requests per minute per key. The demo counts network attempts in a rolling 61-second window on persistent disk. It pauses creation at 20 requests to leave capacity for in-progress cases. Each retry and pincode lookup counts. Ordinary messages and browser refreshes use local state. Keep one server replica.

Starting a chat uses a random request ID that survives an interrupted connection. The server retains the assigned AWB and searches recent NDRs for the unique synthetic name if the creation response is lost. When startup fails, the visitor can retry or explicitly use simulation. For an existing live chat, verify each confirmed change against the same AWB. Reuse the operation key when retrying. A delayed read leaves a pending update and the background worker retries it. Address corrections and prepaid selection can leave the parent case in NDR. A pending payment is never proof of payment.

Before publishing, check the [phone flow](chat-checks.md), compare the same AWB and receipt in operations and verify the result independently in the sandbox. Run `npm test` and `npm run test:browser` without live credentials to exercise the [transport faults](../test/demo.test.mjs) and [mobile fallback](../browser-tests/sandbox.spec.ts).

## Isolated practice preview

```sh
docker build -t dellivery-recovery .
docker volume create dellivery-practice
docker run --rm --name dellivery-practice -p 127.0.0.1:8080:8080 \
  -e DEMO_ONLY=true -v dellivery-practice:/data dellivery-recovery
```

Open the landing page on port 8080 and try the sample shipment. For two devices, open the same reachable HTTPS origin on the laptop and scan its QR code. Keep the practice data volume separate from the evaluator environment.

## Railway deployment

The Railway configuration selects the repository Dockerfile and checks `/health`. Create a single service, attach a volume at `/data`, and generate its HTTPS domain. Deploy from a clean checkout of the reviewed commit with `railway up` so local credentials and pilot files stay outside the upload. The Free plan has a monthly usage limit and idle sleep, so check account eligibility, the available allowance and the timer behavior before relying on it for judging. [Railway Free plan](https://docs.railway.com/pricing/free-plan) · [Volume setup](https://docs.railway.com/volumes)

The workspace was on a 30-day, $5-credit trial at deployment on 23 December. Review the allowance and the plan changeover before the trial ends, which may happen before 31 January. No paid upgrade was selected. Test the same public URL and verify the mounted volume after any plan change or redeployment. [Workspace plans](https://railway.com/workspace/plans)

A [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) can preview the practice flow on another network. It depends on the local process and provides a temporary URL. Use a hosted HTTPS domain for the submission and verify the judge routes there.

## Judge-facing release

1. Build the selected commit. Deploy it with a separate persistent volume. Keep tokens in host secrets. Set `ENABLE_EVAL_HOOKS=true` for judging and use `DEMO_ONLY=false` so the evaluator can use its own sandbox key. A default tenant is optional for the two evaluation hooks. Use sample data on public guest paths.
2. Configure `DEMO_TMS_KEY` and check `/health`, `/`, `/demo`, and `/ops` with a signed-out session. Open the site on a phone using a different network. Scan and approve a QR invitation, then verify that the laptop and phone share the same sandbox AWB.
3. Run `npm run test:sandbox` against a separate test tenant. Repeat the two API calls against the candidate HTTPS origin and check its TMS result independently. Confirm one effective booking after a repeated customer confirmation. Check STOP and late replies.
4. Restart the candidate, verify the same case and timeline still exist, and test one reminder and escalation over a restart. Keep a record of the submitted commit and the last compatible release. Do not roll back by clearing the operation history.
5. Confirm hosting costs and availability through the required judging period before publishing. Submit the public repository, live URL, and three-line description only after these checks.

## Pilot limits

- The public interactive demo uses synthetic shipments in the contest sandbox. The home page preview, standalone guest dashboard and simulation fallback use sample data. Open operations directly from a live demo to inspect its sandbox shipment.
- Two-way translation substitutes private details locally and validates returned placeholders. Names that coincide with ordinary delivery words can be ambiguous. Keep using synthetic data and review unusual wording in the original before sending.
- The alternate Cloudflare and Supabase stack still needs a persistence and scheduler port. The Docker package runs the current implementation.
- The report measures the guided replay on the supplied set. Independent accuracy, cost per rescue, and hosted availability are separate release evidence.

## Walkthrough rehearsal

- **Wrong reschedule.** Start with what the operator sees and the customer impact. Compare the confirmed date and slot, the operation sent, and the TMS readback. If the TMS shows a different slot, leave the case pending, hold conflicting writes, and escalate with the original evidence. Give the customer a revised time after the team verifies it.
- **Trade-offs.** Explain why the demo uses isolated sample data, why a verified TMS update gates the success message, and where staff take over. Show the actual lost-response sandbox check, and explain what the scored replay measures.
- **Week one.** Compare comparable cohorts by brand, failure reason, and language. Track outreach, replies, verified reattempts, time to resolution, escalation, and unexpected writes. Report RTO and delivered reattempt rates once the shipments have final outcomes.

Three-line submission draft, for use after the live release checks pass:

```text
Dellivery helps customers recover failed COD deliveries through web chat in English, Hindi, Hinglish, and Tamil.
The agent confirms changes, writes them to the TMS, and shares shipment history with operations.
The submission includes a two-device QR demo, a supplied-set evaluation report, and a live sandbox check for a lost booking response.
```
