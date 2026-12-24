# Customer chat checks

Open the [declined parcel demo](https://dellivery-production.up.railway.app/demo?scenario=refused&language=hinglish). Check for **Live TMS sandbox** and expand **Shipment timeline** to see the AWB. Use fictional details. Pair a phone to reply while watching the same case on a laptop. Open **Open in operations** and compare the AWB and the verified update. Disconnect the phone and use the reset arrow to repeat a scenario.

If the sandbox is busy, retry or choose **Use simulation**. A simulated run shows **No TMS writes** and can be repeated with a fresh shipment using **Start live**. Refreshing a conversation retains its mode. A pending live change should remain pending until verification succeeds. The evaluation routes use the caller’s sandbox key.

## Dispute a refusal

Previously the assistant counted an informal dispute and a request to receive the parcel as two failed clarifications. The next customer message reached the server, but the unassigned conversation was waiting for an employee.

Try one row at a time. The first answer should acknowledge the disputed record without guessing who declined. The second should move to delivery choices. The third should explain that a new attempt is still unbooked and offer an eligible day. Choosing a different time replaces the suggestion. Only confirming the displayed details submits a change.

| Language | Dispute the record | Ask to keep it | Ask about arrival | Correct the slot |
|---|---|---|---|---|
| English | I didn't refuse it. Who said that? | I still want my parcel | So when will you send my order? | Not morning, evening please |
| Hinglish | Maine nhi kiya decline, kisne bola | Chahiye bro mujhe | To Kab bhej rhe h Mera order | Subah nhi, shaam ko |
| Hindi | मैंने मना नहीं किया, किसने बोला? | मुझे चाहिए भाई | मेरा ऑर्डर कब आएगा? | सुबह नहीं, शाम को भेजिए |
| Tamil | நான் மறுக்கவில்லை, யார் சொன்னது? | எனக்கு பார்சல் வேணும் | என் ஆர்டர் எப்போது வரும்? | காலை வேண்டாம், மாலையில் அனுப்புங்கள் |
| Romanized Tamil | Naan reject pannala yaaru sonna | Enakku parcel venum | Eppo varum? | Maalai |

## Other checks

| Customer situation | What must happen |
|---|---|
| Missed call or no visit | Acknowledge the missed attempt. Ask for the missing day or slot. |
| An unfamiliar order | Ask if someone at home might have placed it. Seek confirmation before a return. |
| Rejected return | Do not return the parcel. Move to delivery preferences. |
| Exact hour, two choices or Sunday | Explain the available windows, ask for one choice and exclude Sunday. Use the India calendar through three days ahead. |
| An expired time or a late confirmation | Recheck the same-day cutoff before submitting. Suggest remaining windows or another day. |
| Customer already has the parcel | Send the mismatch to the desk. Do not request another attempt or mark delivery as independently verified. |
| Address in several messages | Retain the house, street and landmark. Validate the six-digit pincode. Stop for review on a city mismatch. |
| Online payment | Show the proposed switch. Distinguish an accepted switch from a payment receipt. Never request a PIN or OTP. |
| Payment or address plus a delivery slot | Show the changes together. Verify prerequisites before attempting the slot. If one action fails, disclose accepted changes and route the unresolved part for review. |
| Unclear answers | Offer choices. Flag two consecutive misunderstandings for the desk. Accept a meaningful follow-up while unassigned. |
| Requested employee | Wait for staff, with a return-to-assistant button. Once someone takes ownership, only that person replies. |
| Post-booking question | Show the recorded window. Escalate a new preference without scheduling again. |
| Lost phone response | Retry with the original message ID. Preserve the draft on failure. Reconnect to the same chat and check the receipt. |
| No initial response | Send one in-chat reminder at 15 minutes. Escalate at 30 minutes. A later message resumes an unassigned silent case. |
| STOP, abuse or requests for money | Opt out on STOP, close abuse politely, and refer refunds and discounts to the seller. |

## Evidence and limits

The cross-language regression repeats a ten-turn conversation for each combination of five shipment scenarios, four opening languages and four response languages. It checks each reply, the final corrected slot, the absence of early writes and STOP. This produces 80 runs and 800 customer turns from four scripts. These variations test state transitions and language switching. They are separate from the supplied 300-case replay.

Run `npm test` for conversation, provider, pairing and transport checks. Run `npm run build` and `npm run test:browser` for the paired phone, simulated lost responses, mobile screens and staff console. The [pilot replay](evaluation.md) is separate from the additional developer-authored regressions. The live sandbox scripts create synthetic shipments.

The public release uses localized responses and structured conversation state. Optional intent providers can classify a masked turn with its failure reason and current step. They cannot approve an action. A short message can have several meanings, so the agent can ask a follow-up or involve staff. These tests cover representative conversations and do not establish accuracy on every possible phrasing.
