// Duplicate detection across sources and against the existing MDX files.
//
// The same concert shows up on the venue's site, Svensk Jazz, Nortic and
// Tickster with slightly different names, so exact venue+artist+date matching
// (what add-concerts.mjs does) isn't enough. Matching here:
//   1. same ticket URL                                  → duplicate
//   2. same date + similar artist + same venue or city  → duplicate
//   3. same date + similar artist, city unknown/differs → "possible" (review)
//   4. one-show-a-night venue + same date               → duplicate
import { slugify } from './existing.mjs';

const STOP = new Set([
  'trio', 'quartet', 'kvartett', 'quintet', 'kvintett', 'sextet', 'sextett', 'septet', 'octet',
  'band', 'orchestra', 'orkester', 'ensemble', 'group', 'feat', 'featuring', 'ft', 'med', 'och',
  'and', 'the', 'plus', 'meets', 'with', 'presents', 'live', 'konsert', 'jazz', 'jazzklubb',
  'pa', 'i', 'a', 'en', 'ett', 'of', 'x', 'vs',
]);

/** One concert a night — any listing there on the same date is the same gig. */
export const SINGLE_SHOW_VENUES = new Set(['glenn-miller-cafe', 'nefertiti', 'unity-jazz']);

const tokens = (s) => new Set(slugify(s).split('-').filter((t) => t.length > 1 && !STOP.has(t)));

export function artistSimilarity(a, b) {
  if (a && slugify(a) === slugify(b)) return 1;
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  let sharedChars = 0;
  for (const t of A) if (B.has(t)) { shared++; sharedChars += t.length; }
  // A lone short shared word ("jam", "jul") isn't enough evidence — unless
  // it's the whole name on both sides ("ULD" vs "ULD (live)").
  if (shared === 1 && sharedChars < 5 && !(A.size === 1 && B.size === 1)) return 0;
  return shared / Math.min(A.size, B.size);
}

/** Stable key for a scraped row, used by the ignore list. */
export const ignoreKey = (c) => `${slugify(c.venue)}|${slugify(c.title)}|${c.date}`;

export function normUrl(u) {
  if (!u) return '';
  try {
    const url = new URL(u);
    return (url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/+$/, '')).toLowerCase();
  } catch {
    return String(u).toLowerCase();
  }
}

export function createMatcher({ existing, cityOf }) {
  const byDate = new Map();
  const urls = new Set();
  const add = (c) => {
    if (!byDate.has(c.date)) byDate.set(c.date, []);
    byDate.get(c.date).push(c);
    // Keyed with the date: one ticket link can cover several shows (festival
    // packages, matinée + evening), and those are separate concerts.
    if (c.ticketUrl) urls.add(`${c.date}|${normUrl(c.ticketUrl)}`);
  };
  existing.forEach(add);

  /** → { status: 'duplicate' | 'possible' | 'new', match? } */
  function check(c) {
    if (c.ticketUrl && urls.has(`${c.date}|${normUrl(c.ticketUrl)}`)) return { status: 'duplicate', reason: 'ticketUrl' };
    const venueSlug = slugify(c.venue);
    const city = cityOf(c.venue) || c.city || '';
    let possible = null;
    for (const e of byDate.get(c.date) ?? []) {
      const eSlug = slugify(e.venue);
      const sameVenue = eSlug === venueSlug || eSlug.includes(venueSlug) || venueSlug.includes(eSlug);
      if (sameVenue && SINGLE_SHOW_VENUES.has(venueSlug)) return { status: 'duplicate', reason: 'single-show venue', match: e.file ?? e.artist };
      const sim = Math.max(artistSimilarity(c.artist, e.artist), artistSimilarity(c.artist, e.title ?? ''), artistSimilarity(c.title, e.artist));
      if (sim < 0.6) continue;
      const eCity = cityOf(e.venue) || e.city || '';
      if (sameVenue || (city && city === eCity)) return { status: 'duplicate', reason: 'similar artist', match: e.file ?? e.artist };
      possible ??= { status: 'possible', reason: `similar to "${e.artist}" @ ${e.venue}`, match: e.file ?? e.artist };
    }
    return possible ?? { status: 'new' };
  }

  return { check, add };
}
