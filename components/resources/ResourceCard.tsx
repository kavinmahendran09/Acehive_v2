"use client";

import Link from "next/link";
import { FileText, Files } from "lucide-react";
import { paperNumber, shortName, topicOf, type Resource } from "@/lib/resources";
import { cn } from "@/lib/utils";

interface Props {
  resource: Resource;
  showTopic?: boolean;
}

export function ResourceCard({ resource, showTopic = true }: Props) {
  const topic = topicOf(resource);
  const number = paperNumber(resource.title);
  const files = resource.file_urls.length;

  return (
    <Link
      href={`/resource-view?id=${encodeURIComponent(resource.id)}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white transition hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="flex h-28 items-center justify-center gap-2 border-b border-gray-100 bg-gray-50 sm:h-32">
        <FileText className="h-9 w-9 text-red-500" aria-hidden="true" />
        {number && <span className="text-2xl font-semibold text-gray-700">{number}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        {showTopic && (
          <span
            className={cn(
              "truncate text-xs font-medium uppercase tracking-wide",
              topic.kind === "language" ? "text-violet-600" : "text-blue-700",
            )}
            title={topic.name}
          >
            {shortName(topic.name)}
          </span>
        )}
        <h3 className="line-clamp-2 font-semibold leading-snug text-gray-900">{resource.title}</h3>
        {resource.description && (
          <p className="line-clamp-2 hidden text-sm text-gray-500 sm:block">{resource.description}</p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2">
          {resource.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="max-w-[9rem] truncate rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700" title={tag}>
              {tag}
            </span>
          ))}
          {resource.tags.length > 3 && (
            <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-500">+{resource.tags.length - 3}</span>
          )}
          {files > 1 && (
            <span className="ml-auto inline-flex items-center gap-1 text-xs text-gray-500" title={`${files} files`}>
              <Files className="h-3.5 w-3.5" aria-hidden="true" />
              {files}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function ResourceCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white" aria-hidden="true">
      <div className="h-28 animate-pulse bg-gray-100 sm:h-32" />
      <div className="space-y-2 p-4">
        <div className="h-3 w-2/5 animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-gray-100" />
        <div className="h-3 w-3/5 animate-pulse rounded bg-gray-100" />
      </div>
    </div>
  );
}
