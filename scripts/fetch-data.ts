/**
 * Build-time data fetcher for Devoxx Quest.
 *
 * - Talks: Devoxx public CFP API (https://devoxxfr2026.cfp.dev/api/public/schedules)
 * - Sponsors: scrape https://www.devoxx.fr/sponsors/sponsors-2026/
 *
 * On failure, keeps existing snapshot under src/data/ (commit those as fallback).
 *
 * Usage: `npm run fetch-data`
 */
import { mkdir, writeFile, access } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "..", "src", "data");

const SPONSORS_URL = "https://www.devoxx.fr/sponsors/sponsors-2026/";
const SCHEDULES_INDEX = "https://devoxxfr2026.cfp.dev/api/public/schedules";

type Sponsor = {
  id: string;
  name: string;
  tier: "platinum" | "gold" | "silver" | "bronze" | "other";
  url?: string;
};

type Talk = {
  id: string;
  title: string;
  track: string;
  format?: string;
  speakers: string[];
  room: string;
  day: string;
  start?: string;
  end?: string;
};

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,*/*" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json() as Promise<T>;
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "x"
  );
}

function classifyTier(_heading: string): Sponsor["tier"] {
  return "other";
}

/**
 * The devoxx.fr page uses Elementor widgets with empty img alts, so we can't
 * rely on alt text. Instead we locate tier headings (DIAMOND/PLATINUM/...)
 * and for each sponsor link that follows, derive the name from:
 *  1) the <a href> hostname (preferred — canonical), or
 *  2) the image filename (fallback).
 */
const TIER_KEYWORDS: Record<string, Sponsor["tier"]> = {
  diamond: "platinum",
  diamant: "platinum",
  platinum: "platinum",
  platine: "platinum",
  gold: "gold",
  or: "gold",
  silver: "silver",
  argent: "silver",
  bronze: "bronze",
};

function normalizeNameFromFilename(src: string): string {
  const base = (src.split("/").pop() || "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/-?\d{2,4}x\d{2,4}$/i, "")
    .replace(/-\d{2,4}(-\d{2,4})?$/g, "")
    .replace(/^\d{4}-\d{1,2}-?(\d{1,2})?-?/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\bdevoxx( ?fr| ?france)?\b/gi, "")
    .replace(/\blogo\b/gi, "")
    .replace(/\bcarre\b/gi, "")
    .trim();
  if (!base) return "";
  return base
    .split(" ")
    .filter(Boolean)
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ")
    .slice(0, 60);
}

function normalizeNameFromHref(href: string): string {
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./, "").replace(/\.(com|fr|io|dev|net|org|co|ai|eu)(\.[a-z]{2})?$/i, "");
    const parts = host.split(".");
    const core = parts[parts.length - 1];
    if (!core || core.length < 2) return "";
    if (/^(jobs|careers|recrutement|recruit|group|corporate|blog|developers?)$/.test(core) && parts.length > 1) {
      return parts[parts.length - 2][0].toUpperCase() + parts[parts.length - 2].slice(1);
    }
    return core[0].toUpperCase() + core.slice(1);
  } catch {
    return "";
  }
}

async function scrapeSponsors(): Promise<Sponsor[]> {
  const html = await fetchText(SPONSORS_URL);
  const $ = cheerio.load(html);
  const sponsors: Sponsor[] = [];
  const seen = new Set<string>();

  // Walk the entire document in source order. Track the "current tier"
  // as we encounter tier headings, then assign each sponsor <a> to the
  // most recently-seen tier.
  let currentTier: Sponsor["tier"] | null = null;

  const walk = (el: any) => {
    const tag = (el.tagName || el.name || "").toLowerCase();
    if (/^h[1-4]$/.test(tag)) {
      const text = $(el).text().trim().toLowerCase();
      for (const kw of Object.keys(TIER_KEYWORDS)) {
        if (text === kw || (text.length < 40 && text.includes(kw))) {
          currentTier = TIER_KEYWORDS[kw];
          return;
        }
      }
      // A non-tier heading ends the current tier section.
      if (/sponsor|partenaire|exposant|presse|medias|médias|communaut|soir/i.test(text)) {
        currentTier = null;
      }
    } else if (tag === "a" && currentTier) {
      const href = ($(el).attr("href") || "").replace(/&amp;/g, "&");
      if (!/^https?:/i.test(href)) return;
      if (/^https?:\/\/(www\.)?(facebook|twitter|x|linkedin|youtube|instagram|mastodon|bsky|bluesky|threads)\./i.test(href)) return;
      if (/devoxx\.(fr|com)/i.test(href)) return;
      const img = $(el).find("img").first();
      const src = img.attr("src") || img.attr("data-src") || "";
      // Require either an image OR a reasonable href (skip naked nav links)
      if (!src) return;
      const name = normalizeNameFromHref(href) || normalizeNameFromFilename(src);
      if (!name || name.length < 2) return;
      const id = slugify(name);
      if (seen.has(id)) return;
      seen.add(id);
      sponsors.push({ id, name, tier: currentTier, url: href });
    }
    const children = (el.children || []) as any[];
    for (const c of children) walk(c);
  };

  const root = $.root()[0] as any;
  for (const c of (root.children || []) as any[]) walk(c);

  return sponsors;
}

async function fetchTalks(): Promise<Talk[]> {
  type ScheduleIndex = { links: { href: string; title: string }[] };
  const idx = await fetchJson<ScheduleIndex>(SCHEDULES_INDEX);
  const days: { day: string; href: string }[] = idx.links.map((l) => ({
    day: (l.title.split(",")[0] || "").trim().toLowerCase() || l.href.split("/").pop() || "day",
    href: l.href,
  }));

  const talks: Talk[] = [];
  for (const { day, href } of days) {
    try {
      const data: any = await fetchJson<any>(href);
      const slots: any[] = data.slots || data.schedule || data || [];
      for (const s of slots) {
        const title: string | undefined =
          s.talk?.title || s.title || s.proposal?.title || s.name;
        if (!title) continue;
        const speakersRaw: any[] =
          s.talk?.speakers || s.speakers || s.proposal?.speakers || [];
        const speakers: string[] = speakersRaw
          .map((sp: any) =>
            sp.fullName ||
            sp.name ||
            `${sp.firstName || ""} ${sp.lastName || ""}`.trim(),
          )
          .filter(Boolean);
        const trackRaw: any =
          s.talk?.track ?? s.track ?? s.proposal?.track ?? s.trackTitle ?? "General";
        const track: string =
          typeof trackRaw === "string"
            ? trackRaw
            : trackRaw?.name || trackRaw?.title || "General";
        const formatRaw: any =
          s.talk?.talkType ?? s.proposal?.format ?? s.sessionType ?? s.format ?? s.type;
        const format: string | undefined =
          typeof formatRaw === "string"
            ? formatRaw
            : formatRaw?.name || formatRaw?.title || undefined;
        const room: string = s.roomName || s.room?.name || s.room || "TBD";
        const start: string | undefined = s.fromTimeMillis
          ? new Date(s.fromTimeMillis).toISOString()
          : s.startDateTime || s.start || s.fromTime;
        const end: string | undefined = s.toTimeMillis
          ? new Date(s.toTimeMillis).toISOString()
          : s.endDateTime || s.end || s.toTime;
        const id = s.talk?.id || s.id || slugify(`${day}-${title}`);
        talks.push({
          id: String(id),
          title,
          track,
          format,
          speakers,
          room,
          day,
          start,
          end,
        });
      }
    } catch (err) {
      console.warn(`[fetch-data] failed ${day}: ${(err as Error).message}`);
    }
  }
  return talks;
}

async function exists(p: string) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function writeJson(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2) + "\n", "utf8");
}

async function main() {
  await mkdir(DATA_DIR, { recursive: true });

  console.log("[fetch-data] scraping sponsors…");
  let sponsors: Sponsor[] = [];
  try {
    sponsors = await scrapeSponsors();
    console.log(`[fetch-data] sponsors: ${sponsors.length}`);
  } catch (err) {
    console.warn(`[fetch-data] sponsor scrape failed: ${(err as Error).message}`);
  }

  console.log("[fetch-data] fetching talks from CFP API…");
  let talks: Talk[] = [];
  try {
    talks = await fetchTalks();
    console.log(`[fetch-data] talks: ${talks.length}`);
  } catch (err) {
    console.warn(`[fetch-data] talks fetch failed: ${(err as Error).message}`);
  }

  const sponsorsPath = resolve(DATA_DIR, "sponsors.json");
  const talksPath = resolve(DATA_DIR, "talks.json");

  if (sponsors.length > 0) {
    await writeJson(sponsorsPath, sponsors);
  } else if (!(await exists(sponsorsPath))) {
    console.warn("[fetch-data] no sponsors and no snapshot — writing empty array");
    await writeJson(sponsorsPath, []);
  } else {
    console.log("[fetch-data] keeping existing sponsors snapshot");
  }

  if (talks.length > 0) {
    await writeJson(talksPath, talks);
  } else if (!(await exists(talksPath))) {
    console.warn("[fetch-data] no talks and no snapshot — writing empty array");
    await writeJson(talksPath, []);
  } else {
    console.log("[fetch-data] keeping existing talks snapshot");
  }

  console.log("[fetch-data] done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
