import { getHtml, listing, isMalmo, abs, clean } from '../lib.js';

// Vitec Arena (samma plattform som Brinova). Listan är kumulativ: ?page=N visar de (N+1)*12 första.
// CA har lägenheter i Borås, Jönköping, Kalmar, Malmö och Växjö; området är "Malmö - Hermodsdal".
const BASE = 'https://minasidor.cafastigheter.se';
const URL = `${BASE}/ledigt/lagenhet`;
const PER_PAGE = 12;

function parseCards($) {
  return $('[data-cy^="rentalobject-card-"]').map((_, el) => {
    const c = $(el);
    const link = c.find('a[href*="/ledigt/detalj/id/"]').first().attr('href');
    const id = (link || '').split('/id/')[1] || c.attr('data-cy').replace('rentalobject-card-', '');
    const head = c.find('.object-preview-headline-cc');
    // "11 584 kr • 96 m2" (hyra kan saknas för nyproduktion)
    const parts = clean(head.find('.header3-font').map((_, x) => $(x).text()).get().join(' ')).split('•');
    const sizeTxt = parts.find((p) => /m2|m²/i.test(p));
    const rentTxt = parts.find((p) => /kr/i.test(p));
    const rooms = head.find('p').filter((_, p) => /\brum\b/i.test($(p).text())).first().text();
    const loc = clean(c.find('.object-preview-location-cc').text()).replace(/^Område:\s*/i, '');
    const avail = clean(c.find('[data-cy^="rentalobject-tag-available"]').text()).replace(/^Tillgänglig fr\.o\.m\s*/i, '');
    const img = c.find('img').first().attr('src');
    const tags = clean(c.find('.ribbon').text() + ' ' + c.find('.object-tag-cc').text()).toLowerCase();
    let kind;
    if (/student/.test(tags)) kind = 'student';
    else if (/senior|55\+|65\+/.test(tags)) kind = 'senior';
    else if (/ungdom/.test(tags)) kind = 'ungdom';
    return {
      id: clean(id), loc, kind, rooms, moveIn: avail,
      address: clean(head.find('h2').first().text()),
      size: sizeTxt, rent: rentTxt,
      url: abs(link, BASE),
      image: img ? abs(img, BASE) : null,
    };
  }).get();
}

export default {
  id: 'cafastigheter',
  name: 'CA Fastigheter',
  url: URL,
  async fetch() {
    let $ = await getHtml(URL);
    if (!$('[data-cy="list-load-more"], [data-cy^="rentalobject-card-"]').length && !/Träffar/.test($('body').text())) {
      throw new Error('CA Fastigheter: kunde inte tolka listan');
    }
    // "12 / 45 Hämta fler" – hämta allt i ett anrop till.
    const m = clean($('[data-cy="list-load-more"]').text()).match(/(\d+)\s*\/\s*(\d+)/);
    if (m && Number(m[2]) > Number(m[1])) {
      const page = Math.min(Math.ceil(Number(m[2]) / PER_PAGE) - 1, 20);
      $ = await getHtml(`${URL}?page=${page}`);
    }
    const seen = new Set();
    return parseCards($).filter((o) => o.id && !seen.has(o.id) && seen.add(o.id)).map((o) => {
      const [cityTxt, ...rest] = o.loc.split(/\s+-\s+/);
      const area = clean(rest.join(' - '));
      const { loc, ...fields } = o;
      return listing('cafastigheter', {
        ...fields,
        area: area || null,
        city: isMalmo(cityTxt) ? 'Malmö' : clean(cityTxt) || 'Okänd',
      });
    });
  },
};
