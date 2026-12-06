---
description: Localize this app for Bangladesh — BDT/lakh formatting, +880 phones, Division/District addresses, bKash/Nagad/Rocket payments, VAT/Mushak and Bangla i18n
argument-hint: "[all | money | phone | address | payments | vat | bangla]"
---

Localize this project for the Bangladesh market using the `bangladesh-market` skill.

Requested areas: $ARGUMENTS

If no area is given, treat it as `all`. Areas:
- `money` — central `formatMoney()` with lakh/crore grouping and optional Bengali digits; integer storage.
- `phone` — normalize and validate `+880` mobile numbers, accept Bengali digits, store E.164.
- `address` — Division → District → Upazila cascading picker plus a free-text line.
- `payments` — bKash / Nagad / Rocket: merchant API flow if credentials exist, otherwise the manual TrxID flow with `pending_verification` and a unique TrxID index.
- `vat` — configurable VAT rates, BIN/TIN fields, Mushak-6.3 invoice fields and tax snapshot on invoices.
- `bangla` — `bn-BD` locale, extracted strings, Bengali font, language switcher.

Steps:
1. Survey the codebase for existing currency, phone, address, payment, invoice and i18n code; list what exists and what each requested area needs.
2. Prefer the `bd-taka`, `bd-phone` and `bd-geo` packages from github.com/arcyntech/bangladesh-kit when the project accepts new dependencies (check their README for the current API); otherwise implement the small helpers from the skill.
3. Implement area by area, reusing the project's existing patterns, and add tests for formatting, phone validation and TrxID uniqueness.
4. Mark every new Bangla string for native-speaker review; do not present machine translation as final.
5. Report what changed per area, how to test it, and any tax or payment details the business must confirm with its accountant or payment provider.
