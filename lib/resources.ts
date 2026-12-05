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
export const typesForYear = (year: YearInfo): TypeSlug[] => (year.slug === "1" ? ["ct", "sem"] : ["sem"]);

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

const SHORT_NAMES: Record<string, string> = {
  "Semiconductor Physics and Computational Methods": "Semiconductor Physics",
  "Advanced Calculus and Complex Analysis": "Advanced Calculus",
  "Object Oriented Design and Programming": "OODP",
  "Programming for Problem Solving": "PPS",
  "Electrical and Electronics Engineering": "BEEE",
  "Basic Electrical and Electronics Engineering": "BEEE",
  "Introduction to Computational Biology": "Computational Biology",
  "Calculus and Linear Algebra": "Calculus & Linear Algebra",
  "Data Structures and Algorithms": "DSA",
  "Design and Analysis of Algorithms": "DAA",
  "Database Management Systems": "DBMS",
  "Operating Systems": "OS",
  "Computer Organization and Architecture": "COA",
};

/** Short label for chips; the full name stays in tooltips and headings. */
export const shortName = (subject: string) => SHORT_NAMES[subject] ?? subject;

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

export const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export const haystackOf = (r: Resource) =>
  normalise(
    [r.title, r.subject, r.elective, SHORT_NAMES[r.subject ?? ""], SHORT_NAMES[r.elective ?? ""], r.description, ...r.tags]
      .filter(Boolean)
      .join(" "),
  );

/** Every typed word has to appear somewhere in the resource. */
export const matchesQuery = (haystack: string, query: string) =>
  normalise(query)
    .split(" ")
    .filter(Boolean)
    .every((w) => haystack.includes(w));

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export const compareTitles = (a: Resource, b: Resource) => collator.compare(a.title, b.title);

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

export const paperNumber = (title: string) => title.match(/\d+/)?.[0] ?? "";
