// Svensk Jazz — national listings, paginated HTML (/konserter/page/N/).
import { fetchText } from '../lib/http.mjs';
import { clean, fixCaps, summarize, guessGenres } from '../lib/text.mjs';
import { inferDate, parseTime } from '../lib/dates.mjs';

export const name = 'svenskjazz';
export const label = 'Svensk Jazz';

const BASE = 'https://svenskjazz.se/konserter/';

function parsePage(html, today) {
  const out = [];
  const blocks = html.split(/<a class="sjz_event_post"/).slice(1);
  for (const b of blocks) {
    const href = (b.match(/^\s*href="([^"]+)"/) || [])[1];
    const [, day, mon] = b.match(/sjz_event_post_start_date">\s*<span>(\d+)<\/span>\s*<span>([^<]+)<\/span>/) || [];
    const loc = clean((b.match(/sjz_event_post_location">([\s\S]*?)<\/span>/) || [])[1]);
    const h4 = clean((b.match(/<h4>([\s\S]*?)<\/h4>/) || [])[1]);
    const desc = clean((b.match(/sjz_event_post_description">([\s\S]*?)<\/span>/) || [])[1]);
    const org = clean((b.match(/sjz_event_post_organizer">([\s\S]*?)<\/span>/) || [])[1]).replace(/^Arrangör:\s*/, '');
    const date = inferDate(day, mon, { today });
    if (!date || !h4) continue;
    // "Stad, Venue kl HH:MM"
    const [, city = '', venueRaw = loc] = loc.match(/^([^,]+),\s*(.*)$/) || [];
    const venue = venueRaw.replace(/\s+kl\.?\s*\d{1,2}[:.]\d{2}.*$/, '').trim();
    const title = fixCaps(h4);
    const usefulDesc = /^läs mer/i.test(desc) ? '' : desc;
    out.push({
      title,
      artist: title,
      venue: venue || org,
      city: city.trim(),
      date,
      time: parseTime(loc),
      description: usefulDesc ? summarize(usefulDesc) : undefined,
      body: usefulDesc ? `${usefulDesc}${org ? ` Arrangör: ${org}.` : ''}` : org ? `Arrangör: ${org}.` : '',
      genre: guessGenres(`${title} ${desc}`),
      ticketUrl: href,
      sourceUrl: BASE,
      organizer: org,
    });
  }
  return out;
}

export async function scrape({ today }) {
  const out = [];
  for (let page = 1; page <= 30; page++) {
    const url = page === 1 ? BASE : `${BASE}page/${page}/`;
    let html;
    try {
      html = await fetchText(url);
    } catch (e) {
      if (page > 1 && /HTTP 404/.test(e.message)) break;
      throw e;
    }
    const rows = parsePage(html, today);
    if (!rows.length) break;
    out.push(...rows);
  }
  return out.filter((c) => c.date >= today);
}
