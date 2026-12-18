# Confirmd

**The proof layer for people who sell on WhatsApp and Instagram in Nigeria.**

Built fresh for **Zura Hack: Beta Edition (Fintech track)**. A seller pastes a messy customer chat, gets an unguessable shareable deal link, and checks the buyer's payment screenshot against the seller's own bank alert. Every step is saved in a timestamped, SHA-256 hash-chained timeline. **Nothing moves money.**

> **Disclaimer:** *Risk signals, not a guarantee. Confirm funds in your bank app before releasing goods.*

---

## The Problem

WhatsApp and Instagram sellers in Nigeria lose money every day to edited "Transfer Successful" screenshots, recycled alerts, and ambiguous chat orders. Buyers also worry about disputed terms after sending money. Confirmd forces a clean verification step between a pasted customer chat and releasing goods—without pretending to be an escrow or payment processor.

---

## Architecture

```mermaid
flowchart LR
  Seller["Seller (magic-link auth)"] -->|Paste chat| ParseChat["/api/parse-chat (AI JSON + Zod)"]
  ParseChat --> DealAPI["/api/deals"]
  DealAPI --> DB[("Supabase Postgres + RLS")]
  DealAPI --> Ledger["Hash-Chained Event Ledger"]
  Ledger --> DB

  Buyer["Buyer (no login)"] -->|Opens /d/token| PubAPI["/api/public/deals/token"]
  Buyer -->|Confirm terms + Upload screenshot| Upload["/screenshot (5MB, magic bytes, EXIF scan)"]
  Upload --> Storage[("Private Supabase Storage")]
  Upload --> Vision["AI Vision Extraction (Zod)"]
  Vision --> DB

  Seller -->|Paste bank alert text| Verify["/api/deals/id/verify"]
  Verify --> Parsers["lib/parsers (pure code, no AI)"]
  Parsers --> Engine["lib/verification (deterministic engine)"]
  Engine --> Ledger
  Engine -->|VERIFIED| Receipt["/r/token (printable receipt)"]
```

---

## Verification Pipeline

1. **Alert Parser (`lib/parsers/` — pure code, zero AI):**
   - Separate modules for GTBank, Access, Zenith, OPay, Moniepoint, plus a generic fallback, routed via `detectBank()`.
   - Tolerant regexes handle `NGN 5,000.00`, `N5,000`, `₦5,000.00`, suffix formats, case differences, and varied Nigerian date/time formats (WAT `+01:00` default).
   - Converts money strictly via string arithmetic to integer **kobo** (`bigint` in Postgres).
   - Skips balance/fee/VAT lines. **Only credit alerts count**; debit alerts are returned as `direction: "debit"` so the matching engine flags them `SUSPICIOUS`.
2. **Screenshot Extraction (`lib/ai/screenshot-extractor.ts` — AI vision):**
   - Validates actual JPEG/PNG/WebP magic bytes (5 MB max) and computes SHA-256 hash.
   - Extracts `{ bank_app, amount, currency, sender_name, recipient_name, reference_or_session_id, timestamp, status_text, visual_anomalies }` validated with Zod. Instructed to return `null` when not clearly visible and never guess.
   - Retries once on failure, then gracefully falls back to manual entry fields.
3. **Deterministic Matching Engine (`lib/verification/` — pure code):**
   - Exact integer-kobo equality against **deal total** and **screenshot amount**.
   - Order-insensitive, title-stripping, initial-aware fuzzy **sender name** comparison.
   - Configurable **time window** check (default `24h`).
   - Normalized **reference / session ID** match when both exist.
   - **Cross-deal duplicate detection** across the seller's alerts already linked to other deals.
4. **Verdict Rules:**
   - **VERIFIED:** Matching credit alert exists, amount equals deal total, zero hard mismatches, not a duplicate.
   - **NOT_FOUND_YET:** No matching alert pasted yet (alerts can be delayed).
   - **SUSPICIOUS:** Any hard mismatch (amount, reference, clearly different sender name, currency, time window), duplicate reuse, or a debit alert.
   - **Extra signals** (vision anomalies, EXIF editing-tool metadata strings, pending status text, experimental parser notice) are shown separately as weak informational hints—**never as the sole basis of a `SUSPICIOUS` verdict**.

---

## Honest Limitations

- **Screenshots are never proof of settled funds.** Always confirm settled balances inside your own bank app before dispatching goods.
- **All bank alert parsers are currently `experimental`.** No real redacted SMS/email alert samples were available when building this repo. Fixtures in `tests/fixtures/alerts/` are explicitly labeled `synthetic-experimental`. Replace them with 2–3 real redacted alerts per bank and tighten regexes before trusting them in production.
- **Coverage:** Named parser modules cover GTBank, Access, Zenith, OPay, and Moniepoint, plus a generic fallback; other banks rely on the generic fallback.
- **Rate limiting:** Public routes use an in-memory sliding-window limiter suitable for single-instance demos. Multi-instance production deployments should back it with Redis/KV.

---

## Privacy & Security

- Public deal/receipt tokens are 128-bit random URL-safe strings (`crypto.randomBytes(16).toString("base64url")`).
- Buyers never query database tables directly; all public access goes through token-validated, rate-limited server routes that strip raw bank alerts and internal payloads.
- Sellers only see their own rows via Supabase RLS. `deal_events` is append-only (no `UPDATE`/`DELETE` policies, plus a Postgres mutation-blocking trigger).
- Screenshots live in a **private** Supabase Storage bucket (5 MB max, magic-byte MIME validation) and are viewed only through short-lived signed URLs.
- **We never log raw bank alert texts or screenshot bytes to third parties** beyond the AI extraction call itself (or store them in application logs).

---

## Tech & AI Credits

- **Framework:** Next.js 16 (App Router, TypeScript), React 19, Tailwind CSS v4, mobile-first PWA
- **Data & Auth:** Supabase (Postgres, Auth magic link, Storage)
- **Validation & Testing:** Zod, Vitest
- **Icons:** Lucide React
- **AI Extraction:** Anthropic Claude API (`@anthropic-ai/sdk`, primary as configured via `ANTHROPIC_API_KEY`). Optional zero-dependency Google Gemini REST fallback is also supported via `GEMINI_API_KEY` if you prefer Gemini.

---

## Setup (Supabase + Gemini or Claude)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY` (from Google AI Studio — free tier available) **or** `ANTHROPIC_API_KEY` (Claude primary). If both are set, optional `AI_PROVIDER=gemini` or `AI_PROVIDER=anthropic` picks explicitly.
   - `NEXT_PUBLIC_APP_URL` (e.g. `http://localhost:3000`)
3. **Apply Supabase migrations** in your project SQL Editor (in order):
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_append_deal_event_rpc.sql`
4. **Configure Supabase Auth redirect URL:**
   Add `http://localhost:3000/auth/callback` (and your Vercel deployment `/auth/callback`) under *Authentication → URL Configuration*.
5. **Run unit tests & checks:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
6. **Seed demo data (after env + migrations):**
   ```bash
   npm run seed
   ```
   Creates demo seller `demo.seller@confirmd.local`, catalog items, and 4 deals (fresh, verified, suspicious with mismatched amount/reference + edited specimen screenshot, and completed with receipt).
7. **Deploy on Vercel:**
   Import the repo on Vercel, add the same env vars, update `NEXT_PUBLIC_APP_URL`, and deploy.

---

## 2-Minute Demo Script

1. **0:00–0:20:** Show the problem with a fake "payment successful" specimen screenshot.
2. **0:20–0:50:** Paste a messy Nigerian chat (`"boss how much for 2 powerbanks and delivery to Awka"`) and turn it into a shareable deal link.
3. **0:50–1:20:** Open `/d/[token]`, confirm terms, upload the edited specimen screenshot, paste a mismatched alert on `/deal/[id]`, and show **Suspicious** with exact reasons.
4. **1:20–1:45:** Repeat with a matching credit alert and screenshot to show **Verified** and auto-generated receipt.
5. **1:45–2:00:** Show the **Timeline verified** hash-chain badge, printable `/r/[token]` receipt, unpaid WhatsApp reminder button, and "What's next".

---

## What's Next (Out of Scope)

- Real payment / escrow rails
- Android notification listener for automatic alert capture
- Cross-seller fraud intelligence database
- Dispute resolution workflow
- Public seller marketplace
- Rider tracking
