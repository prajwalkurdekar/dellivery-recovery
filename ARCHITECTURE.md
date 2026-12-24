# Dellivery recovery architecture

One Node.js process serves the React application, serializes changes to each conversation and runs the background jobs. The transport management system (TMS) is authoritative for shipment updates. The local database holds the conversation and the evidence for each decision.

```mermaid
flowchart TD
    TMS["Contest TMS sandbox"] -->|Open NDR pages| Poll["Staff poller"]
    Poll --> Agent["Conversation agent"]
    Guest["Interactive demo"] -->|Create synthetic NDR| Client["TMS client"]
    Guest --> Chat["Customer chat or paired phone"]
    Judge["Evaluation client"] -->|AWB and tenant key| API["Node HTTP routes"]
    Chat <--> API
    API <--> Agent
    Agent -->|Protected words| Model["Optional intent model"]
    Model -->|Suggestion| Agent
    Agent -->|Pincode lookup or confirmed action| Client
    Client <-->|Write and read back| TMS
    Agent <--> DB[("Encrypted records in SQLite")]
    Jobs["Reminder and reconciliation worker"] --> Agent
    Ops["Operations console"] <--> API
    API <--> DB
    API <-->|Protected translation| Gemini["Translation provider"]
```

## Following one failed delivery

1. **Intake.** The [server](src/server.mjs) polls one page of eight open NDRs per minute when a staff key is configured. It follows the next page and repeats a page after a failed read. The evaluator supplies its own AWB and key. A [public demo](src/demo.mjs) creates a fresh synthetic NDR under a separate tenant and verifies the AWB before opening chat.
2. **Conversation.** The [agent](src/agent.mjs) chooses an opening by failure reason, follows language changes and keeps a draft for the shipment. Dates use India time, today through three days ahead, excluding Sundays. The agent rechecks availability at confirmation. Address changes require a street, landmark and serviceable six-digit pincode. The sandbox may omit the city, so the serviceability result alone cannot establish a city match.
3. **Commit.** An explicit confirmation turns the current proposal into a persisted operation. The [TMS client](src/tms.mjs) uses a stable idempotency key. It reads the shipment to compare the requested fields before recording success. For combined changes it verifies prerequisites before booking the reattempt that closes the NDR.
4. **Recovery.** A lost write response triggers a shipment read. If the requested state is present, the agent records success once. Otherwise it retries with the same key or leaves the operation pending. A definitive rejection goes to review. Previously verified steps remain in the timeline.
5. **Intervention.** A worker checks due cases every 30 seconds. An unanswered opening gets one reminder after 15 minutes. At 30 minutes of inactivity the case moves to the desk. A late reply can resume automatic escalation before takeover. An operator who takes ownership suppresses bot replies. STOP opts out locally and requests the TMS opt-out even during takeover.

## Data model

The [store](src/store.mjs) uses SQLite in WAL mode. Each conversation is an aggregate. Messages and timeline events are arrays inside its encrypted record.

| Table | Key and fields | Use |
|---|---|---|
| `conversations` | `id`, encrypted `content` | Tenant scope, AWB, reason, audience, language, status, messages, timeline, draft, operation queue, owner, pairing and transport snapshot |
| `demo_starts` | Hashed start ID, creation time, encrypted content | Recover the same synthetic shipment after a connection loss or refresh |
| `demo_requests` | Tenant scope hash and request time | Persist the rolling demo request count across restarts |

The conversation ID is derived from tenant scope and NDR ID, with AWB as the fallback. Sandbox demo IDs have a separate namespace. Message IDs suppress repeat submissions. Pairing requires approval of a matching code and grants the phone customer controls for one case. Guest operations access uses a separate token. Staff access is scoped by tenant, role and brand.

## Choices and limitations

| Choice | Benefit | Cost or next step |
|---|---|---|
| Polling | Works with the documented API without a public webhook receiver | Large backlogs increase delay. Add authenticated webhooks with periodic reconciliation for scale |
| One replica and SQLite | Durable operations and simple per-case locking | Locks are process-local. Multiple replicas need a shared database and coordinated workers |
| Guided decisions with optional classification | The model cannot authorize a return or booking | Unfamiliar wording can require clarification or staff takeover |
| Separate demo quota | New starts pause at 20 network attempts in 61 seconds, reserving capacity within the 30-request limit | Visitors can explicitly choose simulation. An existing live write stays on its original tenant |
| Protected translation | The provider receives reviewed vocabulary and temporary placeholders. The server restores private values locally and hides phones in the preview | Unknown words may remain untranslated. Damaged placeholders trigger fallback or manual review |

Server credentials stay outside the browser bundle. The data key and encrypted records share the mounted volume. A production rollout needs separate key management, retention controls and a review of provider access. A sleeping host delays scheduled work until it wakes.

## Measuring recovery

The [ops console](src/ops.mjs) counts contacted cases with at least one assistant or staff message. Resolved cases have status `resolved`. The recovery percentage divides resolved cases with a verified reattempt, address or payment-mode change by contacted cases. Median resolution time runs from case creation to resolution. To measure actual rescues, join later delivery scans to the AWB and compare final RTO and delivery rates against a comparable cohort.

See the [discovery note](docs/discovery.md), [300-case evaluation](docs/evaluation.md) and [live lost-response check](scripts/demo-sandbox-check.mjs).
