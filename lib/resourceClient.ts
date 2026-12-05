"use client";

import type { Resource } from "@/lib/resources";

// Client-side cache: switching tabs, opening a paper and coming back is instant.
const TTL_MS = 10 * 60 * 1000;
const memory = new Map<string, { at: number; data: Resource[] }>();
const keyOf = (year: string, type: string) => `acehive:resources:${year}|${type}`;

const read = (key: string): Resource[] | null => {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as { at: number; data: Resource[] };
    if (Date.now() - entry.at >= TTL_MS) return null;
    memory.set(key, entry);
    return entry.data;
  } catch {
    return null;
  }
};

const write = (key: string, data: Resource[]) => {
  const entry = { at: Date.now(), data };
  memory.set(key, entry);
  try {
    sessionStorage.setItem(key, JSON.stringify(entry));
  } catch {
    /* storage full or blocked: the memory cache is enough */
  }
};

export const peekResources = (year: string, type: string) =>
  typeof window === "undefined" ? null : read(keyOf(year, type));

export async function loadResources(year: string, type: string): Promise<Resource[]> {
  const key = keyOf(year, type);
  const cached = read(key);
  if (cached) return cached;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`/api/resources?year=${encodeURIComponent(year)}&type=${encodeURIComponent(type)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { resources } = (await res.json()) as { resources: Resource[] };
      // Don't remember "nothing here": new uploads should show up straight away.
      if (resources.length > 0) write(key, resources);
      return resources;
    } catch (error) {
      lastError = error;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function loadResource(id: string): Promise<Resource | null> {
  for (const { data } of memory.values()) {
    const hit = data.find((r) => r.id === id);
    if (hit) return hit;
  }
  const res = await fetch(`/api/resources/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return ((await res.json()) as { resource: Resource }).resource;
}

/** Remember the last search so "Back to results" returns to it. */
const LAST_SEARCH = "acehive:lastSearch";
export const rememberSearch = (href: string) => {
  try {
    sessionStorage.setItem(LAST_SEARCH, href);
  } catch {
    /* ignore */
  }
};
export const lastSearch = () => {
  try {
    return sessionStorage.getItem(LAST_SEARCH);
  } catch {
    return null;
  }
};
