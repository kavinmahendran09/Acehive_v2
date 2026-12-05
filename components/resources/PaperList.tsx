"use client";

import Link from "next/link";
import { ChevronRight, ExternalLink, FileText } from "lucide-react";
import { paperLabel, viewableOf, type Resource } from "@/lib/resources";
import { cn } from "@/lib/utils";

/** A short, clean list of papers: one row per exam session. */
export function PaperList({ papers, currentId }: { papers: Resource[]; currentId?: string }) {
  // Some subjects have two different papers from the same session: number the repeats.
  const totals = new Map<string, number>();
  for (const p of papers) totals.set(paperLabel(p), (totals.get(paperLabel(p)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const labelOf = (p: Resource) => {
    const base = paperLabel(p);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return (totals.get(base) ?? 0) > 1 ? `${base} · Paper ${n}` : base;
  };

  return (
    <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
      {papers.map((p) => {
        const file = p.file_urls[0];
        const isCurrent = p.id === currentId;
        const label = labelOf(p);
        return (
          <li key={p.id} className={cn("flex items-center", isCurrent && "bg-gray-50")}>
            <Link
              href={`/resource-view?id=${encodeURIComponent(p.id)}`}
              aria-current={isCurrent ? "page" : undefined}
              className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none sm:px-5"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-500">
                <FileText className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{label}</span>
              {isCurrent ? (
                <span className="text-xs text-gray-500">Viewing</span>
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              )}
            </Link>
            {file && (
              <a
                href={viewableOf(file).open}
                target="_blank"
                rel="noopener noreferrer"
                title="Open the file in a new tab"
                aria-label={`Open ${label} in a new tab`}
                className="mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 sm:mr-3"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function PaperListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-3.5">
          <div className="h-9 w-9 animate-pulse rounded-lg bg-gray-100" />
          <div className="h-4 w-32 animate-pulse rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}
