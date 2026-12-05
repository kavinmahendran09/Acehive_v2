"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileX,
  Link2,
  Loader2,
  Lock,
  RotateCw,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { useAuth } from "@/contexts/AuthContext";
import { lastSearch, loadResource, loadResources } from "@/lib/resourceClient";
import {
  YEARS,
  compareTitles,
  searchHref,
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
  const [related, setRelated] = useState<Resource[]>([]);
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
  const topic = resource ? topicOf(resource) : null;
  const yearSlug = YEARS.find((y) => y.value === resource?.year)?.slug;
  const subjectHref = searchHref({ year: yearSlug, type: type?.slug, subject: topic?.name });

  // More from the same subject.
  useEffect(() => {
    if (!resource?.year || !resource.resource_type) return;
    let cancelled = false;
    loadResources(resource.year, resource.resource_type)
      .then((all) => {
        if (cancelled) return;
        const mine = topicOf(resource).name;
        setRelated(
          all
            .filter((r) => r.id !== resource.id && topicOf(r).name === mine)
            .sort(compareTitles)
            .slice(0, 8),
        );
      })
      .catch(() => !cancelled && setRelated([]));
    return () => {
      cancelled = true;
    };
  }, [resource]);

  useEffect(() => {
    if (resource) document.title = `${resource.title} | Acehive`;
  }, [resource]);

  const files = useMemo(() => resource?.file_urls ?? [], [resource]);
  const current = files[Math.min(active, Math.max(files.length - 1, 0))];
  const view = current ? viewableOf(current) : null;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: resource?.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* cancelled */
    }
  };

  const goBack = () => router.push(backHref ?? subjectHref);

  /* ---------------- non-ready states ---------------- */
  if (authLoading || !user || status !== "ready" || !resource) {
    return (
      <Shell>
        {authLoading || (user && status === "loading") ? (
          <div className="space-y-4" aria-hidden="true">
            <div className="h-4 w-40 animate-pulse rounded bg-gray-200" />
            <div className="h-9 w-2/3 animate-pulse rounded bg-gray-200" />
            <div className="h-[60vh] animate-pulse rounded-2xl bg-gray-200" />
          </div>
        ) : (
          <Notice
            icon={!user ? <Lock className="h-7 w-7" /> : status === "error" ? <RotateCw className="h-7 w-7" /> : <FileX className="h-7 w-7" />}
            title={
              !user
                ? "Sign in to view this paper"
                : status === "error"
                  ? "We couldn't load this resource"
                  : "This resource isn't available"
            }
            text={
              !user
                ? "It's free and takes one click with your Google account."
                : status === "error"
                  ? "Check your connection and try again."
                  : "It may have been moved or removed. Try finding it from the resources page."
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
                  <Link href="/resource">Browse resources</Link>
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
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-gray-900 hover:bg-gray-50"
        >
          <ArrowLeft className="h-4 w-4" /> Back to results
        </button>
        <ol className="flex flex-wrap items-center text-gray-500">
          <li>
            <Link href="/resource" className="hover:text-gray-900 hover:underline">
              Resources
            </Link>
          </li>
          {type && (
            <li className="before:mx-2 before:content-['›']">
              <Link href={searchHref({ year: yearSlug, type: type.slug })} className="hover:text-gray-900 hover:underline">
                {resource.year} {type.label}
              </Link>
            </li>
          )}
          {topic && (
            <li className="before:mx-2 before:content-['›']">
              <Link href={subjectHref} className="hover:text-gray-900 hover:underline">
                {topic.name}
              </Link>
            </li>
          )}
        </ol>
      </nav>

      <header className="mb-6 flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-0 flex-[1_1_420px]">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {type && <span className="rounded-full bg-gray-900 px-2.5 py-0.5 text-xs text-white">{type.singular}</span>}
            {resource.year && (
              <span className="rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-xs text-gray-700">
                {resource.year}
              </span>
            )}
            {topic && (
              <span className="rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-xs text-gray-700">
                {topic.name}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">{resource.title}</h1>
          {resource.description && <p className="mt-2 max-w-3xl text-gray-600">{resource.description}</p>}
          {resource.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {resource.tags.map((t) => (
                <span key={t} className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex w-full gap-2 sm:w-auto">
          {view && (
            <Button asChild className="flex-1 rounded-full bg-gray-900 hover:bg-gray-800 sm:flex-none">
              <a href={view.open} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
                {files.length > 1 ? `Open file ${active + 1}` : "Open / Download"}
              </a>
            </Button>
          )}
          <Button variant="outline" onClick={share} className="flex-1 rounded-full sm:flex-none">
            {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            {copied ? "Link copied" : "Share"}
          </Button>
        </div>
      </header>

      {(resource.bullet_points?.length ?? 0) > 0 && (
        <section className="mb-6 rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="mb-2 font-semibold text-gray-900">What&apos;s inside</h2>
          <ul className="list-disc space-y-1 pl-5 text-gray-700">
            {resource.bullet_points!.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Preview" className="mb-10 rounded-2xl border border-gray-200 bg-white p-2 sm:p-4">
        {files.length > 1 && (
          <div role="tablist" className="mb-3 flex flex-wrap gap-1.5 p-1">
            {files.map((_, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={i === active}
                onClick={() => setActive(i)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  i === active ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 text-gray-700 hover:bg-gray-50",
                )}
              >
                File {i + 1}
              </button>
            ))}
          </div>
        )}

        {!view ? (
          <p className="p-8 text-center text-gray-500">No file is attached to this resource yet.</p>
        ) : view.embed ? (
          <>
            <iframe
              key={view.embed}
              src={view.embed}
              title={resource.title}
              className="h-[70vh] min-h-[420px] w-full rounded-xl bg-gray-100 sm:h-[80vh]"
            />
            <p className="mt-3 text-center text-sm text-gray-500 sm:hidden">
              Preview not loading?{" "}
              <a href={view.open} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
                Open the file
              </a>
            </p>
          </>
        ) : (
          <div className="rounded-xl bg-gray-50 p-10 text-center">
            <p className="mb-4 text-gray-600">This file can&apos;t be previewed here, but you can open it directly.</p>
            <Button asChild className="bg-gray-900 hover:bg-gray-800">
              <a href={view.open} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" /> Open in a new tab
              </a>
            </Button>
          </div>
        )}

        {files.length > 1 && (
          <div className="mt-3 flex items-center justify-center gap-4 text-sm text-gray-500">
            <Button variant="outline" size="sm" disabled={active === 0} onClick={() => setActive((a) => a - 1)}>
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>
            {active + 1} / {files.length}
            <Button
              variant="outline"
              size="sm"
              disabled={active === files.length - 1}
              onClick={() => setActive((a) => a + 1)}
            >
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </section>

      {related.length > 0 && topic && (
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-gray-900">More {topic.name}</h2>
            <Link href={subjectHref} className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">
              See all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {related.map((r) => (
              <ResourceCard key={r.id} resource={r} showTopic={false} />
            ))}
          </div>
        </section>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">{children}</main>
      <Footer />
    </div>
  );
}

function Notice({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-gray-100 text-gray-600">{icon}</div>
      <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
      <p className="mx-auto mb-5 mt-1.5 max-w-md text-gray-500">{text}</p>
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
