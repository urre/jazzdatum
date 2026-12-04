// Build-time Open Graph images (1200×630 PNG), rendered with satori → resvg.
// Concert pages get one each in the venue's colour; other pages share a default.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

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

/** The favicon's "J" mark. */
const mark = (color: string, size: number) => ({
  type: 'svg',
  props: {
    width: size,
    height: size,
    viewBox: '0 0 512 512',
    children: {
      type: 'path',
      props: {
        d: 'M344 120 V285 a90 90 0 0 1 -180 0',
        fill: 'none',
        stroke: color,
        'stroke-width': 72,
        'stroke-linecap': 'round',
      },
    },
  },
});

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

/** Shrink long artist names so they fit in at most three lines. */
function artistSize(name: string): number {
  const n = name.length;
  if (n <= 14) return 104;
  if (n <= 24) return 88;
  if (n <= 40) return 72;
  if (n <= 60) return 60;
  return 50;
}

/** Cut at a word boundary with an ellipsis. */
const clamp = (s: string, max: number) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,&–-]+$/, '')}…`;
};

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
  const muted = c.textColor === '#ffffff' ? 'rgba(255,255,255,0.78)' : 'rgba(31,26,46,0.72)';

  return render(
    h(
      'div',
      {
        width: OG_WIDTH - 144, // satori is content-box: subtract the padding
        height: OG_HEIGHT - 128,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 72px',
        background: c.color,
        backgroundImage: `radial-gradient(circle at 100% 0%, rgba(255,255,255,0.16), transparent 55%)`,
        color: c.textColor,
        fontFamily: 'Inter',
      },
      h(
        'div',
        { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
        brand(c.textColor),
        h(
          'div',
          {
            display: 'flex',
            fontSize: 24,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 2,
            padding: '10px 22px',
            borderRadius: 999,
            border: `2px solid ${muted}`,
            color: c.textColor,
          },
          'Konsert'
        )
      ),
      h(
        'div',
        { display: 'flex', flexDirection: 'column', gap: 18 },
        h(
          'div',
          { display: 'flex', fontSize: 34, fontWeight: 700, color: muted },
          when
        ),
        h(
          'div',
          {
            display: 'flex',
            fontSize: artistSize(artist),
            fontWeight: 800,
            lineHeight: 1.04,
            letterSpacing: -2,
          },
          artist
        ),
        ...(c.title && c.title !== c.artist
          ? [h('div', { display: 'flex', fontSize: 32, color: muted }, clamp(c.title, 70))]
          : [])
      ),
      h(
        'div',
        { display: 'flex', alignItems: 'center', gap: 14, fontSize: 36, fontWeight: 700 },
        {
          type: 'svg',
          props: {
            width: 36,
            height: 36,
            viewBox: '0 0 24 24',
            children: {
              type: 'path',
              props: {
                d: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Zm0-9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z',
                fill: c.textColor,
              },
            },
          },
        },
        clamp(where, 60)
      )
    )
  );
}

/** Default image for the start page, Kontakt, 404 and anything without its own. */
export function defaultOgImage(): Promise<Buffer> {
  return render(
    h(
      'div',
      {
        width: OG_WIDTH - 144, // satori is content-box: subtract the padding
        height: OG_HEIGHT - 128,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 72px',
        background: '#ffffff',
        color: '#1f1a2e',
        fontFamily: 'Inter',
      },
      brand('#1f1a2e'),
      h(
        'div',
        { display: 'flex', flexDirection: 'column', gap: 22, marginBottom: 40 },
        h(
          'div',
          { display: 'flex', fontSize: 92, fontWeight: 800, lineHeight: 1.02, letterSpacing: -3, whiteSpace: 'nowrap' },
          'Jazzkonserter i Sverige'
        )
      )
    )
  );
}
