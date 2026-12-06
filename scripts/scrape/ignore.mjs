#!/usr/bin/env node
// After reviewing out/review.json: import the rows you want (add-concerts.mjs),
// then run this to remember the rest as rejected, so the next scrape doesn't
// ask again. Rows that made it onto the site are left alone, and past dates
// are pruned from the list.
//
//   npm run scrape:ignore
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConcerts, loadVenueCities } from './lib/existing.mjs';
import { createMatcher, ignoreKey } from './lib/dedup.mjs';
import { todayISO } from './lib/dates.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const REVIEW = join(HERE, 'out/review.json');
const IGNORED = join(HERE, 'state/ignored.json');

if (!existsSync(REVIEW)) {
  console.error('No out/review.json — run `npm run scrape` first.');
  process.exit(1);
}

const today = todayISO();
const venueCity = loadVenueCities(join(ROOT, 'src/lib/concerts.ts'));
const matcher = createMatcher({ existing: loadConcerts(join(ROOT, 'src/content/concerts')), cityOf: (v) => venueCity.get(v) ?? '' });
const list = existsSync(IGNORED) ? JSON.parse(readFileSync(IGNORED, 'utf8')) : [];
const keys = new Set(list.map((i) => i.key));

let added = 0;
for (const c of JSON.parse(readFileSync(REVIEW, 'utf8'))) {
  if (matcher.check(c).status === 'duplicate') continue; // imported after review
  const key = ignoreKey(c);
  if (keys.has(key)) continue;
  keys.add(key);
  list.push({ key, date: c.date, title: c.title, venue: c.venue, reason: c.review });
  added++;
}

const kept = list.filter((i) => i.date >= today).sort((a, b) => a.date.localeCompare(b.date));
writeFileSync(IGNORED, JSON.stringify(kept, null, 2) + '\n');
console.log(`Ignored ${added} reviewed rows (${kept.length} on the list, past dates pruned).`);
