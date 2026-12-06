# MFS payments: TrxID flow in depth

## Payment state machine

```
created ──► awaiting_payment ──► pending_verification ──► paid
                 │                       │
                 └──► expired            └──► rejected (reason)  ──► awaiting_payment (retry)
```

Only two things may move a payment to `paid`:
1. A successful **merchant API** verify/execute/query response for that payment ID.
2. A **match** against an authoritative record (merchant statement export, or an inbound SMS from the provider on the merchant SIM) — or an explicit staff approval that is audit-logged with the user who approved it.

## Schema (Mongoose sketch)

```js
const PaymentSchema = new Schema({
  orderId:   { type: ObjectId, ref: 'Order', index: true, required: true },
  method:    { type: String, enum: ['bkash', 'nagad', 'rocket', 'upay', 'card', 'cod'], required: true },
  amount:    { type: Number, required: true },          // poisha (integer)
  status:    { type: String, enum: ['awaiting_payment','pending_verification','paid','rejected','expired'], default: 'awaiting_payment' },
  trxId:     { type: String, uppercase: true, trim: true },
  senderMsisdn: String,                                   // E.164
  providerRef:  String,                                   // paymentID from merchant API
  verifiedBy:   { type: String, enum: ['api', 'sms', 'staff'] },
  verifiedAt:   Date,
  rejectReason: String,
  history: [{ at: Date, from: String, to: String, by: ObjectId, note: String }],
}, { timestamps: true });

// A TrxID can pay for exactly one order, per provider
PaymentSchema.index({ method: 1, trxId: 1 }, { unique: true, partialFilterExpression: { trxId: { $type: 'string' } } });
```

## Validation

- TrxID: trim, uppercase, allow `[A-Z0-9]` only. bKash TrxIDs are typically 10 characters; other providers differ — validate **loosely** (e.g. 6–20 alphanumerics) and rely on the match step, not the regex.
- Amount: customer must pay **at least** the due amount; if more, record the overpayment instead of silently accepting.
- Rate-limit TrxID submissions per user/IP to stop guessing.

## SMS matching (optional automation)

An Android device with the merchant SIM forwards provider SMS to a webhook (signed with an HMAC secret). Parse amount, sender, TrxID and time with provider-specific regexes, store raw text, then match pending payments on `{method, trxId}` and check amount. Treat parser failures as "needs staff review", never as success. Only accept SMS whose sender ID is the provider's official short code.

## UX copy (EN / BN)

| Key | English | বাংলা |
|---|---|---|
| pay.instructions | Send ৳{amount} to {number} using "Payment" and enter the Transaction ID below. | {number} নম্বরে "Payment" অপশন দিয়ে ৳{amount} পাঠান এবং নিচে ট্রানজেকশন আইডি দিন। |
| pay.trxid | Transaction ID (TrxID) | ট্রানজেকশন আইডি (TrxID) |
| pay.pending | We received your TrxID. Your order will be confirmed after verification. | আপনার TrxID পাওয়া গেছে। যাচাইয়ের পর অর্ডার নিশ্চিত করা হবে। |
| pay.duplicate | This Transaction ID has already been used. | এই ট্রানজেকশন আইডি আগে ব্যবহার করা হয়েছে। |

Have a native speaker review all customer-facing Bangla before release.

## Merchant API notes

- Keep provider credentials server-side only; the client only ever sees a redirect/checkout URL.
- Callbacks can arrive more than once or not at all: make the handler idempotent and run a status query job for payments stuck in `awaiting_payment` past the provider's timeout.
- Log provider request/response bodies with secrets redacted — disputes are settled with these logs.
- Refunds go through the provider's refund API and create a separate ledger entry; never edit the original payment.
