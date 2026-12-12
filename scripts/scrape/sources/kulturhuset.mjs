// Kulturhuset Stadsteatern — Drupal. Concert pages are listed in the sitemap
// under /konserter/ (~40), each with Event JSON-LD. Keep the jazz ones.
import { fetchText, mapLimit } from '../lib/http.mjs';
import { clean, guessGenres, artistFrom, JAZZY, decode } from '../lib/text.mjs';

export const name = 'kulturhuset';
export const label = 'Kulturhuset Stadsteatern';

const SITE = 'https://kulturhusetstadsteatern.se';

export async function scrape({ today }) {
  const xml = await fetchText(`${SITE}/sitemap.xml`);
  const urls = [...xml.matchAll(/<loc>([^<]*\/konserter\/[^<]+)<\/loc>/g)].map((m) => m[1]);
  const pages = await mapLimit(urls, 4, async (url) => {
    try {
      const html = await fetchText(url);
      return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
        .map((m) => { try { return JSON.parse(m[1]); } catch { return null; } })
        .flat()
        .filter((d) => d?.['@type'] === 'Event')
        .map((d) => ({ ...d, url }));
    } catch {
      return [];
    }
  });

  const out = [];
  for (const ev of pages.flat()) {
    const start = String(ev.startDate ?? '');
    const date = start.slice(0, 10);
    if (!date || date < today) continue;
    const title = clean(ev.name);
    const desc = clean(decode(ev.description ?? ''));
    if (!JAZZY.test(`${title} ${desc}`)) continue;
    // Many non-jazz concerts mention jazz in passing; only a title match is clear-cut.
    const review = JAZZY.test(title) ? undefined : 'Kulturhuset: jazz only in the description — jazz?';
    const stage = clean(ev.location?.name);
    const o = ev.offers ?? {};
    const price = o.lowPrice != null ? (o.lowPrice === o.highPrice || o.highPrice == null ? `${o.lowPrice} kr` : `${o.lowPrice}–${o.highPrice} kr`) : undefined;
    out.push({
      title,
      artist: artistFrom(title),
      venue: 'Kulturhuset Stadsteatern',
      venueUrl: SITE,
      city: 'Stockholm',
      date,
      time: start.slice(11, 16) || undefined,
      price: price === '0 kr' ? 'Fri entré' : price,
      description: desc || undefined,
      body: [desc, stage && `Scen: ${stage}.`].filter(Boolean).join('\n\n'),
      genre: guessGenres(`${title} ${desc}`),
      ticketUrl: o.url || ev.url,
      sourceUrl: ev.url,
      ...(review && { review }),
    });
  }
  return out;
}
