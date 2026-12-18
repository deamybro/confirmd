# Experimental Alert Fixtures

These JSON fixtures are **synthetic test inputs**, NOT real bank SMS or email alerts.
Real redacted bank alert samples were not available when Step 2 was implemented, so all bank parsers in `lib/parsers/` are marked `experimental: true`.

When you collect 2–3 real redacted alerts per bank:
1. Replace the synthetic entries in `<bank>.json` (keeping names and account numbers redacted).
2. Tighten each bank's regexes in `lib/parsers/<bank>.ts` against the real text.
3. Flip `BANK_MATURITY` from `"experimental"` to `"sample-backed"` and `experimental` to `false` only for banks verified against real samples.
