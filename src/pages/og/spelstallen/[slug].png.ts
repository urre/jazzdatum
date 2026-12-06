import type { APIRoute, GetStaticPaths } from 'astro';
import { cityForVenue, getUpcomingConcerts, uniqueVenues, venueSlug } from '../../../lib/concerts';
import { venueColor } from '../../../lib/venueColor';
import { venueOgImage } from '../../../lib/og';

// One sharing image per venue page (/spelstallen/<slug>). Name and city only,
// so the image never goes out of date.
export const getStaticPaths = (async () => {
  const upcoming = await getUpcomingConcerts();
  return uniqueVenues(upcoming).map((venue) => ({ params: { slug: venueSlug(venue) }, props: { venue } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { venue } = props as { venue: string };
  const png = await venueOgImage({ venue, city: cityForVenue(venue), color: venueColor(venue) });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
