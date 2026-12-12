// goteborg.com — the city's event calendar (WordPress REST). Covers Göteborg
// venues that have no feed of their own: Folkteatern, Stora Teatern, Musikens
// Hus, Contrast Public House, plus Nefertiti/GSO (deduped against those).
import { fetchJson } from '../lib/http.mjs';
import { clean, stripTags, cleanBody, describe, guessGenres, artistFrom, JAZZY } from '../lib/text.mjs';

export const name = 'goteborg';
export const label = 'goteborg.com';

const API = 'https://cms.goteborg.com/wp-json/wp/v2/events';
// The search matches the body text too, so these pull in plenty of non-jazz;
// the JAZZY check on title + lead decides what is ready vs. needs review.
const TERMS = ['jazz', 'storband', 'big band', 'swing'];
const NOT_CONCERT = /\b(julmarknad|marknad|barnmattan|barnkonsert|workshop|kurs|dansafton|dans|middag|julbord|quiz)\b/i;

export async function scrape({ today }) {
  const seen = new Map();
  for (const term of TERMS) {
    for (let page = 1; page < 10; page++) {
      const rows = await fetchJson(`${API}?search=${encodeURIComponent(term)}&lang=sv&per_page=100&page=${page}`);
      for (const r of rows) seen.set(r.id, r);
      if (rows.length < 100) break;
    }
  }

  const out = [];
  for (const e of seen.values()) {
    const info = e.information ?? {};
    const title = clean(e.title?.rendered);
    const lead = clean(e.excerpt?.rendered);
    const heading = clean(info.labels?.category_heading);
    const text = cleanBody(stripTags(e.content?.rendered || e.excerpt?.rendered || ''));
    const venue = clean(info.place?.title);
    const dates = (info.dates ?? []).map((d) => String(d.start ?? '')).filter((s) => s.slice(0, 10) >= today);
    if (!dates.length) continue;

    let skip;
    let review;
    if (!venue) skip = 'no venue';
    else if (NOT_CONCERT.test(`${title} ${heading}`)) skip = 'not a concert';
    else if (!JAZZY.test(`${title} ${lead}`)) review = 'goteborg.com: jazz only mentioned in the text — jazz?';
    if (dates.length > 3 && !skip) review = [review, `${dates.length} dates — series?`].filter(Boolean).join('; ');

    const tickets = info.contact?.tickets;
    const website = info.contact?.website;
    for (const start of dates) {
      const [date, time] = start.split('T');
      out.push({
        title,
        artist: artistFrom(title),
        venue,
        city: 'Göteborg',
        date,
        time: time?.slice(0, 5) || undefined,
        price: info.pricing?.free ? 'Fri entré' : undefined,
        description: lead || (text ? describe(text) : undefined),
        body: text || lead,
        genre: guessGenres(`${title} ${heading} ${lead}`),
        ticketUrl: /^https?:/.test(tickets) ? tickets : /^https?:/.test(website) ? website : undefined,
        sourceUrl: `https://www.goteborg.com/evenemang/${e.slug}`,
        ...(skip && { skip }),
        ...(review && { review }),
      });
    }
  }
  return out;
}
