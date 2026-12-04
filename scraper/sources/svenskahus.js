import { getText, listing, isMalmo, clean } from '../lib.js';

// Svenska hus: Next.js-sida; hela listan finns i __NEXT_DATA__ under
// props.pageProps.data.data.children (ett objekt per bostad med address, city, areaName,
// rooms, size, cost, moveInDate, floor, externalUrl, lat/lng).
// Obs: Arlöv (Burlövs kommun) räknas inte som Malmö.
const URL = 'https://www.svenskahus.se/bostader/lediga-bostader';

const titleCase = (s) => clean(s).toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

export default {
  id: 'svenskahus',
  name: 'Svenska hus',
  url: URL,
  async fetch() {
    const html = await getText(URL);
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) throw new Error('svenskahus: __NEXT_DATA__ saknas – sidans struktur har ändrats');
    const data = JSON.parse(m[1])?.props?.pageProps?.data?.data;
    const children = data?.children;
    if (!Array.isArray(children)) throw new Error('svenskahus: hittar inte props.pageProps.data.data.children');

    return children.map((o) => {
      const city = titleCase(o.city);
      const area = clean(o.areaName);
      const malmo = isMalmo(city);
      const desc = `${o.description || ''} ${o.planningDescription || ''}`;
      const kind = /studentlägenhet|studentbostad/i.test(desc) ? 'student'
        : /seniorboende|seniorlägenhet|\b55\s*\+/i.test(desc) ? 'senior'
          : /ungdomslägenhet|ungdomsbostad/i.test(desc) ? 'ungdom' : undefined;
      return listing('svenskahus', {
        id: o.id || o.slug,
        address: o.address,
        area: area || null,
        city: malmo ? 'Malmö' : city,
        rooms: o.rooms,
        size: o.size,
        rent: o.cost,
        floor: o.floor == null ? null : String(o.floor),
        moveIn: o.moveInDate || o.avalible,
        kind,
        title: o.address,
        url: o.externalUrl || (o.id ? `https://kundservice.svenskahus.se/ledigt/detalj/id/${o.id}` : URL),
        image: o.image || o.images?.[0]?.url || null,
        lat: typeof o.lat === 'number' ? o.lat : null,
        lng: typeof o.lng === 'number' ? o.lng : null,
      });
    });
  },
};
