// Text helpers: entity decoding, tag stripping, summaries, casing, genres.

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»',
  aring: 'å', Aring: 'Å', auml: 'ä', Auml: 'Ä', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü',
  eacute: 'é', Eacute: 'É', egrave: 'è', ecirc: 'ê', aacute: 'á', agrave: 'à', iacute: 'í',
  oacute: 'ó', uacute: 'ú', oslash: 'ø', Oslash: 'Ø', aelig: 'æ', AElig: 'Æ', ntilde: 'ñ',
  ccedil: 'ç', szlig: 'ß', copy: '©', reg: '®', bull: '•', middot: '·', deg: '°', euro: '€',
};

export function decode(s) {
  return String(s ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n] ?? m);
}

/** HTML → plain text, keeping paragraph/line breaks as newlines. */
export function stripTags(html) {
  const s = String(html ?? '')
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h\d|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decode(s)
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n\n')
    .trim();
}

export const clean = (s) => decode(String(s ?? '')).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// Sentence boundary: punctuation, space, then a capital/quote/dash — so
// "kl. 19.30" or "ca. 2 000" don't split.
const sentencesOf = (t) => t.split(/(?<=[.!?…])\s+(?=[\p{Lu}"“”'–—(])/u);

/** First sentence(s) up to `max` chars — used for the short description. */
export function summarize(text, max = 220) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  let out = '';
  for (const s of sentencesOf(t)) {
    if ((out ? `${out} ${s}` : s).length > max) break;
    out = out ? `${out} ${s}` : s;
  }
  if (out) return out;
  return t.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

// Ticket/booking small print that venues paste into every event text.
const BOILERPLATE =
  /biljett|återlöses|ångerrätt|distansavtal|bordsbok|bordsreserv|reservation|webshop|förhandsbeställ|2-rätters|meny(n)?\b|garderob|åldersgräns|insläpp|entrén öppnar|serviceavgift|\+ service|spelplats:|datum:|arrangör:|köp till|rabatt|covid|tillgänglighet|rullstol|swish|kortbetalning/i;

/** Event text → clean paragraphs: drop small print, keep up to ~`max` chars. */
export function cleanBody(text, max = 700) {
  const out = [];
  let used = 0;
  for (const para of String(text ?? '').split(/\n+/)) {
    const sentences = sentencesOf(para.replace(/\s+/g, ' ').trim()).filter((s) => s && !BOILERPLATE.test(s));
    if (!sentences.length) continue;
    const p = sentences.join(' ');
    if (used && used + p.length > max) break;
    out.push(used ? p : summarize(p, max));
    used += p.length;
  }
  return out.join('\n\n');
}

/** Short description: the first proper paragraph (not a one-line lineup). */
export function describe(body, max = 220) {
  const paras = String(body ?? '').split(/\n{2,}/);
  return summarize(paras.find((p) => p.length >= 60) ?? paras[0] ?? '', max);
}

/** Title-case strings that arrive in ALL CAPS; leave mixed case alone. */
export function fixCaps(s) {
  const t = String(s ?? '').trim();
  const letters = t.replace(/[^A-Za-zÅÄÖåäöÉé]/g, '');
  if (letters.length < 4 || letters !== letters.toUpperCase()) return t;
  return t
    .toLowerCase()
    .replace(/(^|[\s\-–(/"“])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
}

const GENRES = [
  [/big ?band|storband/i, 'big band'],
  [/bebop|hard ?bop/i, 'bebop'],
  [/\bswing\b/i, 'swing'],
  [/trad(itionell)? ?jazz|dixieland|new orleans/i, 'trad jazz'],
  [/latin|bossa|samba|salsa/i, 'latin jazz'],
  [/fusion/i, 'fusion'],
  [/free ?jazz|frijazz|improvis/i, 'free jazz'],
  [/sång(are|erska)|vocal|vokal/i, 'vocal jazz'],
  [/\bblues\b/i, 'blues'],
  [/\bsoul\b/i, 'soul'],
  [/\bfunk\b/i, 'funk'],
];

/** Always 'jazz' plus whatever the text makes obvious. */
export function guessGenres(text, base = ['jazz']) {
  const out = new Set(base);
  for (const [re, g] of GENRES) if (re.test(text ?? '')) out.add(g);
  return [...out];
}

/** "Artist – Tour name" / "Artist | extra" / "Artist: Show" → "Artist" */
export function artistFrom(title) {
  return String(title).split(/\s+[–—|•·]\s+|\s+-\s+|:\s+/)[0].trim() || title;
}

/** Genre words that mark an event as jazz when they appear in its title or lead. */
export const JAZZY = /jazz|big ?band|storband|bebop|be bop|\bswing(?!ers)|dixieland|bossa/i;
/** Weaker hint: small-ensemble names, common for jazz acts at club venues. */
export const ENSEMBLE = /\b(trio|quartet|quintet|sextet|kvartett|kvintett|sextett)\b/i;
