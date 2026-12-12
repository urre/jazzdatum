// Venue spellings that differ between sources → the name used on the site.
// (Spellings matching an existing venue by slug are mapped automatically.)
export const VENUE_ALIASES = {
  'Jazzklubb Fasching': 'Fasching',
  'Fasching Jazzclub': 'Fasching',
  'Glenn Miller Cafe': 'Glenn Miller Café',
  'Nefertiti Jazz Club': 'Nefertiti',
  'Unity Jazz Göteborg': 'Unity Jazz',
  'Konserthuset': 'Konserthuset Stockholm',
  'Musikens Hus & Hängmattan Kök & Bar': 'Musikens Hus',
  'Playhouse': 'Playhouse Valand',
  'Jazzklubben Playhouse på Valand': 'Playhouse Valand',
  'Västerås konserthus': 'Västerås Konserthus',
};

// Sources in the skill that `npm run scrape` doesn't cover yet. Claude (or
// you) still handles these by hand — see the skill for each one's quirks.
export const MANUAL_SOURCES = [
  { name: 'Utopia Jazz', why: 'Billetto profile is JS-rendered — needs the browser' },
  { name: 'Konserthuset', why: 'calendar needs a session cookie + POST paging (not scripted yet)' },
  { name: 'World of Volvo', why: 'sitemap + per-event pages (not scripted yet)' },
  { name: 'GSO / Malmö Live / Vara / Playhouse', why: 'JS-rendered or low volume (not scripted yet)' },
  { name: 'Festivals (Ystad, Umeå, Bangen, Katrineholm, Skansen, L’Jazz, Stockholm Jazz)', why: 'seasonal — check when the program is out' },
  { name: 'Gotlandsmusiken', why: 'only for splitting Nortic tours with no venue (shows up in review.json)' },
];
