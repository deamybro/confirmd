"use client";

import { Printer } from "lucide-react";

export function PrintReceiptButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print btn-primary inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold sm:h-10 sm:px-4 sm:text-sm"
    >
      <Printer className="h-4 w-4" aria-hidden="true" />
      <span className="sm:hidden">Print</span>
      <span className="hidden sm:inline">Print / Save PDF</span>
    </button>
  );
}
