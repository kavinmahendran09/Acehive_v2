"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronDown, ChevronRight, Inbox, Loader2, Lock, RotateCw, Search, X } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { PaperList, PaperListSkeleton } from "@/components/resources/PaperList";
import { useAuth } from "@/contexts/AuthContext";
import { loadResources, peekResources, rememberSearch } from "@/lib/resourceClient";
import {
  RESOURCE_TYPES,
  YEARS,
  groupSubjects,
  resolveType,
  searchSubjects,
  subjectKey,
  typesForYear,
  yearFromParam,
  type Resource,
  type Subject,
} from "@/lib/resources";
import { cn } from "@/lib/utils";

type Status = "idle" | "loading" | "ready" | "error";

/** Up to this many subjects are listed straight away; more go behind search + "Browse A–Z". */
const SHOW_ALL_LIMIT = 30;
const MATCH_LIMIT = 8;

function ResourceSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { user, loading: authLoading, signIn } = useAuth();

  /* ---------------- state from the URL ---------------- */
  const year = yearFromParam(params.get("year"));
  const type = resolveType(year, params.get("type"));
  // `query` is the old name for the subject parameter.
  const subjectParam = params.get("subject") ?? params.get("query");

  const go = useCallback(
    (changes: Record<string, string | null>, replace = false) => {
      const next = new URLSearchParams(params.toString());
      for (const k of ["query", "q", "sort"]) next.delete(k);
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

  // Rewrite old-style links (?type=CT%20Paper&year=1st%20Year&query=…) into clean ones.
  useEffect(() => {
    const rawType = params.get("type");
    const rawYear = params.get("year");
    const stale =
      (rawType && rawType !== type.slug) ||
      (rawYear && rawYear !== year.slug) ||
      params.has("query") ||
      params.has("q") ||
      params.has("sort");
    if (stale) {
      go(
        {
          year: year.slug === "1" ? null : year.slug,
          type: type.slug === typesForYear(year)[0] ? null : type.slug,
          subject: subjectParam,
        },
        true,
      );
    }
  }, [params, type.slug, year, subjectParam, go]);

  useEffect(() => {
    const qs = params.toString();
    rememberSearch(`${pathname}${qs ? `?${qs}` : ""}`);
  }, [pathname, params]);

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

  const subjects = useMemo(() => groupSubjects(resources), [resources]);
  const selected = subjectParam ? subjects.find((s) => s.key === subjectKey(subjectParam)) : undefined;

  useEffect(() => {
    document.title = `${selected ? `${selected.name} · ` : ""}${year.value} ${type.label} | Acehive`;
  }, [selected, year.value, type.label]);

  const availableTypes = RESOURCE_TYPES.filter((t) => typesForYear(year).includes(t.slug));

  /* ---------------- render ---------------- */
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">Past papers</h1>
        <p className="mt-2 text-gray-600">Choose your year, find your subject, open the paper.</p>

        {/* Year + type */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Segmented
            label="Year"
            value={year.slug}
            options={YEARS.map((y) => ({ value: y.slug, label: y.value }))}
            onChange={(slug) => {
              const allowed = typesForYear(YEARS.find((y) => y.slug === slug)!);
              const keepType = allowed.includes(type.slug) && type.slug !== allowed[0];
              go({ year: slug === "1" ? null : slug, type: keepType ? type.slug : null, subject: null });
            }}
          />
          {availableTypes.length > 1 ? (
            <Segmented
              label="Paper type"
              value={type.slug}
              options={availableTypes.map((t) => ({ value: t.slug, label: t.label }))}
              onChange={(slug) => go({ type: slug === availableTypes[0].slug ? null : slug, subject: null })}
            />
          ) : (
            <span className="text-sm text-gray-500">{type.label}</span>
          )}
        </div>

        <div className="mt-8">
          {authLoading ? (
            <PaperListSkeleton />
          ) : !user ? (
            <Notice
              icon={<Lock className="h-6 w-6" />}
              title="Sign in to see the papers"
              text="It's free and takes one click with your Google account."
              action={
                <Button onClick={signIn} className="bg-gray-900 hover:bg-gray-800">
                  Continue with Google
                </Button>
              }
            />
          ) : status === "error" ? (
            <Notice
              icon={<RotateCw className="h-6 w-6" />}
              title="We couldn't load the papers"
              text="Check your connection and try again."
              action={
                <Button onClick={() => setAttempt((a) => a + 1)} className="bg-gray-900 hover:bg-gray-800">
                  Try again
                </Button>
              }
            />
          ) : status !== "ready" ? (
            <>
              <div className="mb-6 h-14 animate-pulse rounded-2xl bg-white ring-1 ring-gray-200" />
              <PaperListSkeleton rows={5} />
            </>
          ) : subjects.length === 0 ? (
            <Notice
              icon={<Inbox className="h-6 w-6" />}
              title={`No ${type.plural} for ${year.value} yet`}
              text="We're adding more all the time. Try another year in the meantime."
            />
          ) : subjectParam ? (
            <SubjectView
              subject={selected}
              yearLabel={year.value}
              typeLabel={type.plural}
              onBack={() => go({ subject: null })}
            />
          ) : (
            <SubjectFinder
              key={`${year.slug}-${type.slug}`}
              subjects={subjects}
              yearLabel={year.value}
              onPick={(s) => go({ subject: s.name })}
            />
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 2: find a subject                                              */
/* ------------------------------------------------------------------ */

function SubjectFinder({
  subjects,
  yearLabel,
  onPick,
}: {
  subjects: Subject[];
  yearLabel: string;
  onPick: (s: Subject) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => (query.trim() ? searchSubjects(subjects, query) : []), [subjects, query]);
  const visible = showAllMatches ? matches : matches.slice(0, MATCH_LIMIT);
  const few = subjects.length <= SHOW_ALL_LIMIT;

  useEffect(() => {
    setActive(0);
    setShowAllMatches(false);
  }, [query]);

  // Focus the box straight away on bigger screens (not on phones: it would pop the keyboard).
  useEffect(() => {
    if (window.matchMedia("(min-width: 768px)").matches) inputRef.current?.focus();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, visible.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && visible[active]) {
      e.preventDefault();
      onPick(visible[active]);
    } else if (e.key === "Escape") {
      setQuery("");
    }
  };

  return (
    <div>
      <label htmlFor="subject-search" className="mb-2 block text-sm font-medium text-gray-700">
        Find your subject
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
        <input
          ref={inputRef}
          id="subject-search"
          type="search"
          role="combobox"
          aria-expanded={matches.length > 0}
          aria-controls="subject-results"
          aria-activedescendant={visible[active] ? `subject-${visible[active].key}` : undefined}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={`Search ${subjects.length} subjects — try "DBMS" or "Machine Learning"`}
          autoComplete="off"
          enterKeyHint="search"
          className="h-14 w-full rounded-2xl border border-gray-200 bg-white pl-12 pr-12 text-base text-gray-900 shadow-sm outline-none placeholder:text-gray-400 focus:border-gray-400 focus:ring-4 focus:ring-gray-900/5 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-gray-500 hover:bg-gray-100"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-4" id="subject-results">
        {query.trim() ? (
          matches.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-8 text-center text-gray-500">
              No {yearLabel} subject matches “{query.trim()}”. Try fewer letters or another word.
            </p>
          ) : (
            <>
              <SubjectRows subjects={visible} onPick={onPick} activeKey={visible[active]?.key} listbox />
              {matches.length > MATCH_LIMIT && !showAllMatches && (
                <button
                  type="button"
                  onClick={() => setShowAllMatches(true)}
                  className="mt-3 text-sm text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline"
                >
                  Show all {matches.length} matches
                </button>
              )}
            </>
          )
        ) : few ? (
          <SemesterGroups subjects={subjects} onPick={onPick} />
        ) : (
          <div>
            <button
              type="button"
              onClick={() => setBrowsing((b) => !b)}
              aria-expanded={browsing}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 hover:text-gray-900"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform", browsing && "rotate-180")} />
              {browsing ? "Hide subject list" : `Or browse all ${subjects.length} subjects A–Z`}
            </button>
            {browsing && <AlphabeticalList subjects={subjects} onPick={onPick} />}
          </div>
        )}
      </div>
    </div>
  );
}

function SubjectRows({
  subjects,
  onPick,
  activeKey,
  listbox = false,
}: {
  subjects: Subject[];
  onPick: (s: Subject) => void;
  activeKey?: string;
  listbox?: boolean;
}) {
  return (
    <ul
      role={listbox ? "listbox" : undefined}
      className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white"
    >
      {subjects.map((s) => (
        <li key={s.key} role={listbox ? "option" : undefined} id={`subject-${s.key}`} aria-selected={listbox ? s.key === activeKey : undefined}>
          <button
            type="button"
            onClick={() => onPick(s)}
            className={cn(
              "flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none sm:px-5",
              s.key === activeKey && "bg-gray-50",
            )}
          >
            <span className="min-w-0 flex-1 text-gray-900">{s.name}</span>
            <span className="shrink-0 text-sm text-gray-500">
              {s.papers.length} {s.papers.length === 1 ? "paper" : "papers"}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Small years (1st year): list everything, split by semester when we know it. */
function SemesterGroups({ subjects, onPick }: { subjects: Subject[]; onPick: (s: Subject) => void }) {
  const bySem = new Map<string, Subject[]>();
  for (const s of subjects) {
    const label = s.semester ? `Semester ${s.semester}` : "Subjects";
    bySem.set(label, [...(bySem.get(label) ?? []), s]);
  }
  const groups = [...bySem.entries()].sort(([a], [b]) => a.localeCompare(b));
  if (groups.length === 1) return <SubjectRows subjects={groups[0][1]} onPick={onPick} />;
  return (
    <div className="space-y-6">
      {groups.map(([label, list]) => (
        <section key={label}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</h2>
          <SubjectRows subjects={list} onPick={onPick} />
        </section>
      ))}
    </div>
  );
}

/** Big years: a compact A–Z list with a letter bar, only when asked for. */
function AlphabeticalList({ subjects, onPick }: { subjects: Subject[]; onPick: (s: Subject) => void }) {
  const byLetter = new Map<string, Subject[]>();
  for (const s of subjects) {
    const letter = /^[a-z]/i.test(s.name) ? s.name[0].toUpperCase() : "#";
    byLetter.set(letter, [...(byLetter.get(letter) ?? []), s]);
  }
  const letters = [...byLetter.keys()].sort();

  return (
    <div className="mt-4 rounded-2xl border border-gray-200 bg-white">
      <nav aria-label="Jump to letter" className="flex flex-wrap gap-1 border-b border-gray-100 p-3">
        {letters.map((l) => (
          <a
            key={l}
            href={`#letter-${l}`}
            className="grid h-8 min-w-8 place-items-center rounded-md px-1 text-sm text-gray-700 hover:bg-gray-100"
          >
            {l}
          </a>
        ))}
      </nav>
      <div className="max-h-[60vh] overflow-y-auto px-2 pb-3">
        {letters.map((l) => (
          <section key={l} id={`letter-${l}`} className="scroll-mt-2 pt-3">
            <h3 className="sticky top-0 bg-white px-3 py-1 text-xs font-semibold text-gray-400">{l}</h3>
            <ul>
              {byLetter.get(l)!.map((s) => (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => onPick(s)}
                    className="flex w-full items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-left text-gray-800 hover:bg-gray-50"
                  >
                    <span>{s.name}</span>
                    <span className="shrink-0 text-xs text-gray-400">{s.papers.length}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 3: the subject's papers                                        */
/* ------------------------------------------------------------------ */

function SubjectView({
  subject,
  yearLabel,
  typeLabel,
  onBack,
}: {
  subject: Subject | undefined;
  yearLabel: string;
  typeLabel: string;
  onBack: () => void;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" /> All {yearLabel} subjects
      </button>

      {!subject ? (
        <Notice
          icon={<Inbox className="h-6 w-6" />}
          title="Subject not found"
          text={`We couldn't find this subject in ${yearLabel} ${typeLabel}.`}
          action={
            <Button onClick={onBack} className="bg-gray-900 hover:bg-gray-800">
              See all subjects
            </Button>
          }
        />
      ) : (
        <>
          <h2 className="text-2xl font-semibold tracking-tight text-gray-900">{subject.name}</h2>
          <p className="mb-5 mt-1 text-sm text-gray-500">
            {subject.papers.length} {subject.papers.length === 1 ? "paper" : "papers"} · {yearLabel}
            {subject.semester ? ` · Semester ${subject.semester}` : ""} · newest first
          </p>
          <PaperList papers={subject.papers} />
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function Segmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-gray-200/70 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => o.value !== value && onChange(o.value)}
          className={cn(
            "flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition sm:flex-none sm:px-4",
            o.value === value ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Notice({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-gray-100 text-gray-600">{icon}</div>
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="mx-auto mb-5 mt-1 max-w-md text-gray-500">{text}</p>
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
