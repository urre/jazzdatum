// Nefertiti (Göteborg) — the homepage server-renders the whole upcoming list.
import { fetchText } from '../lib/http.mjs';
import { clean, summarize } from '../lib/text.mjs';
import { inferDate } from '../lib/dates.mjs';

export const name = 'nefertiti';
export const label = 'Nefertiti';

const URL = 'https://www.nefertiti.se/';

export async function scrape({ today }) {
  const html = await fetchText(URL);
  const out = [];
  for (const b of html.split(/<article class="spajder-post">/).slice(1)) {
    const titleRaw = clean((b.match(/<h2>([\s\S]*?)<\/h2>/) || [])[1]);
    const stamp = clean((b.match(/class="timestamp heading">([\s\S]*?)<\/span>/) || [])[1]);
    const [, weekday, day, month] = stamp.match(/^(\p{L}+)\s+(\d{1,2})\s+(\p{L}+)/u) || [];
    const date = inferDate(day, month, { weekday, today });
    if (!titleRaw || !date || date < today) continue;
    const genreTag = clean((b.match(/<div class=hover-info>\s*<span class="[^"]*">([\s\S]*?)<\/span>/) || [])[1]).toLowerCase();
    const blurb = clean((b.match(/<div class=hover-info>\s*<span[^>]*>[\s\S]*?<\/span>([\s\S]*?)<div class="buttons">/) || [])[1]);
    const ticket = (b.match(/class="event-tickets" href="([^"]+)"/) || [])[1];
    out.push({
      title: titleRaw,
      // "Vega Trails (UK)" → artist without the country tag
      artist: titleRaw.replace(/\s*\((?:[A-Z]{2,3}|[A-Z]{2,3}\/[A-Z]{2,3})\)\s*$/, '').trim(),
      venue: 'Nefertiti',
      venueUrl: 'https://www.nefertiti.se',
      date,
      description: blurb ? summarize(blurb) : undefined,
      body: blurb,
      genre: genreTag && genreTag !== 'jazz' ? [genreTag] : ['jazz'],
      ticketUrl: ticket,
      sourceUrl: URL,
    });
  }
  return out;
}
