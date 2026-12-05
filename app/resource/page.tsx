"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Inbox, Loader2, Lock, RotateCw, Search, SearchX, ShieldCheck, X } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { ResourceCard, ResourceCardSkeleton } from "@/components/resources/ResourceCard";
import { useAuth } from "@/contexts/AuthContext";
import { loadResources, peekResources, rememberSearch } from "@/lib/resourceClient";
import {
  RESOURCE_TYPES,
  YEARS,
  compareTitles,
  haystackOf,
  matchesQuery,
  resolveType,
  shortName,
  topicOf,
  typesForYear,
  yearFromParam,
  type Resource,
  type Topic,
} from "@/lib/resources";
import { cn } from "@/lib/utils";

type Status = "idle" | "loading" | "ready" | "error";

interface Item {
  resource: Resource;
  topic: Topic;
  haystack: string;
}

const GROUP_PREVIEW = 6;

const chip =
  "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40";
const chipIdle = "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50";
const chipActive = "border-gray-900 bg-gray-900 text-white";

function ResourceSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { user, loading: authLoading, signIn } = useAuth();

  /* ---------------- state from the URL ---------------- */
  const year = yearFromParam(params.get("year"));
  const type = resolveType(year, params.get("type"));
  // `query` is the old name for the subject parameter.
  const subject = params.get("subject") ?? params.get("query");
  const sort = params.get("sort") === "za" ? "za" : "az";
  const urlQuery = params.get("q") ?? "";

  const update = useCallback(
    (changes: Record<string, string | null>, replace = false) => {
      const next = new URLSearchParams(params.toString());
      next.delete("query");
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === "") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      const href = `${pathname}${qs ? `?${qs}` : ""}`;
      if (replace) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    },
    [params, pathname, router],
  );

  // Rewrite old-style links (?type=CT%20Paper&year=1st%20Year&query=Chemistry)
  // and types that don't exist for the chosen year into clean URLs.
  useEffect(() => {
    const rawType = params.get("type");
    const rawYear = params.get("year");
    const stale = (rawType && rawType !== type.slug) || (rawYear && rawYear !== year.slug) || params.has("query");
    if (stale) {
      update(
        {
          year: year.slug === "1" ? null : year.slug,
          type: type.slug === typesForYear(year)[0] ? null : type.slug,
          subject,
        },
        true,
      );
    }
  }, [params, type.slug, year, subject, update]);

  useEffect(() => {
    const qs = params.toString();
    rememberSearch(`${pathname}${qs ? `?${qs}` : ""}`);
  }, [pathname, params]);

  /* ---------------- search box ---------------- */
  const [query, setQuery] = useState(urlQuery);
  const pushedQuery = useRef(urlQuery);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);

  // Follow the URL when it changes from outside (back button, "Clear filters").
  useEffect(() => {
    if (urlQuery !== pushedQuery.current) {
      pushedQuery.current = urlQuery;
      setQuery(urlQuery);
    }
  }, [urlQuery]);

  // Write what's typed into the URL, debounced, without adding history entries.
  useEffect(() => {
    const value = query.trim() ? query : "";
    if (value === pushedQuery.current) return;
    const t = window.setTimeout(() => {
      pushedQuery.current = value;
      update({ q: value || null }, true);
    }, 250);
    return () => window.clearTimeout(t);
  }, [query, update]);

  // "/" focuses the search box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "/" && !el.closest("input, textarea, select, [contenteditable=true]")) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------------- data ---------------- */
  const [resources, setResources] = useState<Resource[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const cached = peekResources(year.value, type.value);
    if (cached) {
      setResources(cached);
      setStatus("ready");
      return;
    }
    setResources([]);
    setStatus("loading");
    loadResources(year.value, type.value)
      .then((data) => {
        if (cancelled) return;
        setResources(data);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [user, year.value, type.value, attempt]);

  /* ---------------- derived ---------------- */
  const items: Item[] = useMemo(
    () => resources.map((resource) => ({ resource, topic: topicOf(resource), haystack: haystackOf(resource) })),
    [resources],
  );

  const matching = useMemo(
    () => (urlQuery.trim() ? items.filter((i) => matchesQuery(i.haystack, urlQuery)) : items),
    [items, urlQuery],
  );

  const topics = useMemo(() => {
    const counts = new Map<string, { topic: Topic; count: number }>();
    for (const i of items) if (!counts.has(i.topic.name)) counts.set(i.topic.name, { topic: i.topic, count: 0 });
    for (const i of matching) counts.get(i.topic.name)!.count++;
    const all = [...counts.values()].sort((a, b) => shortName(a.topic.name).localeCompare(shortName(b.topic.name)));
    return {
      subjects: all.filter((t) => t.topic.kind === "subject"),
      languages: all.filter((t) => t.topic.kind === "language"),
    };
  }, [items, matching]);

  const results = useMemo(() => {
    const list = subject ? matching.filter((i) => i.topic.name === subject) : [...matching];
    list.sort((a, b) => compareTitles(a.resource, b.resource));
    if (sort === "za") list.reverse();
    return list;
  }, [matching, subject, sort]);

  const grouped = !subject && !urlQuery.trim();
  const groups = useMemo(() => {
    if (!grouped) return [];
    const map = new Map<string, Item[]>();
    for (const i of results) map.set(i.topic.name, [...(map.get(i.topic.name) ?? []), i]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [grouped, results]);

  useEffect(() => {
    document.title = `${subject ? `${subject} · ` : ""}${year.value} ${type.label} | Acehive`;
  }, [subject, year.value, type.label]);

  /* ---------------- actions ---------------- */
  const pickSubject = (name: string | null) => {
    update({ subject: name === subject ? null : name });
    // On phones the chips sit above the fold, so bring the results up.
    if (name && window.innerWidth < 768) {
      window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  };

  const pickYear = (slug: string) => {
    const nextYear = YEARS.find((y) => y.slug === slug)!;
    const allowed = typesForYear(nextYear);
    const keepType = allowed.includes(type.slug) && type.slug !== allowed[0];
    update({ year: slug === "1" ? null : slug, type: keepType ? type.slug : null, subject: null });
  };

  const clearAll = () => {
    setQuery("");
    pushedQuery.current = "";
    update({ subject: null, q: null, sort: null });
  };

  const hasFilters = !!subject || !!urlQuery.trim();
  const availableTypes = typesForYear(year);
  const signedIn = !!user;

  /* ---------------- render ---------------- */
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      {/* Hero */}
      <header className="bg-gray-900 pt-10 text-center text-white sm:pt-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Find your papers in seconds</h1>
          <p className="mt-2 hidden text-gray-400 sm:block">Pick your year, tap a subject — or just search.</p>

          <form role="search" onSubmit={(e) => e.preventDefault()} className="relative mx-auto mt-6 max-w-2xl">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
                if (e.key === "Enter") resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              placeholder={`Search ${type.plural} — e.g. "Chemistry", "OODP", "2023"`}
              aria-label={`Search ${type.plural}`}
              autoComplete="off"
              enterKeyHint="search"
              className="h-14 w-full rounded-full border-2 border-transparent bg-white pl-12 pr-14 text-base text-gray-900 shadow-xl outline-none placeholder:text-gray-400 focus:border-blue-400 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <kbd className="absolute right-4 top-1/2 hidden -translate-y-1/2 rounded border border-gray-200 bg-gray-50 px-1.5 text-xs text-gray-500 sm:block">
                /
              </kbd>
            )}
          </form>

          <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Ad-free, always. Focus on your studies.
          </p>

          {/* Resource type tabs */}
          <nav aria-label="Resource type" className="mt-6 flex justify-center gap-1">
            {RESOURCE_TYPES.map((t) => {
              const available = availableTypes.includes(t.slug);
              const active = t.slug === type.slug;
              return (
                <button
                  key={t.slug}
                  type="button"
                  disabled={!available}
                  aria-pressed={active}
                  title={available ? undefined : t.slug === "notes" ? "Coming soon" : `Not available for ${year.value} yet`}
                  onClick={() => update({ type: t.slug === availableTypes[0] ? null : t.slug, subject: null })}
                  className={cn(
                    "flex-1 whitespace-nowrap rounded-t-xl px-1.5 py-3 text-[13px] font-medium transition sm:flex-none sm:px-6 sm:text-base",
                    active ? "bg-gray-50 text-gray-900" : "text-gray-300 hover:text-white",
                    !available && "cursor-not-allowed text-gray-500 hover:text-gray-500",
                  )}
                >
                  {t.label}
                  {!available && (
                    <span className="ml-1.5 hidden text-[10px] uppercase tracking-wide text-gray-500 sm:inline">Soon</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        {/* Filters */}
        <section
          aria-label="Filters"
          className="mb-7 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white px-4 sm:px-5"
        >
          <FilterRow label="Year">
            <div className="grid grid-cols-4 gap-2 sm:flex">
              {YEARS.map((y) => (
                <button
                  key={y.slug}
                  type="button"
                  aria-pressed={y.slug === year.slug}
                  onClick={() => pickYear(y.slug)}
                  className={cn(chip, "justify-center px-2 sm:px-3.5", y.slug === year.slug ? chipActive : chipIdle)}
                >
                  {y.value}
                </button>
              ))}
            </div>
          </FilterRow>

          {signedIn && !(status === "ready" && items.length === 0) && status !== "error" && (
            <FilterRow label="Subject">
              <div className="-mb-1 flex gap-2 overflow-x-auto pb-1 [mask-image:linear-gradient(90deg,#000_88%,transparent)] [scrollbar-width:none] md:flex-wrap md:overflow-visible md:[mask-image:none] [&::-webkit-scrollbar]:hidden">
                {status !== "ready" ? (
                  Array.from({ length: 6 }, (_, i) => (
                    <span key={i} className="h-8 w-24 shrink-0 animate-pulse rounded-full bg-gray-100" />
                  ))
                ) : (
                  <>
                    <button
                      type="button"
                      aria-pressed={!subject}
                      onClick={() => pickSubject(null)}
                      className={cn(chip, !subject ? chipActive : chipIdle)}
                    >
                      All <Count active={!subject}>{matching.length}</Count>
                    </button>
                    {topics.subjects.map(({ topic, count }) => (
                      <button
                        key={topic.name}
                        type="button"
                        title={topic.name}
                        aria-pressed={subject === topic.name}
                        disabled={count === 0 && subject !== topic.name}
                        onClick={() => pickSubject(topic.name)}
                        className={cn(chip, subject === topic.name ? chipActive : chipIdle)}
                      >
                        {shortName(topic.name)} <Count active={subject === topic.name}>{count}</Count>
                      </button>
                    ))}
                    {topics.languages.length > 0 && (
                      <span className="shrink-0 self-center border-l border-gray-200 pl-3 text-xs uppercase tracking-wide text-gray-400">
                        Languages
                      </span>
                    )}
                    {topics.languages.map(({ topic, count }) => (
                      <button
                        key={topic.name}
                        type="button"
                        aria-pressed={subject === topic.name}
                        disabled={count === 0 && subject !== topic.name}
                        onClick={() => pickSubject(topic.name)}
                        className={cn(chip, subject === topic.name ? chipActive : cn(chipIdle, "text-violet-700"))}
                      >
                        {topic.name} <Count active={subject === topic.name}>{count}</Count>
                      </button>
                    ))}
                  </>
                )}
              </div>
            </FilterRow>
          )}
        </section>

        {/* Results */}
        <section ref={resultsRef} aria-live="polite" aria-busy={status === "loading"} className="scroll-mt-20">
          {authLoading ? (
            <SkeletonGrid />
          ) : !signedIn ? (
            <EmptyState
              icon={<Lock className="h-7 w-7" />}
              title="Sign in to see the papers"
              text="It's free and takes one click with your Google account."
              action={
                <Button onClick={signIn} className="bg-gray-900 hover:bg-gray-800">
                  Continue with Google
                </Button>
              }
            />
          ) : status === "error" ? (
            <EmptyState
              icon={<RotateCw className="h-7 w-7" />}
              title="We couldn't load the papers"
              text="Check your connection and try again."
              action={
                <Button onClick={() => setAttempt((a) => a + 1)} className="bg-gray-900 hover:bg-gray-800">
                  Try again
                </Button>
              }
            />
          ) : status !== "ready" ? (
            <SkeletonGrid />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-7 w-7" />}
              title={`No ${type.plural} for ${year.value} yet`}
              text="We're adding more all the time. Try another year or type in the meantime."
            />
          ) : (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-gray-700">
                  <strong className="text-gray-900">{results.length}</strong>{" "}
                  {results.length === 1 ? type.singular : type.plural}
                  {subject && (
                    <>
                      {" "}
                      in <strong className="text-gray-900">{subject}</strong>
                    </>
                  )}
                  {urlQuery.trim() && (
                    <>
                      {" "}
                      matching <strong className="text-gray-900">“{urlQuery.trim()}”</strong>
                    </>
                  )}
                </p>
                <div className="flex items-center gap-4">
                  {hasFilters && (
                    <button type="button" onClick={clearAll} className="text-sm text-blue-700 hover:underline">
                      Clear filters
                    </button>
                  )}
                  <label className="sr-only" htmlFor="sort">
                    Sort
                  </label>
                  <select
                    id="sort"
                    value={sort}
                    onChange={(e) => update({ sort: e.target.value === "za" ? "za" : null }, true)}
                    className="h-9 rounded-full border border-gray-200 bg-white px-3 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900"
                  >
                    <option value="az">Title A → Z</option>
                    <option value="za">Title Z → A</option>
                  </select>
                </div>
              </div>

              {results.length === 0 ? (
                <EmptyState
                  icon={<SearchX className="h-7 w-7" />}
                  title="No matches"
                  text={
                    subject
                      ? `Nothing in ${subject} matches “${urlQuery.trim()}”.`
                      : `Nothing matches “${urlQuery.trim()}”. Try a shorter word or a subject name.`
                  }
                  action={
                    <Button onClick={clearAll} className="bg-gray-900 hover:bg-gray-800">
                      Clear search
                    </Button>
                  }
                />
              ) : grouped ? (
                <div className="space-y-10">
                  {groups.map(([name, list]) => (
                    <div key={name}>
                      <div className="mb-3 flex items-baseline justify-between gap-4">
                        <h2 className="text-lg font-semibold text-gray-900">
                          {name} <span className="text-sm font-normal text-gray-500">{list.length}</span>
                        </h2>
                        {list.length > GROUP_PREVIEW && (
                          <button
                            type="button"
                            onClick={() => pickSubject(name)}
                            className="inline-flex shrink-0 items-center gap-1 text-sm text-blue-700 hover:underline"
                          >
                            See all {list.length} <ArrowRight className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <Grid>
                        {list.slice(0, GROUP_PREVIEW).map((i) => (
                          <ResourceCard key={i.resource.id} resource={i.resource} showTopic={false} />
                        ))}
                      </Grid>
                    </div>
                  ))}
                </div>
              ) : (
                <Grid>
                  {results.map((i) => (
                    <ResourceCard key={i.resource.id} resource={i.resource} showTopic={!subject} />
                  ))}
                </Grid>
              )}
            </>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3.5 md:flex-row md:items-start md:gap-4">
      <span className="text-xs font-medium uppercase tracking-wider text-gray-500 md:w-16 md:shrink-0 md:pt-2">
        {label}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Count({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "min-w-[1.4rem] rounded-full px-1.5 text-center text-xs",
        active ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500",
      )}
    >
      {children}
    </span>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">{children}</div>;
}

function SkeletonGrid() {
  return (
    <Grid>
      {Array.from({ length: 8 }, (_, i) => (
        <ResourceCardSkeleton key={i} />
      ))}
    </Grid>
  );
}

function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-gray-100 text-gray-600">{icon}</div>
      <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
      <p className="mx-auto mb-5 mt-1.5 max-w-md text-gray-500">{text}</p>
      {action}
    </div>
  );
}

export default function ResourcePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gray-50">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        </div>
      }
    >
      <ResourceSearch />
    </Suspense>
  );
}
