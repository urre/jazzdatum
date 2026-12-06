// Reads what the site already has: concert frontmatter + the venue→city map.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const TRANSLIT = { å: 'a', ä: 'a', ö: 'o', é: 'e', è: 'e', ê: 'e', ü: 'u', ø: 'o', æ: 'ae', ñ: 'n', ç: 'c', á: 'a', à: 'a', í: 'i', ó: 'o', ú: 'u' };

/** Same slug rules as add-concerts.mjs, so signatures line up. */
export function slugify(str) {
  return String(str ?? '')
    .toLowerCase()
    .replace(/[åäöéèêüøæñçáàíóú]/g, (c) => TRANSLIT[c] ?? c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function loadConcerts(contentDir, extraFields = []) {
  const out = [];
  for (const file of readdirSync(contentDir)) {
    if (!file.endsWith('.mdx')) continue;
    const text = readFileSync(join(contentDir, file), 'utf8');
    const fm = (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] ?? '';
    const get = (k) => {
      const m = fm.match(new RegExp(`^${k}:\\s*(.*)$`, 'm'));
      if (!m) return '';
      const v = m[1].trim();
      if (!v.startsWith('"')) return v;
      try {
        return JSON.parse(v);
      } catch {
        return v.replace(/^"|"$/g, '');
      }
    };
    out.push({
      file,
      title: get('title'),
      artist: get('artist'),
      venue: get('venue'),
      date: get('date').slice(0, 10),
      ticketUrl: get('ticketUrl'),
      sourceUrl: get('sourceUrl'),
      ...Object.fromEntries(extraFields.map((k) => [k, get(k)])),
    });
  }
  return out;
}

/** Parse the VENUE_CITY object literal out of src/lib/concerts.ts. */
export function loadVenueCities(concertsTs) {
  const src = readFileSync(concertsTs, 'utf8');
  const block = src.slice(src.indexOf('const VENUE_CITY'), src.indexOf('\n};', src.indexOf('const VENUE_CITY')));
  const map = new Map();
  const re = /^\s*(?:'((?:[^'\\]|\\.)*)'|"([^"]*)"|([\p{L}\w]+))\s*:\s*'([^']*)'/gmu;
  for (const m of block.matchAll(re)) {
    map.set((m[1] ?? m[2] ?? m[3]).replace(/\\'/g, "'"), m[4]);
  }
  return map;
}
