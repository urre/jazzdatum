// Build-time Open Graph images (1200×630 PNG), rendered with satori → resvg.
// Concert pages get one each in the venue's colour; other pages share a default.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
const PAD_X = 72;
const PAD_Y = 64;

const require = createRequire(import.meta.url);
const fontFile = (name: string) =>
  readFile(require.resolve(`@fontsource/inter/files/inter-${name}-normal.woff`));

type Font = { name: string; data: Buffer; weight: 400 | 700 | 800; style: 'normal' };
let fontsPromise: Promise<Font[]> | undefined;
function fonts(): Promise<Font[]> {
  fontsPromise ??= Promise.all(
    (['latin', 'latin-ext'] as const).flatMap((subset) =>
      ([400, 700, 800] as const).map(async (weight) => ({
        name: 'Inter',
        data: await fontFile(`${subset}-${weight}`),
        weight,
        style: 'normal' as const,
      }))
    )
  );
  return fontsPromise;
}

// Minimal hyperscript so templates stay readable without JSX in a .ts file.
type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: unknown[]): Node => ({
  type,
  props: { style, children: children.length === 1 ? children[0] : children },
});
/** Inline SVG markup as an <img>, so resvg gets full SVG (defs, gradients). */
const svgImg = (markup: string, width: number, height: number, style: Record<string, unknown> = {}) => ({
  type: 'img',
  props: {
    src: `data:image/svg+xml;base64,${Buffer.from(markup).toString('base64')}`,
    width,
    height,
    style,
  },
});

// ---- Colour helpers ----
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c: number[]) => `#${c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};
const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${a})`;

/** The favicon's "J" mark. */
const mark = (color: string, size: number) =>
  svgImg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M344 120 V285 a90 90 0 0 1 -180 0" fill="none" stroke="${color}" stroke-width="72" stroke-linecap="round"/></svg>`,
    size,
    size
  );

const brand = (color: string) =>
  h(
    'div',
    { display: 'flex', alignItems: 'center', gap: 14, fontSize: 30, fontWeight: 700, color },
    mark(color, 44),
    'jazzkonserter.se'
  );

async function render(tree: Node): Promise<Buffer> {
  const svg = await satori(tree as never, { width: OG_WIDTH, height: OG_HEIGHT, fonts: await fonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: OG_WIDTH } }).render().asPng();
}

/** Root frame. satori is content-box, so subtract the padding from the size. */
const frame = (style: Record<string, unknown>, ...children: unknown[]) =>
  h(
    'div',
    {
      position: 'relative',
      width: OG_WIDTH - PAD_X * 2,
      height: OG_HEIGHT - PAD_Y * 2,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: `${PAD_Y}px ${PAD_X}px`,
      fontFamily: 'Inter',
      color: '#ffffff',
      overflow: 'hidden',
      ...style,
    },
    ...children
  );

/** Shrink long artist names so they fit in about three lines. */
function artistSize(name: string): number {
  const n = name.length;
  if (n <= 16) return 104;
  if (n <= 26) return 92;
  if (n <= 40) return 76;
  if (n <= 60) return 62;
  return 52;
}

/** Cut at a word boundary with an ellipsis. */
const clamp = (s: string, max: number) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,&–-]+$/, '')}…`;
};

const pin = (color: string) =>
  svgImg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Zm0-9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" fill="${color}"/></svg>`,
    34,
    34
  );

export interface ConcertOg {
  artist: string;
  title?: string;
  venue: string;
  city: string;
  date: string; // already formatted, e.g. "lördag 12 december 2026"
  time?: string;
  color: string; // venue colour
  textColor: string;
}

export function concertOgImage(c: ConcertOg): Promise<Buffer> {
  const artist = clamp(c.artist, 100);
  const date = c.date.charAt(0).toUpperCase() + c.date.slice(1);
  const when = [date, c.time].filter(Boolean).join(' · ');
  const where = [c.venue, c.city].filter(Boolean).join(', ');
  const deep = mix(c.color, '#0b0910', 0.62);
  const glow = mix(c.color, '#ffffff', 0.28);
  const textW = OG_WIDTH - PAD_X * 2;

  return render(
    frame(
      {
        background: deep,
        backgroundImage: [
          `radial-gradient(circle at 12% 110%, ${rgba(glow, 0.55)} 0%, transparent 55%)`,
          `radial-gradient(circle at 85% 20%, ${rgba(c.color, 0.9)} 0%, transparent 60%)`,
          `linear-gradient(135deg, ${mix(c.color, '#0b0910', 0.25)} 0%, ${deep} 70%)`,
        ].join(', '),
      },
      brand('#ffffff'),
      h(
        'div',
        { display: 'flex', flexDirection: 'column', gap: 16, width: textW },
        h(
          'div',
          {
            display: 'flex',
            alignSelf: 'flex-start',
            fontSize: 26,
            fontWeight: 700,
            color: '#ffffff',
            background: 'rgba(255,255,255,0.14)',
            border: '1px solid rgba(255,255,255,0.28)',
            borderRadius: 999,
            padding: '8px 20px',
          },
          when
        ),
        h(
          'div',
          { display: 'flex', fontSize: artistSize(artist), fontWeight: 800, lineHeight: 1.04, letterSpacing: -2 },
          artist
        ),
        ...(c.title && c.title !== c.artist
          ? [h('div', { display: 'flex', fontSize: 30, color: 'rgba(255,255,255,0.75)' }, clamp(c.title, 80))]
          : [])
      ),
      h(
        'div',
        { display: 'flex', alignItems: 'center', gap: 12, fontSize: 34, fontWeight: 700, width: textW },
        pin(glow),
        clamp(where, 60)
      )
    )
  );
}

export interface VenueOg {
  venue: string;
  city: string;
  color: string;
}

/**
 * Venue pages: name and city only. Nothing time-bound (dates, counts) —
 * shared images get cached by social sites and would quickly go stale.
 */
export function venueOgImage(v: VenueOg): Promise<Buffer> {
  const name = clamp(v.venue, 60);
  const deep = mix(v.color, '#0b0910', 0.62);
  const glow = mix(v.color, '#ffffff', 0.28);
  const textW = OG_WIDTH - PAD_X * 2;

  return render(
    frame(
      {
        background: deep,
        backgroundImage: [
          `radial-gradient(circle at 12% 110%, ${rgba(glow, 0.55)} 0%, transparent 55%)`,
          `radial-gradient(circle at 85% 20%, ${rgba(v.color, 0.9)} 0%, transparent 60%)`,
          `linear-gradient(135deg, ${mix(v.color, '#0b0910', 0.25)} 0%, ${deep} 70%)`,
        ].join(', '),
      },
      brand('#ffffff'),
      h(
        'div',
        { display: 'flex', flexDirection: 'column', gap: 18, width: textW },
        h(
          'div',
          {
            display: 'flex',
            alignSelf: 'flex-start',
            fontSize: 26,
            fontWeight: 700,
            background: 'rgba(255,255,255,0.14)',
            border: '1px solid rgba(255,255,255,0.28)',
            borderRadius: 999,
            padding: '8px 20px',
          },
          'Spelställe'
        ),
        h('div', { display: 'flex', fontSize: artistSize(name), fontWeight: 800, lineHeight: 1.04, letterSpacing: -2 }, name),
        h('div', { display: 'flex', fontSize: 34, color: 'rgba(255,255,255,0.78)' }, 'Alla kommande jazzkonserter')
      ),
      v.city
        ? h('div', { display: 'flex', alignItems: 'center', gap: 12, fontSize: 34, fontWeight: 700, width: textW }, pin(glow), v.city)
        : h('div', { display: 'flex', height: 40 })
    )
  );
}

/** Default image for the start page, Kontakt, 404 and anything without its own. */
export function defaultOgImage(): Promise<Buffer> {
  // The venue palette, blended into a dusky jazz-club gradient.
  return render(
    frame(
      {
        background: '#14101c',
        backgroundImage: [
          'radial-gradient(circle at 0% 100%, rgba(158,79,55,0.85) 0%, transparent 50%)',
          'radial-gradient(circle at 45% 120%, rgba(147,74,99,0.7) 0%, transparent 45%)',
          'radial-gradient(circle at 100% 0%, rgba(31,107,99,0.9) 0%, transparent 55%)',
          'radial-gradient(circle at 60% 10%, rgba(110,74,107,0.75) 0%, transparent 50%)',
          'linear-gradient(160deg, #1d1828 0%, #14101c 100%)',
        ].join(', '),
      },
      brand('#ffffff'),
      h(
        'div',
        { display: 'flex', flexDirection: 'column', gap: 20 },
        h(
          'div',
          { display: 'flex', flexDirection: 'column', fontSize: 100, fontWeight: 800, lineHeight: 1.0, letterSpacing: -3 },
          h('div', { display: 'flex' }, 'Jazzkonserter'),
          h('div', { display: 'flex' }, 'i Sverige')
        ),
        h(
          'div',
          { display: 'flex', fontSize: 38, fontWeight: 400, color: 'rgba(255,255,255,0.82)' },
          'Sveriges bästa konsertsajt för jazz'
        )
      ),
      // Spacer the height of the brand row, so the headline sits centred.
      h('div', { display: 'flex', height: 44 })
    )
  );
}
