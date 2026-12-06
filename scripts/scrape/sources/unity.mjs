// Unity Jazz (Göteborg) — Squarespace event collection, read as JSON.
import { fetchJson } from '../lib/http.mjs';
import { clean, stripTags, cleanBody, describe, guessGenres } from '../lib/text.mjs';
import { fromEpoch } from '../lib/dates.mjs';

export const name = 'unity';
export const label = 'Unity Jazz';

const SITE = 'https://www.unityjazz.se';

export async function scrape({ today }) {
  const data = await fetchJson(`${SITE}/program?format=json`);
  const out = [];
  for (const e of data.upcoming ?? []) {
    const { date, time } = fromEpoch(e.startDate);
    if (date < today) continue;
    const title = clean(e.title);
    const text = cleanBody(stripTags(e.body || e.excerpt || ''));
    out.push({
      title,
      artist: title,
      venue: 'Unity Jazz',
      venueUrl: SITE,
      date,
      time,
      description: text ? describe(text) : undefined,
      body: text,
      genre: guessGenres(`${title} ${text}`),
      ticketUrl: `${SITE}${e.fullUrl}`,
      sourceUrl: `${SITE}/program`,
    });
  }
  return out;
}
