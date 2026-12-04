import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { cityForVenue, formatDate } from '../../lib/concerts';
import { venueColor, venueTextColor } from '../../lib/venueColor';
import { concertOgImage } from '../../lib/og';

export const getStaticPaths = (async () => {
  const concerts = await getCollection('concerts');
  return concerts.map((concert) => ({ params: { slug: concert.id }, props: { concert } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { data } = props.concert;
  const color = venueColor(data.venue);
  const png = await concertOgImage({
    artist: data.artist,
    title: data.title,
    venue: data.venue,
    city: cityForVenue(data.venue),
    date: formatDate(data.date),
    time: data.time,
    color,
    textColor: venueTextColor(color),
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
