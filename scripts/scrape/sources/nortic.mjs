// Nortic — national ticket platform, via its open search API (the site itself
// is JS-rendered). Also the only full source for Fasching's calendar.
import { fetchJson } from '../lib/http.mjs';
import { clean, stripTags, summarize, cleanBody, describe, guessGenres } from '../lib/text.mjs';

export const name = 'nortic';
export const label = 'Nortic';

const API = 'https://tvw5qfkstj.execute-api.eu-north-1.amazonaws.com/prod/search-event';
const TERMS = ['fasching', 'jazz', 'jazzklubb', 'jazzfestival', 'storband', 'big band', 'swing'];
const JAZZY = /jazz|big ?band|storband|bebop|swing(?!ers)|dixieland|bossa/i;
const NOT_JAZZ = /\b(bio|film|filmvisning|dansskola|danskurs|kurs|standup|stand-up|quiz|julbord|yoga|teater för barn)\b/i;

async function search(term) {
  const rows = [];
  for (let offset = 0; offset < 500; offset += 25) {
    const data = await fetchJson(`${API}?search=${encodeURIComponent(term)}&offset=${offset}`);
    const page = data.events ?? [];
    rows.push(...page);
    if (page.length < 25) break;
  }
  return rows;
}

/** "Artist – Tour name" / "Artist | extra" → "Artist" */
function artistFrom(title) {
  return title.split(/\s+[–—|]\s+|\s+-\s+/)[0].replace(/^(jazzklubb(en)?|jazz)\s*:\s*/i, '').trim() || title;
}

export async function scrape({ today }) {
  const seen = new Map();
  for (const term of TERMS) for (const r of await search(term)) seen.set(r.id, r);

  const out = [];
  for (const r of seen.values()) {
    const title = clean(r.name);
    if (/^kombo|kombobiljett/i.test(title)) continue;
    const [date, clock] = String(r.first_date ?? '').split(' ');
    if (!date || date < today) continue;
    const info = stripTags(r.information);
    const short = clean(r.short_information);
    const haystack = `${title} ${short} ${r.organizer_name ?? ''} ${r.venue ?? ''}`;
    const atFasching = /fasching/i.test(`${r.venue} ${r.organizer_name}`);

    // Broad search terms drag in cinema, rock and pop. Drop those outright
    // (they land in out/skipped.json for a glance); only Fasching's own
    // non-jazz-sounding nights go to review, since many are jazz anyway.
    const jazzy = JAZZY.test(`${haystack} ${info.slice(0, 400)}`);
    let review;
    let skip;
    if (NOT_JAZZ.test(haystack)) skip = 'non-concert';
    else if (!jazzy && !atFasching) skip = 'not jazz';
    else if (!r.venue) review = Number(r.nr_of_shows) > 1 ? 'tour with no venue — split per stop' : 'no venue';
    else if (!jazzy) review = 'Fasching night — jazz? (skip pure pop/rock/club nights)';

    const runNote = Number(r.nr_of_shows) > 1 ? `\n\nSpelas ${r.nr_of_shows} gånger, ${date} – ${String(r.last_date).slice(0, 10)}.` : '';
    out.push({
      title,
      artist: artistFrom(title),
      venue: clean(r.venue) || clean(r.organizer_name),
      city: clean(r.city),
      date,
      time: clock && clock !== '00:00:00' ? clock.slice(0, 5) : undefined,
      description: short ? summarize(short) : describe(cleanBody(info)),
      body: (cleanBody(info) || short) + runNote,
      genre: guessGenres(haystack),
      ticketUrl: `https://www.nortic.se/ticket/event/${r.id}`,
      sourceUrl: `https://www.nortic.se/ticket/event/${r.id}`,
      organizer: clean(r.organizer_name),
      ...(review && { review }),
      ...(skip && { skip }),
    });
  }
  return out;
}
