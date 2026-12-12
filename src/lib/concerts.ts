import { getCollection, type CollectionEntry } from 'astro:content';

export type Concert = CollectionEntry<'concerts'>;

/** Midnight at the start of today (Sweden) — a concert "today" counts as upcoming. */
function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Minutes since midnight for an "HH:MM" time; concerts without a time sort last. */
function timeRank(c: Concert): number {
  const t = c.data.time;
  if (!t) return Number.MAX_SAFE_INTEGER;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** All concerts, oldest → newest; within a day, earliest start time first. */
export async function getConcertsByDate(): Promise<Concert[]> {
  const concerts = await getCollection('concerts');
  return concerts.sort((a, b) => {
    const byDate = a.data.date.getTime() - b.data.date.getTime();
    return byDate !== 0 ? byDate : timeRank(a) - timeRank(b);
  });
}

/** Upcoming (today onward), soonest first. */
export async function getUpcomingConcerts(limit?: number): Promise<Concert[]> {
  const today = startOfToday();
  const upcoming = (await getConcertsByDate()).filter((c) => c.data.date >= today);
  return typeof limit === 'number' ? upcoming.slice(0, limit) : upcoming;
}

/** Past concerts, most recent first. */
export async function getPastConcerts(): Promise<Concert[]> {
  const today = startOfToday();
  return (await getConcertsByDate())
    .filter((c) => c.data.date < today)
    .reverse();
}

const TRANSLIT: Record<string, string> = { å: 'a', ä: 'a', ö: 'o', é: 'e', è: 'e', ü: 'u', ø: 'o', æ: 'ae' };

/** URL slug for a venue name: "Glenn Miller Café" → "glenn-miller-cafe". */
export function venueSlug(venue: string): string {
  return venue
    .toLowerCase()
    .replace(/[åäöéèüøæ]/g, (c) => TRANSLIT[c] ?? c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' och ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Path of a venue's page. */
export const venuePath = (venue: string) => `/spelstallen/${venueSlug(venue)}`;

/** The venue's website, as most of its concerts give it ('' if none do). */
export function venueWebsite(concerts: Concert[]): string {
  const tally = new Map<string, number>();
  for (const c of concerts) if (c.data.venueUrl) tally.set(c.data.venueUrl, (tally.get(c.data.venueUrl) ?? 0) + 1);
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

/** Distinct venue names, alphabetically. */
export function uniqueVenues(concerts: Concert[]): string[] {
  return [...new Set(concerts.map((c) => c.data.venue))].sort((a, b) =>
    a.localeCompare(b, 'sv')
  );
}

/**
 * Venue → city lookup. Concerts don't carry a city field, so we map each known
 * venue to the town it sits in. Touring acts (Bohuslän Big Band, Bangen Jazz &
 * Blues) play many venues, so the key is always the physical venue, not the
 * organiser. When adding a new venue, add it here so it shows up in the city
 * filter; unmapped venues simply have no city.
 */
const VENUE_CITY: Record<string, string> = {
  // Stockholm
  Fasching: 'Stockholm',
  'Glenn Miller Café': 'Stockholm',
  Nalen: 'Stockholm',
  'Konserthuset Stockholm': 'Stockholm',
  Konserthuset: 'Stockholm',
  'Kulturhuset Stadsteatern': 'Stockholm',
  Slaktkyrkan: 'Stockholm',
  'Moderna Museet': 'Stockholm',
  Folkoperan: 'Stockholm',
  'Stallet Världens Musik': 'Stockholm',
  Allhelgonakyrkan: 'Stockholm',
  'Reimersholme Hotel': 'Stockholm',
  Vasamuseet: 'Stockholm',
  Scenkonstmuseet: 'Stockholm',
  'Nya Cirkus': 'Stockholm',
  'KFUM Central': 'Stockholm',
  Skansen: 'Stockholm',
  Aspen: 'Stockholm',
  'Bistro Eker': 'Stockholm',
  'Ersta kyrka': 'Stockholm',
  'Savannah, Marabouparken': 'Sundbyberg',
  // Göteborg
  Nefertiti: 'Göteborg',
  'Göteborgs Konserthus': 'Göteborg',
  'Playhouse Valand': 'Göteborg',
  'Stora teatern': 'Göteborg',
  'Musikens Hus': 'Göteborg',
  'World of Volvo': 'Göteborg',
  Monument: 'Göteborg',
  '2Lång': 'Göteborg',
  'Unity Jazz': 'Göteborg',
  'Utopia Jazz': 'Göteborg',
  'Skeppet GBG': 'Göteborg',
  Folkteatern: 'Göteborg',
  'Contrast Public House': 'Göteborg',
  Annedalskyrkan: 'Göteborg',
  Lorensbergsteatern: 'Göteborg',
  Nordstan: 'Göteborg',
  'Jacy’z Hotel & Resort': 'Göteborg',
  // Uppsala
  'Botaniska trädgården': 'Uppsala',
  'Uppsala Konsert & Kongress': 'Uppsala',
  Parksnäckan: 'Uppsala',
  Blackbird: 'Uppsala',
  // Malmö
  'Malmö Live': 'Malmö',
  'Slagthusets Teater': 'Malmö',
  'Plan B': 'Malmö',
  // Lund
  Mejeriet: 'Lund',
  Stadshallen: 'Lund',
  // Sandviken (Bangen Jazz & Blues)
  'Sandvikens kyrka': 'Sandviken',
  Kanalgården: 'Sandviken',
  Musikverket: 'Sandviken',
  Stadsparken: 'Sandviken',
  Teaterbaren: 'Sandviken',
  Jansasscenen: 'Sandviken',
  // Bohuslän Big Band tour stops + others
  Culturum: 'Nyköping',
  Dergårdsteatern: 'Lerum',
  Kulturkvarteret: 'Kristianstad',
  'Kulturhuset Najaden': 'Halmstad',
  'Landskrona teater': 'Landskrona',
  Messingen: 'Upplands Väsby',
  'Scen Messingen': 'Upplands Väsby',
  'Skurups folkhögskola': 'Skurup',
  'Östergötlands museum': 'Linköping',
  'Gävle konserthus': 'Gävle',
  'Vara Konserthus': 'Vara',
  'Vallentuna Teater': 'Vallentuna',
  'Folkets Hus Kallhäll': 'Järfälla',
  'Huddinge Kulturhus hos Folkes': 'Huddinge',
  'Skottvångs Grufva': 'Gnesta',
  'Caféscenen i Spira': 'Jönköping',
  'Birka Folkhögskola': 'Ås',
  'Gustafsbergs Badrestaurang': 'Uddevalla',
  Nynäsgården: 'Nynäshamn',
  'Spritan i Ödåkra': 'Helsingborg',
  // Nortic-sourced venues (jazz clubs, kulturhus and churches across the country)
  'Ale Teater': 'Nödinge',
  'Blå Salongen': 'Hässleholm',
  'Röda Salongen': 'Hässleholm',
  'Cozmoz Arena': 'Borlänge',
  'Folkets Park Borlänge': 'Borlänge',
  'Folkets Hus Ulricehamn': 'Ulricehamn',
  Fjällstugan: 'Jönköping',
  Fredrikskyrkan: 'Karlskrona',
  'Pingstkyrkan Karlskrona': 'Karlskrona',
  'Karlshamns Stadsteater': 'Karlshamn',
  Gummifabriken: 'Värnamo',
  'Hedentorps Plantskola': 'Ängelholm',
  'Konstmuseet Gösta Werner': 'Simrishamn',
  'Mariestads Teater': 'Mariestad',
  'Musikhuset Gävle': 'Gävle',
  'Osbecksgymnasiets aula': 'Laholm',
  'Pesons Lada': 'Dala-Järna',
  Sagateatern: 'Linköping',
  'Skensta Theater': 'Eskilstuna',
  'Smedjan Stjärnsund': 'Stjärnsund',
  Svampen: 'Örebro',
  'The House': 'Halmstad',
  'Wisby Strand': 'Visby',
  Immanuelskyrkan: 'Jönköping',
  'Folkets Park Oskarshamn': 'Oskarshamn',
  'Kulturhuset Hartwig': 'Stockholm',
  Nationalmuseum: 'Stockholm',
  'Hovdala slott': 'Hässleholm',
  'Café Mosaic': 'Västerås',
  Oktoberteatern: 'Södertälje',
  'Biocafé Tellus': 'Stockholm',
  'Debaser Strand': 'Stockholm',
  Fållan: 'Stockholm',
  'Moriska Paviljongen': 'Malmö',
  Inkonst: 'Malmö',
  Lokstallet: 'Skövde',
  Lokstallarna: 'Karlshamn',
  'Kulturhuset Strömmen': 'Kalmar',
  'First Hotel Witt': 'Kalmar',
  'Scandic Winn': 'Karlstad',
  'Restaurang Ester': 'Kungsbacka',
  'Anders Bistro': 'Nordmaling',
  'Studion Umeå Folkets Hus': 'Umeå',
  'Kulturhuset Spira': 'Jönköping',
  'Dunkers kulturhus': 'Helsingborg',
  Bollbrolyckan: 'Helsingborg',
  Kulturbaren: 'Trollhättan',
  Hebeteatern: 'Trollhättan',
  Dynamo: 'Norrköping',
  'Odd Fellow': 'Stockholm',
  'Hjorthagens Kulturhus': 'Stockholm',
  'Spånga Folkan': 'Stockholm',
  'Varbergs Teater': 'Varberg',
  'Teater Halland': 'Varberg',
  'Västerports kök': 'Varberg',
  Kulturkällaren: 'Alvesta',
  'Bageriet Wermland opera': 'Karlstad',
  Basement: 'Karlshamn',
  'The POT/Navet på Piren': 'Karlshamn',
  'Biohuset Mariefred': 'Mariefred',
  'Hotel Öresund': 'Landskrona',
  Kikebokyrkan: 'Oskarshamn',
  'Kvarteret & Co': 'Örebro',
  'Palladium - Folkets Bio': 'Växjö',
  Risingegården: 'Åby',
  // L'Jazz i Ljungskile
  'Uddevalla Folkets Hus': 'Uddevalla',
  'Ljungskile folkhögskola': 'Ljungskile',
  Ljungskilegården: 'Ljungskile',
  // Gotlandsmusiken turnéscener
  'Dalhems Bygdegård': 'Gotland',
  'Östergarns Bygdegård': 'Gotland',
  'Rute Folkets Hus': 'Gotland',
  'Havdhems Bygdegård': 'Gotland',
  'Almedalsbibliotekets Foajé': 'Visby',
  'Slite bibliotek': 'Gotland',
  'Sanda bygdegård': 'Gotland',
  'Vamlingbo bygdegård': 'Gotland',
  'Joda Bar': 'Visby',
  // Stockholm Jazz Festival scener + Tickster (okt 2026)
  Aliasteatern: 'Stockholm',
  Andreaskyrkan: 'Stockholm',
  BAMBi: 'Stockholm',
  'BAS Bandhagen': 'Stockholm',
  'Bishops Arms Gamla Stan': 'Stockholm',
  'Debaser Nova': 'Stockholm',
  'Drottning Silvias Konsertsal': 'Stockholm',
  Engelen: 'Stockholm',
  Fabelbar: 'Stockholm',
  'Forummet på Bacchi Syre': 'Stockholm',
  Fotografiska: 'Stockholm',
  Fylkingen: 'Stockholm',
  'ABF-huset': 'Stockholm',
  'Hagsätra Restaurang & Bar': 'Stockholm',
  Haymarket: 'Stockholm',
  'Hornstulls bokhandel': 'Stockholm',
  'Hotel Birger Jarl': 'Stockholm',
  'Hotel Hellsten': 'Stockholm',
  'Hägerstensåsens Medborgarhus': 'Stockholm',
  'Immanuelskyrkan Stockholm': 'Stockholm',
  'Klättermusens Verkstad': 'Stockholm',
  Krematoriet: 'Stockholm',
  'Kulturhuset Fanfaren': 'Stockholm',
  'Kung Carls Jazzklubb': 'Stockholm',
  'Källarbyn': 'Stockholm',
  'Källaren Movitz': 'Stockholm',
  'Musikvalvet Baggen': 'Stockholm',
  Nomad: 'Stockholm',
  'Norska kyrkan i Stockholm': 'Stockholm',
  'Oasen på timmermansgården': 'Stockholm',
  Orionteatern: 'Stockholm',
  'Re:Deco': 'Stockholm',
  'Restaurang Norrport': 'Stockholm',
  'Röda Korset Södermalm': 'Stockholm',
  'Rönnells antikvariat': 'Stockholm',
  Scalateatern: 'Stockholm',
  Skaiv: 'Stockholm',
  'Skeppar Karls Salong': 'Stockholm',
  'Skärholmens kyrka': 'Stockholm',
  'Soho House Stockholm': 'Stockholm',
  'St Eriks jazzbar': 'Stockholm',
  'Sta Clara': 'Stockholm',
  'Stadsmissionen Mariatorget': 'Stockholm',
  Stampen: 'Stockholm',
  'Södra Latin': 'Stockholm',
  'Teater Reflex': 'Stockholm',
  Tegelscenen: 'Stockholm',
  'The Node': 'Stockholm',
  Triangelkyrkan: 'Stockholm',
  Twang: 'Stockholm',
  Dieselverkstaden: 'Nacka',
  'Kulturhuset Älta': 'Nacka',
  'Källtorp Jazz & Sound': 'Nacka',
  'N.A.V. Saltsjöbadens Jazzclub': 'Nacka',
  'Biblioteket i Tyresö Centrum': 'Tyresö',
  'Kulturcentrum Kvarnhjulet': 'Tyresö',
  'Il forno Castello': 'Huddinge',
  'Ekerö kyrka': 'Ekerö',
  Katalin: 'Uppsala',
  Medley: 'Malmö',
  'Forum Örkelljunga': 'Örkelljunga',
  Wasabryggeriet: 'Borlänge',
  'Vår Lokal Folkets Hus Gnesta': 'Gnesta',
  Storsjöteatern: 'Östersund',
  // Wermland Big Band turné (nov 2026)
  'Strömstad Gymnasium Aula': 'Strömstad',
  'Västra Fågelviks kyrka': 'Västra Fågelvik',
  'Hällefors Folkets Hus': 'Hällefors',
  'Musikpalatset Karlskoga': 'Karlskoga',
  'Svea Biograf Arvika': 'Arvika',
  'Munkfors Kongress': 'Munkfors',
  'Kulturhuset KilArena': 'Kil',
  // Övriga (Nortic)
  'Allerum kyrka': 'Helsingborg',
  'Folkets Hus Älmhult': 'Älmhult',
  'Galleri Panncentralen': 'Gustavsberg',
  'Gamla Teatern': 'Östersund',
  'Höganäs Bryggeri': 'Höganäs',
  'Konsertsalen Gislaved': 'Gislaved',
  Kristinateatern: 'Sigtuna',
  'Kulturhuset tio14': 'Sandviken',
  'Mjällby kyrka': 'Sölvesborg',
  'Orsa Missionskyrka': 'Orsa',
  'Palladium Malmö': 'Malmö',
  'Pingstkyrkan Falköping': 'Falköping',
  'Pingstkyrkan Lidköping': 'Lidköping',
  'Quality Hotel Grand': 'Falun',
  'Skillinge Teater': 'Skillinge',
  'Kulturhuset Oskarshamn': 'Oskarshamn',
  Tivolihuset: 'Höganäs',
  Lillsjön: 'Tranemo',
  'Hotel Alfred Nobel': 'Karlskoga',
  'Skurups Folkets Park': 'Skurup',
  'Munken Hotell': 'Mönsterås',
  'Kollektivet Livet': 'Stockholm',
  'Kulturhuset Bollnäs': 'Bollnäs',
  'Kafé de luxe': 'Växjö',
  'Broken Dreams Auditorium': 'Borlänge',
  'Lunds Stadsteater': 'Lund',
  'Anatolia Grill': 'Skene',
  'Forum Oskarshamn': 'Oskarshamn',
  'Söderhamns Teater': 'Söderhamn',
  'Folkets Hus Motala': 'Motala',
  'Jönköping Teater': 'Jönköping',
  'Råda Rum': 'Mölnlycke',
  Biografbaren: 'Eskilstuna',
  'Solna Folkets Hus': 'Solna',
  'Heby Folkets hus': 'Heby',
  Redbergskyrkan: 'Göteborg',
  'Sofia Albertina kyrka': 'Landskrona',
  'Teatern – Kulturcentrum': 'Sandviken',
  'Västerås Konserthus': 'Västerås',
  'Oscarsgymnasiets konsertsal': 'Oskarshamn',
  'Bryggaren Kulturscen': 'Västervik',
  'Cafe Ray': 'Helsingborg',
  'Kulturhuset Fregatten': 'Stenungsund',
  // Festivals used as venue
  'Ystad Sweden Jazz Festival': 'Ystad',
  'Umeå Jazzfestival': 'Umeå',
  'Arild Jazzfestival': 'Arild',
  Hällevik: 'Sölvesborg',
};

/** City for a venue, or '' if the venue isn't mapped. */
export function cityForVenue(venue: string): string {
  return VENUE_CITY[venue] ?? '';
}

/** Distinct cities across the given concerts, alphabetically. */
export function uniqueCities(concerts: Concert[]): string[] {
  return [
    ...new Set(concerts.map((c) => cityForVenue(c.data.venue)).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, 'sv'));
}

/** Distinct festival names (concerts without a festival are ignored), alphabetically. */
export function uniqueFestivals(concerts: Concert[]): string[] {
  return [...new Set(concerts.map((c) => c.data.festival).filter((f): f is string => !!f))].sort(
    (a, b) => a.localeCompare(b, 'sv')
  );
}

export interface ConcertGroup {
  /** YYYY-MM-DD key */
  key: string;
  /** Display heading, e.g. "Onsdag 3 juni 2026" */
  label: string;
  concerts: Concert[];
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Group concerts by calendar day. Input order is preserved, so pass an
 * already-sorted list (ascending for upcoming, descending for past).
 */
export function groupByDate(concerts: Concert[]): ConcertGroup[] {
  const map = new Map<string, Concert[]>();
  for (const c of concerts) {
    const key = dateKey(c.data.date);
    (map.get(key) ?? map.set(key, []).get(key)!).push(c);
  }
  return [...map.entries()].map(([key, items]) => ({
    key,
    label: capitalize(
      formatDate(items[0].data.date, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    ),
    concerts: items,
  }));
}

/** Format a concert date in Swedish locale. */
export function formatDate(
  date: Date,
  opts: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }
): string {
  return date.toLocaleDateString('sv-SE', opts);
}
