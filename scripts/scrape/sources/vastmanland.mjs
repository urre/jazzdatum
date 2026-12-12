// Västmanlandsmusiken (Västerås Konserthus and touring stages) — WordPress
// events tagged genre 246 (Jazz). The REST data has no dates, so each recent
// event page is opened and its "tisdag | 26/1 | 2027 | 19:00" block parsed.
import { fetchJson, fetchText, mapLimit } from '../lib/http.mjs';
import { clean, stripTags, cleanBody, describe, guessGenres, artistFrom } from '../lib/text.mjs';

export const name = 'vastmanland';
export const label = 'Västmanlandsmusiken';

const SITE = 'https://vastmanlandsmusiken.se';
const pad = (n) => String(n).padStart(2, '0');
const NOT_CONCERT = /barnlördag|liveintervju|eftersläpp|regionfinal|lunchkonsert.*elever/i;

/** Page → plain text with " | " between elements (the date block is split over many tags). */
const flat = (html) =>
  clean(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' | ')).replace(/(\s*\|\s*)+/g, ' | ');

export async function scrape({ today }) {
  const posts = [];
  for (let page = 1; page < 5; page++) {
    const rows = await fetchJson(`${SITE}/wp-json/wp/v2/event?genre=246&per_page=100&page=${page}`);
    posts.push(...rows);
    if (rows.length < 100) break;
  }
  // Events go on sale up to ~a year ahead; older posts are past seasons.
  const cutoff = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  const recent = posts.filter((p) => p.date.slice(0, 10) >= cutoff && !NOT_CONCERT.test(clean(p.title?.rendered)));

  const rows = await mapLimit(recent, 4, async (p) => {
    const html = await fetchText(p.link);
    const text = flat(html);
    const title = clean(p.title?.rendered);
    // "tisdag | 26/1 | 2027 | 19:00 | – 20:45 | Västerås Konserthus, Foajéscenen | Pris: 0-275 kr"
    const re = /(?:måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag) \| (\d{1,2})\/(\d{1,2}) \| (\d{4}) \| (\d{1,2}[:.]\d{2})(?: \| – \d{1,2}[:.]\d{2})? \| ([^|]+?) \|(?: Pris: ([^|]+?) \|)?/g;
    const shows = new Map();
    for (const m of text.matchAll(re)) {
      const date = `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
      if (date >= today && !shows.has(date)) shows.set(date, { date, time: m[4].replace('.', ':').padStart(5, '0'), place: m[5].trim(), price: m[6]?.trim() });
    }
    if (!shows.size) return [];
    const ticket = (html.match(/href="(https:\/\/biljett\.vastmanlandsmusiken\.se\/sv\/buyingflow\/[^"]+)"/) || [])[1];
    const bodyText = cleanBody(stripTags(p.content?.rendered ?? ''));
    return [...shows.values()].map((s) => {
      // The slot after the time is normally "Venue, Stage", but some pages put a note there.
      const looksLikePlace = s.place.length < 60 && !/\b(ingår|kl\.|biljett)/i.test(s.place);
      const [venue, stage] = looksLikePlace ? s.place.split(/,\s*/) : ['Västerås Konserthus'];
      const price = s.price?.replace(/^0\s*[-–]\s*/, '').replace(/-/g, '–');
      return {
        title,
        artist: artistFrom(title),
        venue: venue || 'Västerås Konserthus',
        city: 'Västerås',
        date: s.date,
        time: s.time,
        price: price ? (/kr/.test(price) ? price : `${price} kr`) : undefined,
        description: bodyText ? describe(bodyText) : undefined,
        body: [bodyText, stage && `Scen: ${stage}.`].filter(Boolean).join('\n\n'),
        genre: guessGenres(`${title} ${bodyText}`),
        ticketUrl: ticket ?? p.link,
        sourceUrl: p.link,
      };
    });
  });
  return rows.flat();
}
