# Dellivery pilot discovery

About 18% of COD shipments fail on the first attempt. The 40-person desk in Gurugram calls customers from a spreadsheet and reaches about 35%. An unresolved case can become a return to origin (RTO), costing the brand ₹150–₹200 in two-way freight.

## Users and current workflow

- **Customers** need a quick way to correct a contact or address issue, choose a new delivery slot, request prepaid, or decline an order. The pilot covers English, Hinglish, Hindi and Tamil.
- **Desk agents and operations leads** need to see what was agreed, distinguish a pending update from an applied one, and intervene when the customer asks or the agent is uncertain.
- **Brands** want fewer returns and visibility into delivery recovery and its cost. Couriers depend on a single accurate instruction reaching their transport management system (TMS).

The desk receives failed delivery reports, calls customers, collects details and manually books the next action. In the pilot, the TMS event opens a private web chat. The customer confirms the proposed action, and the application checks the TMS before reporting success. Silence gets one in-chat reminder at 15 minutes and moves to the desk at 30 minutes. Customers can stop the conversation at any time.

## Success measures

| Measure | Definition | Pilot target |
|---|---|---|
| RTO rate | Confirmed returns divided by first-failure shipments in a matured, comparable cohort | From 31% to below 24% in four weeks |
| Reattempt success | Shipments delivered following a reattempt divided by reattempted shipments with an observed final outcome | Above 70% |
| Time to resolution | First failed attempt to verified operational resolution | Median below two hours |
| Opening coverage | Eligible cases with a chat opened within 30 minutes | Track separately from openings viewed and customer replies |
| Recovery cost | Total pilot operating cost divided by distinct recovered shipments verified delivered | Investigate costs above ₹10 |

In week one, compare the pilot with similar desk-handled cases by brand, language and reason. Track missing final outcomes, response delays, handoffs, bad writes and opt-outs. A booked reattempt alone does not count as a delivery.

## Scope and risks

- **In scope.** First message by failure reason, confirmed reattempts and address updates, pincode checks, prepaid mode, confirmed returns, opt-out, a shipment timeline and staff takeover. The contest demo uses the isolated sandbox.
- **Scope exclusions.** Outbound SMS, WhatsApp transport, push, Telegram, voice and payment processing. Opening a web chat creates a place for recovery. Reaching real customers within 30 minutes would require an authorized distribution channel for the private chat link.
- **Uncertain write.** Record the approved action first, use the same idempotency key for retries and reconcile the shipment before announcing success. Check missed webhook events through polling.
- **Privacy and intent.** Mask identifiers and addresses before any model call or diagnostic logging. Use exact local data for the TMS action, check consent and stop on request. Route ambiguous changes to the desk and avoid refund or discount promises.
- **Evaluation.** Separate supplied scripts, unseen cases and real sandbox checks. Report outcome accuracy by language. Avoid claiming delivery savings from simulated orders.
