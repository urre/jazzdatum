// Tickster — events tagged "jazz". One request returns the whole tag list.
// No times or prices on the listing.
import { fetchText } from '../lib/http.mjs';
import { clean, fixCaps, guessGenres, stripTags, cleanBody, describe } from '../lib/text.mjs';
import { parseTime } from '../lib/dates.mjs';

export const name = 'tickster';
export const label = 'Tickster';

const LIST = 'https://www.tickster.com/se/sv/events/tagged/jazz';

export async function scrape({ today }) {
  const html = await fetchText(`${LIST}?skip=0&take=200`);
  const out = [];
  for (const b of html.split(/<div class="c-tile"/).slice(1)) {
    const [, path, date] = b.match(/href="(\/se\/sv\/events\/[a-z0-9]+\/(\d{4}-\d{2}-\d{2})\/[^"]*)"/) || [];
    const title = fixCaps(clean((b.match(/c-tile__title">([\s\S]*?)<\/h2>/) || [])[1]));
    const labelText = clean((b.match(/c-tile__label">([\s\S]*?)<\/span>/) || [])[1]);
    if (!path || !title || date < today) continue;
    // "15 sep 2026, Venue Name, City" — venue names may contain commas.
    const parts = labelText.split(',').map((s) => s.trim());
    const city = parts.length >= 3 ? parts.at(-1) : '';
    const venue = parts.slice(1, parts.length >= 3 ? -1 : undefined).join(', ');
    // Season passes ("Jazzklubb X HT26") aren't single concerts.
    const review = /\b(HT|VT)\s?\d{2}\b|säsongskort|abonnemang|festivalpass/i.test(title) ? 'season pass / bundle' : undefined;
    out.push({
      title,
      artist: title,
      venue,
      city,
      date,
      genre: guessGenres(title),
      ticketUrl: `https://www.tickster.com${path}`,
      sourceUrl: LIST,
      ...(review && { review }),
    });
  }
  return out;
}

/**
 * Only for rows that are new: open the event page for start time, price and
 * the description (the tag list has none of these).
 */
export async function enrich(c) {
  const html = await fetchText(c.ticketUrl);
  const time = parseTime((html.match(/Startar\s+\d{1,2}\s+\p{L}+\.?\s+(\d{1,2}[:.]\d{2})/u) || [])[1]);
  const descHtml = (html.match(/<div id="event-description">([\s\S]*?)(?:Framträdanden av|<div class="o-grid|<\/section>)/) || [])[1] ?? '';
  const price = clean((stripTags(descHtml).match(/Biljettpris:\s*([^\n]+)/i) || [])[1]).replace(/\s*\+\s*service.*$/i, '');
  // Drop the "Spelplats / Datum / Biljettpris" bullet list; keep the prose.
  const body = cleanBody(stripTags(descHtml.replace(/<ul[\s\S]*?<\/ul>/g, '')));
  return {
    ...c,
    time: time ?? c.time,
    price: price ? price.replace(/\bsek\b/i, 'kr') : c.price,
    description: body ? describe(body) : c.description,
    body: body || c.body,
    genre: guessGenres(`${c.title} ${body}`),
  };
}
