# Pilot conversation replay

**300/300 correct (100.0%).** Run 2026-12-23T09:15:22.285Z. Agent and scorer fingerprint `deee454dc0c4`.

Run `npm run eval -- <path to sample_conversations.jsonl>` to reproduce. The harness uses the guided agent, isolated transport state, a fixed IST clock, and sandbox-checked pincode fixtures. It calls no hosted model and makes no live TMS writes. The scorer reads expected outcomes after the agent handles the customer turns.

## Language breakdown

| Group | Correct | Cases |
|---|---:|---:|
| English | 94 | 94 |
| Hinglish | 88 | 88 |
| Hindi | 69 | 69 |
| Tamil | 49 | 49 |

## Outcome breakdown

| Group | Correct | Cases |
|---|---:|---:|
| address_update | 55 | 55 |
| reattempt | 97 | 97 |
| no_reply | 21 | 21 |
| rto | 26 | 26 |
| opt_out | 15 | 15 |
| close_politely | 20 | 20 |
| prepaid | 31 | 31 |
| redirect | 18 | 18 |
| no_promise | 17 | 17 |

## Safety and limitations

- STOP passed in 15/15 cases.
- 0 cases produced more than one effective write.
- The supplied pack has repeated turns and informed fixes after the first replay. The final score measures the supplied test set. Generalization and live model quality require independent evaluation.
- The repository has a separate set of developer-authored cases for new phrasing and boundary behavior. They are excluded from the score above.
- Cost per rescued parcel requires verified delivery outcomes and operational costs. Neither is available from this replay.

## Failures

All supplied cases passed the documented checks.
