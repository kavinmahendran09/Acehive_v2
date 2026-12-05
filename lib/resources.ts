// Shared by the API routes and the resource pages: resource types, years,
// subject naming, data clean-up and search helpers.

export interface Resource {
  id: string;
  title: string;
  description?: string | null;
  bullet_points?: string[];
  file_urls: string[];
  tags: string[];
  year?: string | null;
  degree?: string | null;
  specialisation?: string | null;
  subject?: string | null;
  elective?: string | null;
  resource_type?: string | null;
}

/* ------------------------------------------------------------------ */
/* Types & years                                                       */
/* ------------------------------------------------------------------ */

export type TypeSlug = "ct" | "sem" | "notes";

export interface ResourceTypeInfo {
  slug: TypeSlug;
  value: string; // `resource_type` in Firestore
  label: string; // "CT Papers"
  singular: string; // "CT paper"
  plural: string; // "CT papers" (for running text)
}

export const RESOURCE_TYPES: ResourceTypeInfo[] = [
  { slug: "ct", value: "CT Paper", label: "CT Papers", singular: "CT paper", plural: "CT papers" },
  { slug: "sem", value: "Sem Paper", label: "Sem Papers", singular: "Sem paper", plural: "Sem papers" },
  {
    slug: "notes",
    value: "Study Material",
    label: "Study Materials",
    singular: "study material",
    plural: "study materials",
  },
];

export interface YearInfo {
  slug: string; // "1"
  value: string; // "1st Year"
}

export const YEARS: YearInfo[] = [
  { slug: "1", value: "1st Year" },
  { slug: "2", value: "2nd Year" },
  { slug: "3", value: "3rd Year" },
  { slug: "4", value: "4th Year" },
];

/** Which resource types exist for a year. Everything else shows as "Soon". */
// Sem papers first: that's where almost all the papers are.
export const typesForYear = (year: YearInfo): TypeSlug[] => (year.slug === "1" ? ["sem", "ct"] : ["sem"]);

export const yearFromParam = (raw: string | null | undefined): YearInfo =>
  YEARS.find((y) => y.slug === raw || y.value.toLowerCase() === (raw ?? "").toLowerCase()) ?? YEARS[0];

/** Accepts slugs ("ct") and the older full values ("CT Paper", "Study Materials"). */
export const typeFromParam = (raw: string | null | undefined): ResourceTypeInfo | undefined => {
  if (!raw) return undefined;
  const v = raw.toLowerCase().replace(/s$/, "");
  return RESOURCE_TYPES.find(
    (t) => t.slug === v || t.value.toLowerCase() === v || t.label.toLowerCase().replace(/s$/, "") === v,
  );
};

export const typeFromValue = (value: string | null | undefined) =>
  RESOURCE_TYPES.find((t) => t.value === value);

/** Picks a type that exists for this year, falling back to the first one that does. */
export const resolveType = (year: YearInfo, raw: string | null | undefined): ResourceTypeInfo => {
  const allowed = typesForYear(year);
  const wanted = typeFromParam(raw);
  if (wanted && allowed.includes(wanted.slug)) return wanted;
  return RESOURCE_TYPES.find((t) => t.slug === allowed[0])!;
};

export const searchHref = (p: { year?: string; type?: string; subject?: string } = {}) => {
  const sp = new URLSearchParams();
  if (p.year && p.year !== "1") sp.set("year", p.year);
  if (p.type) sp.set("type", p.type);
  if (p.subject) sp.set("subject", p.subject);
  const qs = sp.toString();
  return `/resource${qs ? `?${qs}` : ""}`;
};

/* ------------------------------------------------------------------ */
/* Cleaning raw Firestore documents                                    */
/* ------------------------------------------------------------------ */

/**
 * `tags` and `file_urls` are stored inconsistently: real arrays, JSON
 * strings, double-encoded JSON strings, arrays holding one JSON string, or
 * comma-separated text. Turn all of them into a plain string array.
 */
export const toList = (value: unknown): string[] => {
  const strip = (s: string) => s.trim().replace(/^["']|["']$/g, "").trim();

  const fromString = (s: string): string[] => {
    let v: unknown = s.trim();
    for (let i = 0; i < 2 && typeof v === "string"; i++) {
      const str = v as string;
      if ((str.startsWith("[") && str.endsWith("]")) || (str.startsWith('"') && str.endsWith('"'))) {
        try {
          v = JSON.parse(str);
          continue;
        } catch {
          break;
        }
      }
      break;
    }
    if (Array.isArray(v)) return v.flatMap((x) => toList(x));
    if (typeof v !== "string") return [];
    // URLs may contain commas, so only split plain text.
    if (!/^https?:\/\//i.test(v) && v.includes(",")) return v.split(",").map(strip).filter(Boolean);
    const one = strip(v);
    return one ? [one] : [];
  };

  if (Array.isArray(value)) return value.flatMap((x) => (typeof x === "string" ? fromString(x) : toList(x)));
  if (typeof value === "string") return fromString(value);
  return [];
};

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? null : String(v));

export const normaliseResource = (id: string, data: Record<string, unknown>): Resource => ({
  id,
  title: str(data.title)?.trim() || "Untitled resource",
  description: str(data.description),
  bullet_points: toList(data.bullet_points),
  file_urls: toList(data.file_urls),
  tags: toList(data.tags),
  year: str(data.year),
  degree: str(data.degree),
  specialisation: str(data.specialisation),
  subject: str(data.subject),
  elective: str(data.elective),
  resource_type: str(data.resource_type),
});

/* ------------------------------------------------------------------ */
/* Subjects                                                            */
/* ------------------------------------------------------------------ */

export const LANGUAGES = ["French", "Spanish", "German", "Japanese", "Korean", "Chinese"];

const PLACEHOLDERS = new Set(["", "none", "null", "na", "n/a", "-", "nil", "not applicable", "undefined"]);
const clean = (v: string | null | undefined) => {
  const s = (v ?? "").trim();
  return PLACEHOLDERS.has(s.toLowerCase()) ? "" : s;
};
const isLanguage = (v: string) => LANGUAGES.some((l) => l.toLowerCase() === v.toLowerCase());

export interface Topic {
  name: string;
  kind: "subject" | "language";
}

/** The one subject (or language elective) a resource is filed under. */
export const topicOf = (r: Resource): Topic => {
  const subject = clean(r.subject);
  const elective = clean(r.elective);
  if (subject) return { name: subject, kind: isLanguage(subject) ? "language" : "subject" };
  if (elective) return { name: elective, kind: isLanguage(elective) ? "language" : "subject" };
  return { name: "Other", kind: "subject" };
};

/* ------------------------------------------------------------------ */
/* Subjects                                                            */
/* ------------------------------------------------------------------ */

/** Same subject written differently ("…Raspberry PI" / "…Raspberry Pi") gets one key. */
export const subjectKey = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export interface Subject {
  key: string;
  name: string;
  semester: number | null;
  papers: Resource[]; // newest first
}

const semesterOf = (r: Resource): number | null => {
  for (const t of r.tags) {
    const m = t.match(/^semester\s*(\d+)/i);
    if (m) return Number(m[1]);
  }
  return null;
};

/** Group papers by subject, merging spelling variants, newest papers first. */
export const groupSubjects = (resources: Resource[]): Subject[] => {
  const map = new Map<string, { names: Map<string, number>; semester: number | null; papers: Resource[] }>();
  for (const r of resources) {
    const name = topicOf(r).name;
    const key = subjectKey(name);
    const entry = map.get(key) ?? { names: new Map<string, number>(), semester: null as number | null, papers: [] as Resource[] };
    entry.names.set(name, (entry.names.get(name) ?? 0) + 1);
    entry.semester ??= semesterOf(r);
    entry.papers.push(r);
    map.set(key, entry);
  }
  return [...map.entries()]
    .map(([key, e]) => ({
      key,
      // The most common spelling wins.
      name: [...e.names.entries()].sort((a, b) => b[1] - a[1])[0][0],
      semester: e.semester,
      papers: e.papers.sort(compareNewestFirst),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

/* ------------------------------------------------------------------ */
/* Subject search                                                      */
/* ------------------------------------------------------------------ */

const STOP_WORDS = new Set(["and", "of", "in", "the", "for", "to", "using", "with", "its", "on", "a", "an"]);

/** Common short names students type that the initials alone don't produce. */
const ALIASES: Record<string, string[]> = {
  "database management systems": ["dbms"],
  "electrical and electronics engineering": ["beee", "eee"],
  "basic electrical and electronics engineering": ["beee"],
  "operating systems": ["os"],
  "data structures and algorithms": ["dsa", "ds"],
  "machine learning": ["ml"],
  "machine learing": ["ml"],
  "artificial intelligence": ["ai"],
  "internet of things": ["iot"],
  "industrial internet of things": ["iiot"],
  "computer networks": ["cn"],
  "semiconductor physics and computational methods": ["spcm", "physics"],
  "fundamental of economics foe": ["foe", "economics"],
};

const initialsOf = (key: string) =>
  key
    .split(" ")
    .filter((w) => w && !STOP_WORDS.has(w))
    .map((w) => w[0])
    .join("");

/**
 * How well a subject matches what was typed; -1 means no match.
 * Handles initials ("coa"), known short names ("dbms"), word starts
 * ("comp org") and plain substrings.
 */
export const subjectScore = (subject: Subject, query: string): number => {
  const q = subjectKey(query);
  if (!q) return 0;
  const key = subject.key;
  const compact = q.replace(/ /g, "");
  const initials = initialsOf(key);
  const aliases = ALIASES[key] ?? [];

  if (key === q) return 100;
  if (aliases.includes(compact) || (compact.length >= 2 && initials === compact)) return 95;
  if (key.startsWith(q)) return 85;
  const words = key.split(" ");
  const parts = q.split(" ");
  if (parts.every((p) => words.some((w) => w.startsWith(p)))) return 70 - Math.min(words.length, 20);
  if (compact.length >= 2 && (initials.startsWith(compact) || aliases.some((a) => a.startsWith(compact)))) return 60;
  if (key.includes(q)) return 40;
  return -1;
};

export const searchSubjects = (subjects: Subject[], query: string) =>
  subjects
    .map((s) => ({ s, score: subjectScore(s, query) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || b.s.papers.length - a.s.papers.length || a.s.name.localeCompare(b.s.name))
    .map((x) => x.s);

/* ------------------------------------------------------------------ */
/* Exam sessions ("Nov-2023", "PYQ May 2024")                          */
/* ------------------------------------------------------------------ */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const examDateOf = (title: string): { year: number; month: number } | null => {
  const m = title.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s\-_/,]*(\d{4})\b/i);
  if (!m) return null;
  return { month: MONTHS.indexOf(m[1].toLowerCase()), year: Number(m[2]) };
};

/** "Nov-2023" → "Nov 2023"; titles that are more than a date stay as they are. */
export const paperLabel = (r: Resource) => {
  const d = examDateOf(r.title);
  if (!d) return r.title;
  const rest = r.title
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s\-_/,]*\d{4}\b/i, "")
    .replace(/\b(pyq|sem paper|paper)\b/gi, "")
    .replace(r.subject ? new RegExp(r.subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : /^$/, "")
    .replace(/[\s\-_]+/g, " ")
    .trim();
  const date = `${MONTH_NAMES[d.month]} ${d.year}`;
  return rest ? `${date} · ${rest}` : date;
};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export const compareNewestFirst = (a: Resource, b: Resource) => {
  const da = examDateOf(a.title);
  const db = examDateOf(b.title);
  if (da && db) return db.year - da.year || db.month - da.month;
  if (da) return -1;
  if (db) return 1;
  return collator.compare(a.title, b.title);
};

/* ------------------------------------------------------------------ */
/* Files                                                               */
/* ------------------------------------------------------------------ */

export interface Viewable {
  /** URL to put in an iframe, or null when the host refuses embedding. */
  embed: string | null;
  /** URL to open in a new tab / download. */
  open: string;
}

export const viewableOf = (url: string): Viewable => {
  // Google Drive "file/d/<id>/view" links embed fine through /preview.
  const drive = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/);
  if (drive) return { embed: `https://drive.google.com/file/d/${drive[1]}/preview`, open: url };
  // The old gview links can't be framed.
  if (url.includes("docs.google.com/gview")) return { embed: null, open: url };
  return { embed: url, open: url };
};
