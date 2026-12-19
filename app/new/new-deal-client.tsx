"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Loader2,
  MessageSquareText,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatNaira, parseNairaInputToKobo } from "@/lib/format";

type EditableItem = {
  id: string;
  name: string;
  qty: string;
  unitPriceNaira: string;
};

type SavedDealState = {
  id: string;
  shareUrl: string;
  totalKobo: number;
};

const SAMPLE_CHAT =
  "boss abeg how much for 2 powerbanks and delivery to Awka? rider say na 3k";

function makeEmptyItem(): EditableItem {
  return {
    id: crypto.randomUUID(),
    name: "",
    qty: "1",
    unitPriceNaira: "",
  };
}

export function NewDealClient({ catalogCount }: { catalogCount: number }) {
  const [chatText, setChatText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [ambiguities, setAmbiguities] = useState<string[]>([]);

  const [buyerName, setBuyerName] = useState("");
  const [items, setItems] = useState<EditableItem[]>([makeEmptyItem()]);
  const [deliveryFeeNaira, setDeliveryFeeNaira] = useState("0");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedDealState | null>(null);
  const [copied, setCopied] = useState(false);

  const computedTotalKobo = (() => {
    let total = 0;
    for (const item of items) {
      const qty = Number.parseInt(item.qty, 10);
      const unitKobo = parseNairaInputToKobo(item.unitPriceNaira);
      if (Number.isInteger(qty) && qty > 0 && unitKobo !== null && unitKobo > 0) {
        total += qty * unitKobo;
      }
    }
    const fee = parseNairaInputToKobo(deliveryFeeNaira) ?? 0;
    return total + fee;
  })();

  async function handleParseChat() {
    if (chatText.trim().length < 2) {
      setParseNotice("Paste a customer chat message first.");
      return;
    }

    setParsing(true);
    setParseNotice(null);
    setError(null);
    setAmbiguities([]);

    try {
      const res = await fetch("/api/parse-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_text: chatText }),
      });

      const data = (await res.json()) as {
        error?: string;
        provider?: string;
        draft?: {
          items: Array<{ name: string; qty: number; unit_price_kobo: number | null }>;
          delivery_fee_kobo: number | null;
          delivery_location: string | null;
          notes: string;
          ambiguities: string[];
        };
      };

      if (!res.ok || !data.draft) {
        setParseNotice(
          data.error ||
            "AI parsing is unavailable right now. Fill in the deal card manually.",
        );
        return;
      }

      if (data.draft.items.length > 0) {
        setItems(
          data.draft.items.map((item) => ({
            id: crypto.randomUUID(),
            name: item.name,
            qty: String(item.qty),
            unitPriceNaira:
              item.unit_price_kobo !== null
                ? String(item.unit_price_kobo / 100)
                : "",
          })),
        );
      }

      setDeliveryFeeNaira(
        data.draft.delivery_fee_kobo !== null
          ? String(data.draft.delivery_fee_kobo / 100)
          : "0",
      );

      if (data.draft.delivery_location) {
        setDeliveryLocation(data.draft.delivery_location);
      }
      if (data.draft.notes) {
        setNotes(data.draft.notes);
      }
      setAmbiguities(data.draft.ambiguities ?? []);
      setParseNotice(
        `Draft extracted${data.provider ? ` (${data.provider})` : ""}. Review every price before saving.`,
      );
    } catch {
      setParseNotice(
        "Could not reach the chat parser. Fill in the deal card manually.",
      );
    } finally {
      setParsing(false);
    }
  }

  function updateItem(id: string, patch: Partial<EditableItem>) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  function removeItem(id: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  }

  async function handleSaveDeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const validatedItems: Array<{
      name: string;
      qty: number;
      unit_price_kobo: number;
    }> = [];

    for (const item of items) {
      const name = item.name.trim();
      const qty = Number.parseInt(item.qty, 10);
      const unitKobo = parseNairaInputToKobo(item.unitPriceNaira);
      if (!name) {
        setError("Every item needs a name.");
        return;
      }
      if (!Number.isInteger(qty) || qty < 1) {
        setError(`Quantity for "${name}" must be at least 1.`);
        return;
      }
      if (unitKobo === null || unitKobo <= 0) {
        setError(`Enter a valid Naira unit price for "${name}".`);
        return;
      }
      validatedItems.push({ name, qty, unit_price_kobo: unitKobo });
    }

    const deliveryFeeKobo = parseNairaInputToKobo(deliveryFeeNaira);
    if (deliveryFeeKobo === null || deliveryFeeKobo < 0) {
      setError("Enter a valid delivery fee (0 or higher).");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyer_name: buyerName.trim(),
          items: validatedItems,
          delivery_fee_kobo: deliveryFeeKobo,
          delivery_location: deliveryLocation.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        deal?: { id: string; total_kobo: number };
        shareUrl?: string;
      };

      if (!res.ok || !data.deal || !data.shareUrl) {
        setError(data.error || "Could not create deal. Check your inputs.");
        return;
      }

      const effectiveShareUrl =
        typeof window !== "undefined" &&
        data.shareUrl.startsWith("http://localhost:3000")
          ? `${window.location.origin}${new URL(data.shareUrl).pathname}`
          : data.shareUrl;

      setSaved({
        id: data.deal.id,
        shareUrl: effectiveShareUrl,
        totalKobo: data.deal.total_kobo,
      });
    } catch {
      setError("Network error while saving deal. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy() {
    if (!saved) return;
    try {
      await navigator.clipboard.writeText(saved.shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (saved) {
    return (
      <section className="card-elevated mx-auto max-w-xl overflow-hidden rounded-3xl">
        <div className="hero-obsidian px-6 py-7 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/35">
              <Check className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                Deal link ready
              </h1>
              <p className="text-sm text-emerald-100/80 tabular-nums">
                Total locked at {formatNaira(saved.totalKobo)}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600">
              Send this link to your buyer (no login needed)
            </label>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={saved.shareUrl}
                className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-slate-50 px-3 font-mono text-xs text-slate-900"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-white transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98]"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            <Link
              href={`/deal/${saved.id}`}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 text-sm font-bold text-white hover:bg-slate-800"
            >
              Open deal desk
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => {
                setSaved(null);
                setChatText("");
                setBuyerName("");
                setItems([makeEmptyItem()]);
                setDeliveryFeeNaira("0");
                setDeliveryLocation("");
                setNotes("");
                setAmbiguities([]);
                setParseNotice(null);
              }}
              className="inline-flex h-11 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Create another
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
          Create a deal link
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Paste a messy WhatsApp or Instagram chat on the left to auto-fill the
          terms card on the right.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* LEFT: AI Chat Extraction Canvas */}
        <section className="card-elevated space-y-4 rounded-3xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-emerald-300">
                <MessageSquareText className="h-4 w-4" aria-hidden="true" />
              </div>
              <label
                htmlFor="chat-paste"
                className="text-sm font-bold text-slate-950"
              >
                Customer chat
              </label>
            </div>
            <Link
              href="/catalog"
              className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-teal-100"
            >
              {catalogCount} catalog {catalogCount === 1 ? "item" : "items"}
            </Link>
          </div>

          <textarea
            id="chat-paste"
            rows={6}
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder='e.g. "boss how much for 2 powerbanks and delivery to Awka, abeg send total"'
            className="w-full rounded-2xl border border-[var(--border-strong)] bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[var(--accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleParseChat}
              disabled={parsing}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 text-sm font-bold text-white transition-all hover:bg-slate-800 active:scale-[0.985] disabled:opacity-60"
            >
              {parsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Extracting…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  Extract with AI
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setChatText(SAMPLE_CHAT)}
              className="inline-flex h-11 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Try sample
            </button>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            Understands Nigerian English & Pidgin (“2k”, “abeg”, “waybill”).
            Never silently guesses missing prices.
          </p>

          {parseNotice ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
              {parseNotice}
            </p>
          ) : null}

          {ambiguities.length > 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Questions to confirm before saving
              </p>
              <ul className="mt-1.5 space-y-1 text-xs text-amber-900">
                {ambiguities.map((question, idx) => (
                  <li key={idx}>• {question}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        {/* RIGHT: Sticky Editable Deal Card */}
        <form
          onSubmit={handleSaveDeal}
          className="card-elevated overflow-hidden rounded-3xl lg:sticky lg:top-20 lg:col-span-7"
        >
          <div className="space-y-4 p-5 sm:p-6">
            <h2 className="text-sm font-bold text-slate-950">
              Review & confirm deal terms
            </h2>

            <div className="space-y-1.5">
              <label
                htmlFor="buyer-name"
                className="text-xs font-semibold text-slate-700"
              >
                Buyer name (optional)
              </label>
              <input
                id="buyer-name"
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="e.g. Chinedu Okafor"
                className="h-11 w-full rounded-xl border border-[var(--border-strong)] px-3.5 text-sm focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Items
                </span>
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, makeEmptyItem()])}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-teal-50 px-2.5 text-xs font-semibold text-[var(--accent)] hover:bg-teal-100"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add item
                </button>
              </div>

              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 gap-2 rounded-2xl border border-[var(--border)] bg-slate-50/70 p-2.5"
                >
                  <div className="col-span-12 sm:col-span-6">
                    <label className="sr-only" htmlFor={`item-name-${idx}`}>
                      Item name
                    </label>
                    <input
                      id={`item-name-${idx}`}
                      type="text"
                      required
                      value={item.name}
                      onChange={(e) => updateItem(item.id, { name: e.target.value })}
                      placeholder="Item name"
                      className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-white px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <label className="sr-only" htmlFor={`item-qty-${idx}`}>
                      Qty
                    </label>
                    <input
                      id={`item-qty-${idx}`}
                      type="number"
                      min={1}
                      inputMode="numeric"
                      required
                      value={item.qty}
                      onChange={(e) => updateItem(item.id, { qty: e.target.value })}
                      placeholder="Qty"
                      className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-white px-2.5 text-sm tabular-nums focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div className="col-span-7 sm:col-span-3">
                    <label className="sr-only" htmlFor={`item-price-${idx}`}>
                      Unit price in Naira
                    </label>
                    <input
                      id={`item-price-${idx}`}
                      type="text"
                      inputMode="decimal"
                      required
                      value={item.unitPriceNaira}
                      onChange={(e) =>
                        updateItem(item.id, { unitPriceNaira: e.target.value })
                      }
                      placeholder="₦ unit price"
                      className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-white px-2.5 text-sm tabular-nums focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2 flex items-center justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      disabled={items.length === 1}
                      aria-label="Remove item"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="delivery-fee"
                  className="text-xs font-semibold text-slate-700"
                >
                  Delivery fee (₦)
                </label>
                <input
                  id="delivery-fee"
                  type="text"
                  inputMode="decimal"
                  value={deliveryFeeNaira}
                  onChange={(e) => setDeliveryFeeNaira(e.target.value)}
                  placeholder="0"
                  className="h-11 w-full rounded-xl border border-[var(--border-strong)] px-3.5 text-sm tabular-nums focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="delivery-location"
                  className="text-xs font-semibold text-slate-700"
                >
                  Delivery location
                </label>
                <input
                  id="delivery-location"
                  type="text"
                  value={deliveryLocation}
                  onChange={(e) => setDeliveryLocation(e.target.value)}
                  placeholder="e.g. Awka, Anambra"
                  className="h-11 w-full rounded-xl border border-[var(--border-strong)] px-3.5 text-sm focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="notes" className="text-xs font-semibold text-slate-700">
                Notes (optional)
              </label>
              <textarea
                id="notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Color, warranty, rider instructions…"
                className="w-full rounded-xl border border-[var(--border-strong)] p-3 text-sm focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                {error}
              </div>
            ) : null}
          </div>

          {/* Dark emerald total + CTA bar */}
          <div className="hero-obsidian flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-white sm:px-6">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-100/75">
                Deal total
              </p>
              <p className="text-2xl font-extrabold tracking-tight tabular-nums">
                {formatNaira(computedTotalKobo)}
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#10E59B] px-5 text-sm font-bold text-[#0A1222] shadow-md transition-all hover:bg-[#34F5B0] active:scale-[0.985] disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : (
                <>
                  Save & create link
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
