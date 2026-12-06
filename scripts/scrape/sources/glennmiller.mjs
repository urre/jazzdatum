// Glenn Miller Café (Stockholm) — Wix page: each night is a box with a
// lineup paragraph and a date heading. The page has no band names, only
// "Name instr, Name instr…", so every new night goes to review for Claude to
// name the act; the script just finds which nights are new.
import { fetchText } from '../lib/http.mjs';
import { stripTags } from '../lib/text.mjs';

export const name = 'glennmiller';
export const label = 'Glenn Miller Café';

const URL = 'https://www.glennmillercafe.se/konserter';

export async function scrape({ today }) {
  const html = await fetchText(URL);
  const out = [];
  // Wix boxes; each holds rich-text blocks (lineup <p>, date <h2>).
  for (const box of html.split(/<div id="comp-[a-z0-9]+" class="gpDCD5/).slice(1)) {
    const date = (box.match(/>\s*(\d{4}-\d{2}-\d{2})\s*</) || [])[1];
    if (!date || date < today) continue;
    const texts = [...box.matchAll(/<p class="font_8[^"]*"[^>]*>([\s\S]*?)<\/p>/g)]
      .map((m) => stripTags(m[1]).replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const lineup = texts.join(' ');
    if (!lineup) continue;
    out.push({
      title: lineup,
      artist: lineup.split(/[,:]/)[0].replace(/\s+\S+$/, '').trim() || lineup,
      venue: 'Glenn Miller Café',
      venueUrl: 'https://www.glennmillercafe.se',
      date,
      time: '20:00',
      price: '70 kr/set',
      description: lineup,
      genre: ['jazz'],
      sourceUrl: URL,
      review: 'name the act from the lineup (title/artist/description)',
    });
  }
  return out;
}
