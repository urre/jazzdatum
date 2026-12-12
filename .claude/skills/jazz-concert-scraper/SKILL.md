---
name: jazz-concert-scraper
description: >-
  Collect upcoming jazz concerts from Swedish venue websites (Glenn Miller Café,
  Nefertiti, Fasching, Konserthuset, Svensk Jazz, Vara Konserthus, Digga
  Göteborg, World of Volvo) and save them as MDX content for jazzkonserter.se. Use when the user
  asks to scrape, collect, fetch, or update jazz concerts / concert dates, or
  to add concerts to jazzkonserter.se. Triggers: "scrape concerts", "update
  concerts", "fetch jazz dates", "collect concert data", "check for new jazz
  concerts".
allowed-tools: WebFetch, WebSearch, Read, Write, Glob, Bash
---

# Jazz Concert Scraper

Fetch upcoming jazz concerts from Swedish venues and write them as validated MDX
files into `jazzkonserter.se/src/content/concerts/`. A deterministic helper script
(`scripts/add-concerts.mjs`) does the slugging, frontmatter formatting, schema
validation, and deduplication — your job is to **fetch and extract structured
data**, then hand it to the script.

## Start here: `npm run scrape` (no tokens)

Most sources are scraped by plain Node scripts in `scripts/scrape/` — **run
that first and never re-fetch those sources by hand.** It fetches Nortic (incl.
Fasching), Svensk Jazz, Tickster, Nefertiti, Unity Jazz, Glenn Miller Café,
Stampen, Kulturhuset Stadsteatern, Västmanlandsmusiken and goteborg.com
in ~10 s, drops everything already on the site (fuzzy, cross-source), opens
detail pages only for new Tickster rows, and writes `scripts/scrape/out/`:

| File | What to do |
|---|---|
| `new.json` | Clean, new concerts. Skim the titles; import with `npm run scrape -- --write` (or `add-concerts.mjs --file`). |
| `review.json` | New rows that need judgement — each has a `review` reason: name a Glenn Miller act from its lineup, decide whether a Fasching night is jazz, split a venue-less Nortic tour (Gotlandsmusiken), confirm a possible duplicate. Fix the good ones up and import them with `add-concerts.mjs`; then run `npm run scrape:ignore` so the rejected rest never comes back. |
| `report.json` | Per-source counts. A source marked `✖`/`⚠` (error, 0 rows, or a sharp drop) means its parser in `scripts/scrape/sources/` needs fixing — fix the parser rather than scraping that source by hand. Also lists venues missing from `VENUE_CITY` in `src/lib/concerts.ts` (with the source's city) — add them. |
| `skipped.json` | Rows dropped as non-jazz / not a concert. Glance only if something seems missing. |

Only the sources the report lists as **manual** (Utopia Jazz, Konserthuset,
World of Volvo, GSO/Malmö Live/Vara/Playhouse, the seasonal festivals) still
need the per-venue workflow below. When you script one of them, add a module
under `scripts/scrape/sources/` (export `name`, `label`, `scrape({ today })`,
optionally `enrich(row)`), register it in `scripts/scrape/index.mjs`, and
remove it from `MANUAL_SOURCES` in `scripts/scrape/venues.mjs`.

## Target project

```
/Users/urbansanden/projects/Current/jazzkonserter.se/src/content/concerts/
```

This is the helper script's default `--content-dir`. Override with
`--content-dir <path>` if the project lives elsewhere.

## Venues

| # | Venue | URL | Notes |
|---|-------|-----|-------|
| 1 | Glenn Miller Café | https://www.glennmillercafe.se/konserter | Mostly static HTML; weekly listings |
| 2 | Nefertiti | https://www.nefertiti.se/ | The homepage server-renders the **whole** upcoming list (~50 `<article class="spajder-post">` blocks under "Kommande konserter"), so `curl` the front page and parse it — `/konserter/` is empty and the `nefertiti_event` post type is not exposed over REST. Each block gives title, `timestamp heading` (weekday + day + month, **no year**), a genre `<span>`, a hover-info blurb and a `secure.tickster.com` ticket link. No start times — existing entries omit `time`. Non-jazz nights (rock/pop/hiphop/indie) are in the repo too, tagged with their own genre |
| 3 | Fasching | https://www.fasching.se/en/calendar/ | English calendar. The page has real content but **only server-renders the next ~2 events** in a carousel — the rest of the calendar is fetched client-side from `prod.fasching.se/api/events`, which is their staff platform and returns 401 without a token. The sitemap has no event post type, so there are no per-event pages either. Get the full program from the Nortic API instead (#21). Partial fallback: the `/samling/*` collection pages (listed in `wp-sitemap-taxonomies-samling-1.xml`) link events as `/slug/#YYYY-MM-DDTHH-MM` |
| 4 | Konserthuset – Blue House Jazz | https://www.konserthuset.se/program-och-biljetter/konsertserier/blue-house-jazz/ | Filter to the Blue House series. Full calendar: GET /program-och-biljetter/kalender/ for the session cookie, then POST `/CalendarSlideBlock/LoadMore/` with the calendar page GUID `7734c4c5-5c58-4872-a98b-6b5501531aca` and skip/take paging (series-page GUIDs return 400) |
| 5 | Svensk Jazz | https://svenskjazz.se/konserter/ | **Second-highest-yield source (~240 events).** National listings across many towns. Paginate `/konserter/page/N/` until a page has no `class="sjz_event_post"` (14 pages in Sep 2026, 9 by late Oct; 18 per page). Each `<a class="sjz_event_post">` block has `sjz_event_post_start_date` (day + 3-letter month, **no year**), `sjz_event_post_location` (`Stad, Venue kl HH:MM`), an `<h4>` title, a description and an organiser. The `event` post type is in the REST API but its ACF fields are not, so REST is useless — scrape the listing HTML. Titles are often ALL CAPS; title-case them. Heavy overlap with Nortic and the venue sites, so fuzzy dedup on artist matters |
| 6 | Konserthuset – Jazz | https://www.konserthuset.se/om-oss/var-verksamhet/jazz-i-konserthuset/ | Overlaps #4; dedup handles repeats |
| 7 | Vara Konserthus | https://www.varakonserthus.se/evenemang/jazz-och-storband/ | Jazz & storband (big band) |
| 8 | Digga Göteborg | https://digga.se/app/goteborg/konsert/jazz | Single-page app — heavily JS-rendered, returns nothing |
| 9 | Unity Jazz | https://www.unityjazz.se/program | Göteborg club; event links are relative paths |
| 10 | Playhouse Valand | https://playhouse.nu/program/ | Göteborg; has prices + per-event ticket links |
| 11 | Ystad Sweden Jazz Festival | https://ystadjazz.se/biljetter/ | Use the **/biljetter/** page for dates; landing page lists artists only. Many stages — attribute `venue: "Ystad Sweden Jazz Festival"`, put the stage in the description |
| 12 | Umeå Jazzfestival | https://umeajazzfestival.se/program | Stages (Idun/Studion/Äpplet) → put in description, `venue: "Umeå Jazzfestival"` |
| 13 | Stockholm Jazz | https://stockholmjazz.se/program | Festival (Oct). **JS-rendered**, program ItemList JSON-LD caps at 50. Get the full list from **/sitemap.xml** (filter `/program/<slug>-2026-10-DD`, drop `/en/` and `/program/kombo-` combo-ticket aggregates), then fetch each event page's JSON-LD `Event` for scene (`location.name`), date/time (`startDate`), and description (a ~160-char meta, no price). **Attribute `venue` to the real scene** (Fasching, Kulturhuset Stadsteatern, Nalen, …) so festival shows dedup against the Fasching source; note the festival in the body. Add new scenes to the `VENUE_CITY` map in `src/lib/concerts.ts` |
| 14 | Göteborgs Symfoniker (GSO) | https://www.gso.se/program/konserter/?concert_genre%5B0%5D=13 | Program filtered to jazz (genre 13). Venue: "Göteborgs Konserthus". The /gsoplay/ page lacks dates — use this one |
| 15 | Malmö Live | https://malmolive.se/kommande-jazz-pa-malmo-live-konserthus | Stage (Kuben/Konsertsalen) → description, `venue: "Malmö Live"`; has prices + ticket links |
| 16 | Tickster (jazz-taggade) | https://www.tickster.com/se/sv/events/tagged/jazz | National platform — `?skip=0&take=100` returns the whole tag list in one request (HTML only, no JSON-LD). many cities/venues. Use the event's real venue; **may overlap other sources, so dedup matters**. Often no times/prices |
| 18 | Bangen Jazz & Blues | https://bangen.se/ | Festival in **Sandviken** (late June). Static HTML — the full program is in the homepage body (no JSON-LD). Multi-stage (Sandvikens kyrka, Kanalgården, Musikverket, Jansasscenen, Stadsparken, Teaterbaren): attribute `venue` to the stage, set `festival: "Bangen Jazz & Blues"`, ticketUrl → the TicketCo festival page. Add stages to the `VENUE_CITY` map in `src/lib/concerts.ts` (Sandviken) |
| 17 | Utopia Jazz | https://billetto.se/users/utopia-jazz | Göteborg club (Karl Johansgatan 6) — **Göteborg, not Stockholm**. **JS-rendered** Billetto profile: WebFetch and `curl` return nothing, and the `/e/…-biljetter-<id>` event pages 403 on `curl` and carry **no** `Event` JSON-LD anyway. Open the profile in the browser MCP and run one `javascript_tool` loop that scrapes each card, clicks the "Nästa" button and repeats (~4 pages); the card text holds `D mon. HH:MM`, the title and the venue. Dates carry no year. `venue: "Utopia Jazz"`, `venueUrl: https://utopiajazz.com`, ticket URL `https://billetto.se/e/<slug>`. utopiajazz.com itself is usually months stale |
| 19 | Jazz på Skansen | https://www.skansen.se/se-och-gora/konsert-dans/jazz-pa-skansen/ | Aug–Sep series on **Sollidenscenen**, Stockholm. `venue: "Skansen"`, price "Ingår i entrén", ticketUrl → each event page. Add to city map (Stockholm) |
| 20 | L'Jazz i Ljungskile | https://www.ljazz.se/ | **Ljungskile** (not Linköping) — annual Sommarjazzveckan, last week of July at Gustafsbergs Badrestaurang, Uddevalla, plus an autumn club series in rotating halls (Uddevalla Folkets Hus, Ljungskile folkhögskola Grundtvig-/Västkustsalen, Ljungskilegården). Static HTML; no prices, tickets via biljett@ljazz.se. Site is often stale; confirm the year against weekday names before importing |
| 21 | Nortic | https://www.nortic.se/ | National ticket platform — **the single highest-yield source**. Both the old and new sites are JS-rendered, but the search API is open: see "Nortic API" below. Covers Fasching's full calendar plus small jazz clubs (Gävle JazzClub, Jazzklubb Nordost, Jazzklubben Hässleholm, Borlänge Jazzklubb) that have no scrapeable site of their own |
| 22 | Katrineholm Jazz- och Bluesfestival | https://www.katrineholmjazz.se/ | One-day festival at **Stora Djulö Herrgård, Katrineholm**, late July (2026 edition was 25 July). Static HTML, program is a time→artist table on the homepage; no prices or ticket links. `venue: "Stora Djulö Herrgård"`, `festival: "Katrineholm Jazz- och Bluesfestival"`. Next year's program appears in spring — re-check then |
| 23 | Gotlandsmusiken | https://www.gotlandsmusiken.se/ | Gotland's regional music institution. Not a listings source in its own right, but the **only place the venues of its multi-date tours appear** — Nortic sells such tours as one event with `venue: null` and `nr_of_shows: 5`. When a Nortic row has no venue and `organizer_name: "Gotlandsmusiken"`, look the tour up here and split it into one concert per stop (bygdegårdar across Gotland → city `Gotland`) |
| 24 | World of Volvo | https://www.worldofvolvo.com/sv/event/ | Göteborg (Ceno Brasserie). **Restructured Dec 2026:** `/sv/live/` redirects to `/sv/event/`, the old event pages 404 and the sitemap no longer lists them. The listing loads from `POST https://www.worldofvolvo.com/api/events/find/` with JSON body `{"take":200,"skip":0}` — filter that for concerts. The weekly free **Thursday Jazz** (Thursdays 19:00, Ceno Brasserie, `price: "Fri entré"`) was not scheduled in Dec 2026; if it returns, don't use the 149 kr exhibition-add-on tickster links as `ticketUrl`. Ticketed concerts carry a real `tickster.worldofvolvo.com` link |
| 25 | goteborg.com | https://www.goteborg.com/evenemang | The city's event calendar, **scripted** (`goteborg`). Open WordPress REST at `https://cms.goteborg.com/wp-json/wp/v2/events?search=jazz&lang=sv&per_page=100`; `information.dates[].start`, `information.place.title`, `information.contact.tickets`. The only feed for Folkteatern, Stora Teatern, Musikens Hus and Contrast Public House. The search also matches body text, so rows without a jazz word in title/excerpt go to review |
| 26 | Stampen | https://www.stampen.se/program/ | Gamla Stan, **scripted** (`stampen`). REST `/wp-json/wp/v2/mec-events` has no dates, so each recent event page's Event JSON-LD gives `startDate`. Program runs only ~2 weeks ahead — weekly runs matter. Mostly blues/funk/rockabilly; only jazz nights are kept (the rest land in skipped.json) |
| 27 | Kulturhuset Stadsteatern | https://kulturhusetstadsteatern.se/ | **Scripted** (`kulturhuset`). `/sitemap.xml` → `/konserter/*` pages (~40), each with Event JSON-LD (start time, stage, AggregateOffer price, ticket link). Jazz in the title → ready; jazz only in the description → review |
| 28 | Västmanlandsmusiken | https://vastmanlandsmusiken.se/ | Västerås Konserthus, **scripted** (`vastmanland`). REST `/wp-json/wp/v2/event?genre=246` (Jazz) has no dates; each page has `tisdag \| 26/1 \| 2027 \| 19:00 \| – 20:45 \| Venue, Stage \| Pris: …` blocks. Västerås Jazzfestival (early April) shares one package ticket URL across days |

## Nortic API

`nortic.se` renders everything client-side, so WebFetch returns empty shells. The
Nuxt frontend talks to an open search API — use it directly:

```
https://tvw5qfkstj.execute-api.eu-north-1.amazonaws.com/prod/search-event?search=<term>&offset=<n>
```

- 25 events per page; bump `offset` by 25 until a short page comes back.
- `search` matches event name, city **and organizer** — `search=fasching` returns
  Fasching's entire calendar (~100 events), which is the only reliable way to get it.
- Useful terms: `fasching`, `jazz`, `jazzklubb`, `jazzfestival`, `storband`, `big band`.
  Dedupe by `id` across terms.
- Fields: `id`, `name`, `first_date`/`last_date` (`YYYY-MM-DD HH:MM:SS`), `venue`,
  `city`, `nr_of_shows`, `organizer_name`, `event_category`, `short_information`,
  `information` (HTML with ISO-8859-1 entities — strip tags and decode `&auml;` etc.).
- No price field. `ticketUrl` → `https://www.nortic.se/ticket/event/<id>`.
- The results only include on-sale events, but still filter `first_date >= today`.
- Broad terms pull in a lot of non-jazz (`band`/`swing` match cinema and dance
  listings). Curate by hand against `name`/`short_information`; don't bulk-import.
- Skip `Kombo:`/`Kombobiljett` rows — they're combo tickets for two concerts that
  are also listed individually.
- For `nr_of_shows > 1` use `first_date` and mention the run in the body.

## Workflow

### 1. Fetch each venue (manual sources only)

For sources `npm run scrape` doesn't cover, use **WebFetch** with a focused prompt, e.g.:

> "List every upcoming concert on this page. For each, give the artist/band
> name, event title, date (with year), start time, ticket price, a short
> description, and the ticket link."

Fetch venues one at a time. If a page fails, note it and continue with the rest.

### 2. Extract structured data

Build a JSON **array** of concert objects. Required: `title`, `artist`,
`venue`, `date`. The rest are optional.

```json
[
  {
    "title": "Bobo Stenson Trio",
    "artist": "Bobo Stenson Trio",
    "venue": "Fasching",
    "venueUrl": "https://www.fasching.se",
    "date": "2026-07-15",
    "time": "20:00",
    "price": "350 kr",
    "description": "An evening of Nordic jazz.",
    "genre": ["jazz", "nordic jazz"],
    "ticketUrl": "https://www.fasching.se/tickets/...",
    "sourceUrl": "https://www.fasching.se/en/calendar/",
    "body": "Optional longer markdown description for the concert page."
  }
]
```

Normalization rules:
- **Date** → `YYYY-MM-DD`. Swedish month names: jan, feb, mar(s), apr, maj, jun(i),
  jul(i), aug, sep, okt, nov, dec. If a listing omits the year, infer it: a month
  earlier than the current month belongs to **next** year.
- **Time** → `HH:MM` (24-hour). Drop "kl." prefixes.
- **Price** → keep the source string (e.g. `"250 kr"`, `"Fri entré"`).
- **genre** → always include `"jazz"`; add specifics (`"big band"`, `"vocal jazz"`,
  `"nordic jazz"`, `"latin jazz"`, `"free jazz"`) when the listing makes them clear.
- Only include **upcoming** concerts (today or later) unless the user asks for archives.

### 3. Write the MDX files

Pipe the JSON to the helper script. Save the array to a temp file first (cleaner
than a giant `--json` arg). Run from the repo root:

```bash
node .claude/skills/jazz-concert-scraper/scripts/add-concerts.mjs --file /tmp/concerts.json
```

The script defaults to this repo's `src/content/concerts/` (resolved relative to
the script), so no path config is needed when run from the project.

Other invocations:
- `--dry-run` — preview what would be written without touching disk.
- `--update` — overwrite existing matching files (use when refreshing details).
- `--content-dir <path>` — target a different project location.
- Pipe via stdin: `echo '[...]' | node .claude/skills/jazz-concert-scraper/scripts/add-concerts.mjs`

The script prints a JSON summary (`created`, `updated`, `skipped`, `errors`) to
stdout and a one-line tally to stderr.

### 4. Deduplication (automatic)

The script skips a concert when a file with the same **venue + artist + date**
already exists — it scans existing frontmatter, so it catches duplicates even if
filenames differ or the same concert appears on two venue pages (e.g. #4 vs #6).
Pass `--update` to refresh rather than skip.

### 5. Report

Summarize for the user: concerts found per venue, new vs. updated vs. skipped,
and any venues that failed to load or rows the script rejected (in `errors`).

## JS-heavy sites (Fasching, Digga, Utopia Jazz)

These render listings client-side, so WebFetch may return little or stale
content. If a fetch comes back empty or obviously incomplete:
1. Try the printable / RSS / sitemap variant if one exists.
2. Use **WebSearch** for `"<venue>" jazz konsert <month> <year>` to recover
   dates, then confirm details against the venue page.
3. If a venue still can't be parsed, report it as failed rather than inventing
   data. **Never fabricate concerts, dates, or prices.**

## Schema reference

Files validate against `jazzkonserter.se/src/content.config.ts`:

| Field | Type | Required |
|-------|------|----------|
| title | string | ✅ |
| artist | string | ✅ |
| venue | string | ✅ |
| date | date (YYYY-MM-DD) | ✅ |
| venueUrl | url | optional |
| time | string (HH:MM) | optional |
| price | string | optional |
| description | string | optional |
| genre | string[] | optional (defaults to `["jazz"]`) |
| image | string | optional |
| ticketUrl | url | optional |
| sourceUrl | url | optional |

> ⚠️ `venueUrl`, `ticketUrl`, `sourceUrl`, and `image` are validated as URLs.
> Omit them rather than passing a non-URL placeholder, or the build will fail.

## Filename convention

`{venue-slug}-{artist-slug}-{date}.mdx` — generated automatically (lowercase,
Swedish characters transliterated: å/ä→a, ö→o, é→e). Example:
`fasching-bobo-stenson-trio-2026-07-15.mdx`.

## Verify

After writing, optionally confirm the site still builds:

```bash
cd /Users/urbansanden/projects/Current/jazzkonserter.se && npm run build
```

## Recommended cadence

Weekly. Re-running is safe — duplicates are skipped automatically.
