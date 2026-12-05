"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, ExternalLink, FileX, Link2, Loader2, Lock, RotateCw } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { PaperList } from "@/components/resources/PaperList";
import { useAuth } from "@/contexts/AuthContext";
import { lastSearch, loadResource, loadResources } from "@/lib/resourceClient";
import {
  YEARS,
  compareNewestFirst,
  paperLabel,
  searchHref,
  subjectKey,
  topicOf,
  typeFromValue,
  viewableOf,
  type Resource,
} from "@/lib/resources";
import { cn } from "@/lib/utils";

type Status = "loading" | "ready" | "missing" | "error";

function ResourceView() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("id");
  const { user, loading: authLoading, signIn } = useAuth();

  const [resource, setResource] = useState<Resource | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);
  const [siblings, setSiblings] = useState<Resource[]>([]);
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const [backHref, setBackHref] = useState<string | null>(null);

  useEffect(() => setBackHref(lastSearch()), []);

  useEffect(() => {
    if (!user) return;
    if (!id) {
      setStatus("missing");
      return;
    }
    let cancelled = false;
    setActive(0);
    setStatus("loading");
    loadResource(id)
      .then((r) => {
        if (cancelled) return;
        setResource(r);
        setStatus(r ? "ready" : "missing");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [user, id, attempt]);

  const type = typeFromValue(resource?.resource_type);
  const subjectName = resource ? topicOf(resource).name : null;
  const yearSlug = YEARS.find((y) => y.value === resource?.year)?.slug;
  const subjectHref = searchHref({ year: yearSlug, type: type?.slug === "sem" ? undefined : type?.slug, subject: subjectName ?? undefined });

  // The other papers for the same subject.
  useEffect(() => {
    if (!resource?.year || !resource.resource_type) return;
    let cancelled = false;
    const key = subjectKey(topicOf(resource).name);
    loadResources(resource.year, resource.resource_type)
      .then((all) => {
        if (!cancelled) setSiblings(all.filter((r) => subjectKey(topicOf(r).name) === key).sort(compareNewestFirst));
      })
      .catch(() => !cancelled && setSiblings([]));
    return () => {
      cancelled = true;
    };
  }, [resource]);

  useEffect(() => {
    if (resource) document.title = `${subjectName} · ${paperLabel(resource)} | Acehive`;
  }, [resource, subjectName]);

  const files = useMemo(() => resource?.file_urls ?? [], [resource]);
  const current = files[Math.min(active, Math.max(files.length - 1, 0))];
  const view = current ? viewableOf(current) : null;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: document.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* cancelled */
    }
  };

  /* ---------------- non-ready states ---------------- */
  if (authLoading || !user || status !== "ready" || !resource) {
    return (
      <Shell>
        {authLoading || (user && status === "loading") ? (
          <div className="space-y-4" aria-hidden="true">
            <div className="h-4 w-40 animate-pulse rounded bg-gray-200" />
            <div className="h-8 w-2/3 animate-pulse rounded bg-gray-200" />
            <div className="h-[50vh] animate-pulse rounded-2xl bg-gray-200" />
          </div>
        ) : (
          <Notice
            icon={!user ? <Lock className="h-6 w-6" /> : status === "error" ? <RotateCw className="h-6 w-6" /> : <FileX className="h-6 w-6" />}
            title={
              !user ? "Sign in to view this paper" : status === "error" ? "We couldn't load this paper" : "This paper isn't available"
            }
            text={
              !user
                ? "It's free and takes one click with your Google account."
                : status === "error"
                  ? "Check your connection and try again."
                  : "It may have been moved or removed. Try finding it from the papers page."
            }
          >
            {!user ? (
              <Button onClick={signIn} className="bg-gray-900 hover:bg-gray-800">
                Continue with Google
              </Button>
            ) : (
              <div className="flex justify-center gap-2">
                {status === "error" && (
                  <Button onClick={() => setAttempt((a) => a + 1)} className="bg-gray-900 hover:bg-gray-800">
                    Try again
                  </Button>
                )}
                <Button asChild variant="outline">
                  <Link href="/resource">Browse papers</Link>
                </Button>
              </div>
            )}
          </Notice>
        )}
      </Shell>
    );
  }

  /* ---------------- page ---------------- */
  return (
    <Shell>
      <button
        type="button"
        onClick={() => router.push(backHref && backHref.includes("subject=") ? backHref : subjectHref)}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" /> {subjectName}
      </button>

      <header className="mb-6">
        <p className="text-sm text-gray-500">
          {resource.year}
          {type ? ` · ${type.singular.charAt(0).toUpperCase()}${type.singular.slice(1)}` : ""}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          {subjectName} <span className="font-normal text-gray-500">· {paperLabel(resource)}</span>
        </h1>

        <div className="mt-5 flex flex-wrap gap-2">
          {view?.embed && (
            <Button asChild className="rounded-full bg-gray-900 px-5 hover:bg-gray-800">
              <a href={view.open} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
                Open paper
              </a>
            </Button>
          )}
          <Button variant="outline" onClick={share} className="rounded-full">
            {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            {copied ? "Link copied" : "Share"}
          </Button>
        </div>
      </header>

      {files.length > 1 && (
        <div role="tablist" className="mb-3 flex flex-wrap gap-1.5">
          {files.map((_, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm",
                i === active ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
              )}
            >
              File {i + 1}
            </button>
          ))}
        </div>
      )}

      {view?.embed ? (
        <section aria-label="Preview" className="mb-10 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <iframe key={view.embed} src={view.embed} title={`${subjectName} ${paperLabel(resource)}`} className="h-[75vh] min-h-[420px] w-full" />
          <p className="border-t border-gray-100 px-4 py-2.5 text-center text-sm text-gray-500">
            Preview blank?{" "}
            <a href={view.open} target="_blank" rel="noopener noreferrer" className="text-gray-900 underline underline-offset-2">
              Open the paper in a new tab
            </a>
          </p>
        </section>
      ) : view ? (
        <section className="mb-10 rounded-2xl border border-gray-200 bg-white px-6 py-10 text-center">
          <p className="mx-auto mb-5 max-w-md text-gray-600">
            This paper opens in a new tab. If it doesn&apos;t load, the site hosting it may be down — try again later.
          </p>
          <Button asChild className="rounded-full bg-gray-900 px-5 hover:bg-gray-800">
            <a href={view.open} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" /> Open paper
            </a>
          </Button>
        </section>
      ) : (
        <p className="mb-10 rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-500">
          No file is attached to this paper yet.
        </p>
      )}

      {siblings.length > 1 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold text-gray-900">All {subjectName} papers</h2>
          <PaperList papers={siblings} currentId={resource.id} />
        </section>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-20 pt-8 sm:px-6 sm:pt-12">{children}</main>
      <Footer />
    </div>
  );
}

function Notice({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-gray-100 text-gray-600">{icon}</div>
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="mx-auto mb-5 mt-1 max-w-md text-gray-500">{text}</p>
      {children}
    </div>
  );
}

export default function ResourceViewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gray-50">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        </div>
      }
    >
      <ResourceView />
    </Suspense>
  );
}
