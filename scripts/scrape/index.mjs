#!/usr/bin/env node
// npm run scrape — fetch every scriptable source, drop what the site already
// has, and sort the rest into "ready to import" and "needs review".
//
//   npm run scrape                     dry run: fetch, dedup, write out/*.json, print report
//   npm run scrape -- --write          …and import out/new.json via add-concerts.mjs
//   npm run scrape -- --only nortic,unity
//
// Outputs (scripts/scrape/out/, git-ignored):
//   new.json     concerts ready to import (clean data, not on the site yet)
//   review.json  new rows that need judgement (act naming, jazz or not, maybe-duplicates)
//   report.json  per-source counts, broken/suspicious sources, unknown venues
//   latest.json  everything scraped this run
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { loadConcerts, loadVenueCities, slugify } from './lib/existing.mjs';
import { createMatcher, ignoreKey } from './lib/dedup.mjs';
import { todayISO } from './lib/dates.mjs';
import { mapLimit } from './lib/http.mjs';
import { VENUE_ALIASES, MANUAL_SOURCES } from './venues.mjs';

import * as glennmiller from './sources/glennmiller.mjs';
import * as nefertiti from './sources/nefertiti.mjs';
import * as unity from './sources/unity.mjs';
import * as nortic from './sources/nortic.mjs';
import * as svenskjazz from './sources/svenskjazz.mjs';
import * as tickster from './sources/tickster.mjs';
import * as goteborg from './sources/goteborg.mjs';
import * as stampen from './sources/stampen.mjs';
import * as kulturhuset from './sources/kulturhuset.mjs';
import * as vastmanland from './sources/vastmanland.mjs';

// Order matters: the venue's own site wins over aggregators when deduping.
const SOURCES = [glennmiller, nefertiti, unity, stampen, kulturhuset, vastmanland, nortic, svenskjazz, tickster, goteborg];

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const CONTENT = join(ROOT, 'src/content/concerts');
const OUT = join(HERE, 'out');
const STATE = join(HERE, 'state/counts.json');
const WRITER = join(ROOT, '.claude/skills/jazz-concert-scraper/scripts/add-concerts.mjs');
const SOURCE_TIMEOUT = 180_000;
// Tastings, quizzes, talks, film — venues list these next to their gigs.
const NON_CONCERT = /\b(ost|vin|öl|whisky)provning|provningen|\bprovning\b|quiz|bokcirkel|föreläsning|bryggerivisning|filmvisning|opera på bio|\bstand-?up\b/i;

const args = process.argv.slice(2);
const write = args.includes('--write');
const onlyArg = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const only = onlyArg ? new Set(onlyArg.split(',')) : null;

const today = todayISO();
const existing = loadConcerts(CONTENT);
const venueCity = loadVenueCities(join(ROOT, 'src/lib/concerts.ts'));

// Canonical venue spelling: alias table, then any spelling already used on
// the site or in VENUE_CITY (matched by slug).
const canonical = new Map();
for (const v of [...venueCity.keys(), ...existing.map((c) => c.venue)]) canonical.set(slugify(v), v);
for (const [alias, real] of Object.entries(VENUE_ALIASES)) canonical.set(slugify(alias), real);
const canonVenue = (v) => canonical.get(slugify(v)) ?? v;
const cityOf = (v) => venueCity.get(v) ?? '';

// Most common venueUrl per venue on the site, to fill rows that lack one.
const venueUrls = new Map();
{
  const tally = new Map();
  for (const c of loadConcerts(CONTENT, ['venueUrl'])) {
    if (!c.venueUrl) continue;
    const t = tally.get(c.venue) ?? new Map();
    t.set(c.venueUrl, (t.get(c.venueUrl) ?? 0) + 1);
    tally.set(c.venue, t);
  }
  for (const [v, t] of tally) venueUrls.set(v, [...t].sort((a, b) => b[1] - a[1])[0][0]);
}

// Rows reviewed and rejected earlier (see ignore.mjs) never come back.
const IGNORED = join(HERE, 'state/ignored.json');
const ignored = new Set(existsSync(IGNORED) ? JSON.parse(readFileSync(IGNORED, 'utf8')).map((i) => i.key) : []);

const withTimeout = (p, ms) =>
  Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error(`timed out after ${ms / 1000}s`)), ms).unref()),
  ]);

const active = SOURCES.filter((s) => !only || only.has(s.name));
const t0 = Date.now();
const results = await Promise.all(
  active.map(async (s) => {
    const start = Date.now();
    try {
      const rows = await withTimeout(s.scrape({ today }), SOURCE_TIMEOUT);
      return { source: s, rows, ms: Date.now() - start };
    } catch (e) {
      return { source: s, rows: [], error: e.message, ms: Date.now() - start };
    }
  }),
);

const matcher = createMatcher({ existing, cityOf });
const ready = [];
const review = [];
const all = [];
const skipped = [];
const unknownVenues = new Map();
const perSource = {};
const prev = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};

for (const { source, rows, error, ms } of results) {
  const stats = { found: rows.length, new: 0, review: 0, duplicate: 0, skipped: 0, ms };
  if (error) stats.error = error;
  for (const raw of rows) {
    const venue = canonVenue(raw.venue);
    const c = { ...raw, venue, venueUrl: raw.venueUrl ?? venueUrls.get(venue), source: source.name };
    all.push(c);
    if (!c.skip && NON_CONCERT.test(`${c.title} ${c.description ?? ''}`)) c.skip = 'not a concert';
    if (c.skip || ignored.has(ignoreKey(c))) {
      stats.skipped++;
      if (c.skip) skipped.push({ date: c.date, title: c.title, venue: c.venue, why: c.skip, ticketUrl: c.ticketUrl });
      continue;
    }
    const verdict = matcher.check(c);
    if (verdict.status === 'duplicate') { stats.duplicate++; continue; }
    if (!cityOf(c.venue) && c.venue) {
      const u = unknownVenues.get(c.venue) ?? { venue: c.venue, city: c.city || '', count: 0 };
      u.count++;
      unknownVenues.set(c.venue, u);
    }
    matcher.add(c);
    if (verdict.status === 'possible' || c.review) {
      stats.review++;
      review.push({ ...c, review: [c.review, verdict.status === 'possible' && `possible duplicate: ${verdict.reason}`].filter(Boolean).join('; ') });
    } else {
      stats.new++;
      ready.push(c);
    }
  }
  // Flag sources that broke or shrank sharply since the last full run.
  const before = prev[source.name];
  if (!error && rows.length === 0) stats.warning = 'returned 0 rows — parser or site likely changed';
  else if (!error && before && rows.length < before * 0.5) stats.warning = `only ${rows.length} rows (was ${before})`;
  perSource[source.name] = stats;
}

// Sources with a detail page fill in time/price/description — only for the
// handful of rows that are actually new, never for the whole listing.
const enrichers = Object.fromEntries(SOURCES.filter((s) => s.enrich).map((s) => [s.name, s.enrich]));
for (const list of [ready, review]) {
  const enriched = await mapLimit(list, 4, async (c) => {
    if (!enrichers[c.source]) return c;
    try {
      return await enrichers[c.source](c);
    } catch (e) {
      return { ...c, enrichError: e.message };
    }
  });
  list.splice(0, list.length, ...enriched);
}

// Strip the runner's own fields before handing rows to the MDX writer.
const forWriter = (c) => {
  const { source, city, organizer, review: _r, skip: _s, enrichError: _e, ...rest } = c;
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== ''));
};

mkdirSync(OUT, { recursive: true });
const byDate = (a, b) => a.date.localeCompare(b.date) || a.venue.localeCompare(b.venue);
writeFileSync(join(OUT, 'latest.json'), JSON.stringify(all, null, 2));
writeFileSync(join(OUT, 'new.json'), JSON.stringify(ready.sort(byDate).map(forWriter), null, 2));
writeFileSync(join(OUT, 'review.json'), JSON.stringify(review.sort(byDate), null, 2));
writeFileSync(join(OUT, 'skipped.json'), JSON.stringify(skipped.sort(byDate), null, 2));
const report = {
  today,
  seconds: Math.round((Date.now() - t0) / 1000),
  sources: perSource,
  manual: MANUAL_SOURCES,
  unknownVenues: [...unknownVenues.values()].sort((a, b) => b.count - a.count),
};
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));

if (!only && Object.values(perSource).every((s) => !s.error)) {
  mkdirSync(dirname(STATE), { recursive: true });
  writeFileSync(STATE, JSON.stringify(Object.fromEntries(Object.entries(perSource).map(([k, v]) => [k, v.found])), null, 2) + '\n');
}

// ---- human-readable summary ---------------------------------------------
const pad = (s, n) => String(s).padEnd(n);
console.log(`\nScraped ${active.length} sources in ${report.seconds}s (today ${today}, ${existing.length} concerts on site)\n`);
console.log(pad('source', 13), pad('found', 6), pad('new', 5), pad('review', 7), pad('dup', 5), 'skipped');
for (const [name, s] of Object.entries(perSource)) {
  console.log(pad(name, 13), pad(s.found, 6), pad(s.new, 5), pad(s.review, 7), pad(s.duplicate, 5), s.skipped, s.error ? `  ✖ ${s.error}` : s.warning ? `  ⚠ ${s.warning}` : '');
}
console.log(`\n${ready.length} ready → out/new.json   ${review.length} need review → out/review.json`);
if (unknownVenues.size) console.log(`${unknownVenues.size} venues missing from VENUE_CITY (see report.json)`);
console.log(`Not scripted (handle by hand): ${MANUAL_SOURCES.map((m) => m.name).join(', ')}`);

if (write && ready.length) {
  console.log('\nImporting out/new.json …');
  const r = spawnSync(process.execPath, [WRITER, '--file', join(OUT, 'new.json')], { stdio: ['ignore', 'ignore', 'inherit'] });
  process.exitCode = r.status ?? 1;
} else if (!write) {
  console.log('\nDry run — nothing written to src/content. Re-run with --write to import new.json.');
}
