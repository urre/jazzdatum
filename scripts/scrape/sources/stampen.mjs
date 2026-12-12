// Stampen (Gamla Stan) — WordPress + Modern Events Calendar. The REST list
// has no dates, so open each recently published event page for its Event
// JSON-LD. The program only runs ~2 weeks ahead: needs weekly runs.
// Stampen also books blues, funk and rockabilly — only jazz nights are kept.
import { fetchJson, fetchText, mapLimit } from '../lib/http.mjs';
import { clean, stripTags, cleanBody, describe, guessGenres, artistFrom, JAZZY, ENSEMBLE } from '../lib/text.mjs';
import { parseTime } from '../lib/dates.mjs';

export const name = 'stampen';
export const label = 'Stampen';

const SITE = 'https://stampen.se';
const NOT_JAZZ = /\b(disco|funk club|rockabilly|juke joint|blues revue)\b/i;
const pad = (n) => String(n).padStart(2, '0');

/** "8:30 pm" → "20:30" */
function fromAmPm(s) {
  const m = String(s ?? '').match(/(\d{1,2}):(\d{2})\s*([ap])m/i);
  if (!m) return undefined;
  const h = (Number(m[1]) % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return `${pad(h)}:${m[2]}`;
}

export async function scrape({ today }) {
  const posts = await fetchJson(`${SITE}/wp-json/wp/v2/mec-events?per_page=60&orderby=date&order=desc`);
  // Events are posted a few weeks ahead at most; older posts are past gigs.
  const cutoff = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const recent = posts.filter((p) => p.date.slice(0, 10) >= cutoff);

  const rows = await mapLimit(recent, 4, async (p) => {
    const html = await fetchText(p.link);
    const ld = (html.match(/"@type":\s*"Event"[\s\S]*?"startDate":\s*"(\d{4}-\d{2}-\d{2})/) || [])[1];
    if (!ld || ld < today) return null;
    const rawTitle = clean(p.title?.rendered);
    // "Artist • Live at Stampen • December 4 • 20:30 – 23:00"
    const parts = rawTitle.split(/\s*[•·]\s*/).filter(Boolean);
    const title = parts[0].replace(/\s*[–-]\s*live at stampen.*$/i, '').trim();
    const time =
      parseTime((rawTitle.match(/(?:show|•)\s*(\d{1,2}[:.]\d{2})/i) || [])[1]) ??
      fromAmPm((html.match(/mec-events-abbr">([^<]*\d[ap]m)/i) || [])[1]);
    const text = cleanBody(stripTags(p.content?.rendered ?? ''));
    const free = /free entry|fri entré/i.test(`${rawTitle} ${text}`);

    let skip;
    if (NOT_JAZZ.test(rawTitle) || !(JAZZY.test(`${rawTitle} ${text}`) || ENSEMBLE.test(rawTitle))) skip = 'not jazz (Stampen)';
    else if (/afterwork|live music at stampen/i.test(title)) skip = 'house night, no named act';
    return {
      title,
      artist: artistFrom(title),
      venue: 'Stampen',
      venueUrl: SITE,
      city: 'Stockholm',
      date: ld,
      time,
      price: free ? 'Fri entré' : undefined,
      description: text ? describe(text) : undefined,
      body: text,
      genre: guessGenres(`${rawTitle} ${text}`),
      ticketUrl: p.link,
      sourceUrl: `${SITE}/program/`,
      ...(skip && { skip }),
    };
  });
  return rows.filter(Boolean);
}
