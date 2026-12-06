---
name: bangladesh-market
description: Localize a web or mobile app for Bangladesh — BDT (৳) amounts with lakh/crore grouping, VAT and Mushak invoice fields, bKash / Nagad / Rocket payment flows with TrxID verification, +880 phone validation, Division → District → Upazila addresses, and Bangla (বাংলা) i18n with Bengali digits. Use when the user says "Bangladesh", "BDT", "taka", "bKash", "Nagad", "Rocket", "Mushak", "VAT invoice BD", "+880", "Bangla translation", "lakh/crore", or is building for a Bangladeshi business or customer base.
---

# Bangladesh Market

Make an app feel native to Bangladeshi users and correct for Bangladeshi businesses. Most of this is data formatting and payment UX; get the money and the phone numbers right first.

## Helper packages (optional)

The open-source **[bangladesh-kit](https://github.com/arcyntech/bangladesh-kit)** monorepo ships small, dependency-free helpers you can use instead of hand-rolling:

| Package | Use for |
|---|---|
| `bd-taka` | Format BDT with lakh/crore grouping, Bengali digits, amount-in-words for invoices |
| `bd-phone` | Normalize and validate `+880` mobile numbers, detect operator |
| `bd-geo` | Division → District → Upazila data for address pickers |
| `bangladesh-mcp` | An MCP server exposing the above as tools to Claude |

Check each package README for the current API before writing calls against it. If the project prefers zero dependencies, the patterns below are enough.

## 1. Money (BDT)

- Store amounts as **integers in poisha** (1 ৳ = 100 poisha) or as `Decimal128` — never floats.
- Grouping is **lakh/crore**: `12,34,56,789.00`, not `123,456,789.00`.
  ```js
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'BDT' }).format(1234567) // "BDT 12,34,567.00"
  new Intl.NumberFormat('bn-BD', { style: 'currency', currency: 'BDT' }).format(1234567) // "১২,৩৪,৫৬৭.০০৳"
  ```
  Many teams prefer a custom `৳ 12,34,567` prefix format for consistency across browsers — pick one and centralize it in a single `formatMoney()` helper.
- Large numbers in dashboards: `১.২ কোটি` / `12.3 lakh` reads better than `12.3M`.
- Invoices commonly print the amount in words ("Taka Twelve Lakh Thirty-Four Thousand ... Only").

## 2. VAT and Mushak

- Standard VAT is **15%** under the VAT and Supplementary Duty Act 2012; reduced rates exist for some goods/services. Make the rate **configurable per item/category**, never hard-coded.
- VAT-registered sellers issue a tax invoice on the NBR **Mushak** forms (the tax invoice is **Mushak-6.3**). Capture and print:
  - Seller name, address and **BIN** (Business Identification Number)
  - Buyer name, address and BIN (for B2B)
  - Invoice number, date and time of issue
  - Per line: description, quantity, unit price, value, VAT rate, VAT amount, and supplementary duty if any
- Store the tax snapshot on the invoice (rate and amounts at time of sale) so later rate changes never rewrite history.
- Individuals have a 12-digit **e-TIN**; collect TIN/BIN as strings (leading zeros matter).
- Tax rules change with each budget (usually July). Tell the user to confirm current rates with their accountant; do not present tax advice as final.

## 3. Mobile financial services (bKash, Nagad, Rocket)

Two integration levels — ask which the business has:

**A. Merchant API (preferred)** — bKash Tokenized Checkout, Nagad Merchant API. Server creates payment → user approves in the wallet → server **executes/verifies via API** → mark paid only on a successful verification response. Handle idempotency (store `paymentID`, ignore duplicate callbacks) and query status on timeout.

**B. Manual "Send Money / Payment" + TrxID** (very common for small businesses):
1. Show the merchant/personal number, the exact amount, and a reference to put in the wallet's reference field.
2. Customer pays in their wallet app and pastes the **Transaction ID (TrxID)** and their sender number.
3. Store as `status: "pending_verification"` — **never auto-mark paid**.
4. Staff verify against the merchant statement/SMS, or a server parses inbound SMS from the merchant SIM and matches `{trxId, amount, sender}`.
5. Enforce **unique TrxID** (DB unique index, case-normalized) to stop reuse; reject amount mismatches.

See [references/payments.md](references/payments.md) for state machine, schema and UX copy.

## 4. Phone numbers

- Mobile format: `01[3-9]XXXXXXXX` locally (11 digits), `+8801[3-9]XXXXXXXX` in E.164.
  ```js
  const norm = s => s.replace(/[\s-]/g, '').replace(/^(\+?88)?(?=01)/, '');
  const isBdMobile = s => /^01[3-9]\d{8}$/.test(norm(s));
  const toE164 = s => '+88' + norm(s);
  ```
- Accept input with or without `+88` / `88`; **store E.164**, display `01XXX-XXXXXX`.
- Accept Bengali digits (`০১৭...`) by mapping `০-৯` → `0-9` before validating.
- SMS OTP is the expected login method for consumer apps; email is secondary.

## 5. Addresses

Hierarchy: **Division (8) → District (64) → Upazila / Thana → Union / Ward → area + house/road**. Use cascading selects backed by `bd-geo` or a static JSON, plus a free-text line for house/road/landmark. Postcodes are 4 digits but rarely trusted for routing — couriers route by district/thana. Store both English and Bangla names.

## 6. Bangla (বাংলা) i18n

- Locale `bn-BD`; keep `en` as fallback. Use ICU messages (i18next, FormatJS, Flutter `intl`).
- Bengali digits via `Intl.NumberFormat('bn-BD')` or a digit map — apply to money, dates, counts, phone display.
- Fonts: ship a Bengali-capable font (Noto Sans Bengali, Hind Siliguri) and test conjuncts (`ক্ষ`, `ন্ত্র`); line height ~1.6 for Bangla text.
- Dates: Gregorian in `bn-BD` is standard for apps; Bangla calendar (বঙ্গাব্দ) only if asked.
- Do not machine-translate UI copy and ship it — mark strings for native review.

## Checklist
- [ ] Single `formatMoney()` with lakh grouping; amounts stored as integers
- [ ] VAT rate configurable; Mushak-6.3 fields on invoices; tax snapshot stored
- [ ] Payment flow never marks paid without API verification or staff/SMS match; TrxID unique
- [ ] Phones normalized to E.164, Bengali digits accepted
- [ ] Division → District → Upazila picker
- [ ] `bn-BD` translations reviewed by a native speaker; Bengali font loaded
