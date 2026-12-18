"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Plus, Tag, Trash2 } from "lucide-react";
import { formatNaira, parseNairaInputToKobo } from "@/lib/format";

type CatalogItem = {
  id: string;
  name: string;
  price_kobo: number;
};

export function CatalogClient({
  initialItems,
}: {
  initialItems: CatalogItem[];
}) {
  const [items, setItems] = useState<CatalogItem[]>(initialItems);
  const [name, setName] = useState("");
  const [priceNaira, setPriceNaira] = useState("");
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const priceKobo = parseNairaInputToKobo(priceNaira);
    if (!name.trim()) {
      setError("Enter an item name.");
      return;
    }
    if (priceKobo === null || priceKobo <= 0) {
      setError("Enter a valid Naira price greater than 0.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), price_kobo: priceKobo }),
      });
      const data = (await res.json()) as { error?: string; item?: CatalogItem };
      if (!res.ok || !data.item) {
        setError(data.error || "Could not add item.");
        return;
      }
      setItems((prev) =>
        [...prev, data.item!].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setName("");
      setPriceNaira("");
    } catch {
      setError("Network error while saving item.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setDeletingId(id);
    try {
      const res = await fetch(`/api/catalog/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setError("Could not delete item.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setError("Network error while deleting item.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-950">
          Catalog
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Saved prices help the AI chat parser fill in exact unit prices without guessing.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Item name (e.g. 20,000mAh Powerbank)"
            className="h-11 rounded-xl border border-[var(--border-strong)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none sm:col-span-6"
          />
          <input
            type="text"
            inputMode="decimal"
            value={priceNaira}
            onChange={(e) => setPriceNaira(e.target.value)}
            placeholder="Price (₦)"
            className="h-11 rounded-xl border border-[var(--border-strong)] px-3 text-sm tabular-nums focus:border-[var(--accent)] focus:outline-none sm:col-span-3"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:col-span-3"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            Add
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        ) : null}
      </form>

      <section className="rounded-2xl border border-[var(--border)] bg-white">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <Tag className="h-7 w-7 text-slate-300" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-800">
              No catalog items yet
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Add your common products so pasted chats price them automatically.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {item.name}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    {formatNaira(item.price_kobo)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  disabled={deletingId === item.id}
                  aria-label={`Delete ${item.name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                >
                  {deletingId === item.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
