import { getHtml, listing, isMalmo, abs, clean } from '../lib.js';

// Vitec Arena. Listan är kumulativ: ?page=N visar de (N+1)*12 första objekten.
const BASE = 'https://minasidor.trianon.se';
const URL = `${BASE}/ledigt/lagenhet`;
const PER_PAGE = 12;

// Orter (som "område") där Trianon har bestånd utanför Malmö.
const NOT_MALMO = /\b(burlöv|arlöv|landskrona|svedala|osby|lund|staffanstorp|trelleborg|vellinge|lomma|eslöv|höör|ystad|skurup|kävlinge|helsingborg)\b/i;
// Malmöområden som lib.isMalmo inte känner till.
const EXTRA_MALMO = /\b(sege park|seved|sofielund|almhög|lindängen|hermodsdal|kroksbäck|holma)\b/i;

// isMalmo matchar delsträngen "ön" (Ön i Limhamn), t.ex. i "Jönköping" – ta bort "ön" inuti ord först.
const malmoText = (t) => isMalmo(clean(t).replace(/(?<=[a-zåäöéü])ön|ön(?=[a-zåäöéü])/gi, ''));

function parseCards($) {
  return $('[data-cy^="rentalobject-card-"]').map((_, el) => {
    const c = $(el);
    const link = c.find('a[href*="/ledigt/detalj/id/"]').first().attr('href');
    const id = (link || '').split('/id/')[1] || c.attr('data-cy').replace('rentalobject-card-', '');
    const head = c.find('.object-preview-headline-cc');
    // "10 317 kr • 70 m2"
    const [rentTxt, sizeTxt] = clean(head.find('.header3-font').map((_, x) => $(x).text()).get().join(' ')).split('•');
    const area = clean(c.find('.object-preview-location-cc').text()).replace(/^Område:\s*/i, '');
    const rooms = head.find('p').filter((_, p) => /\brum\b|\brok\b/i.test($(p).text())).first().text();
    const avail = clean(c.find('[data-cy^="rentalobject-tag-available"]').text()).replace(/^Tillgänglig fr\.o\.m\s*/i, '');
    const img = c.find('img').first().attr('src');
    const tagText = clean(c.find('.ribbon span').text() + ' ' + c.find('.object-tag-cc').text()).toLowerCase();
    let kind;
    if (/student/.test(tagText)) kind = 'student';
    else if (/senior|55\+|65\+/.test(tagText)) kind = 'senior';
    else if (/ungdom/.test(tagText)) kind = 'ungdom';
    return {
      id: clean(id),
      address: clean(head.find('h2').first().text()),
      area,
      rooms: clean(rooms),
      size: clean(sizeTxt),
      rent: clean(rentTxt),
      moveIn: avail,
      kind,
      url: abs(link, BASE),
      image: img ? abs(img, BASE) : null,
    };
  }).get();
}

/** Läser alla objekt med så få anrop som möjligt (listan är kumulativ). */
async function fetchAll() {
  const byId = new Map();
  let $ = await getHtml(URL);
  for (let req = 1; ; req++) {
    const cards = parseCards($);
    const before = byId.size;
    for (const o of cards) if (o.id && !byId.has(o.id)) byId.set(o.id, o);
    // "12 / 25 Hämta fler" – saknas när allt visas.
    const m = clean($('[data-cy="list-load-more"]').text()).match(/(\d+)\s*\/\s*(\d+)/);
    if (!m || byId.size === before || req >= 6) break;
    const total = Number(m[2]);
    if (byId.size >= total) break;
    const page = Math.ceil(total / PER_PAGE) - 1;
    $ = await getHtml(`${URL}?page=${page}`);
  }
  return [...byId.values()];
}

/** Detaljsidan visar "Område: Sege park, Malmö" och våningsplan. */
async function detail(url) {
  const $ = await getHtml(url);
  const txt = clean($('main').text() || $('body').text());
  const city = (txt.match(/Område:\s*[^,]+,\s*([A-Za-zÅÄÖåäöéü \-]+?)\s+Objektnr/) || [])[1] || null;
  const floor = (txt.match(/Våningsplan\s+(-?\d+)/) || [])[1] || null;
  return { city: city && clean(city), floor };
}

export default {
  id: 'trianon',
  name: 'Trianon',
  url: URL,
  async fetch() {
    const items = await fetchAll();
    if (!items.length) {
      // Tom lista är okej om sidan ändå är objektlistan.
      return [];
    }
    // Område som varken är känt Malmö eller känd annan ort: slå upp orten på en detaljsida per område.
    const areaCity = new Map();
    let lookups = 0;
    for (const o of items) {
      const a = o.area;
      if (areaCity.has(a)) continue;
      if (NOT_MALMO.test(a) && !/malm[öo]/i.test(a)) areaCity.set(a, a);
      else if (malmoText(`${a} ${o.address}`) || EXTRA_MALMO.test(a)) areaCity.set(a, 'Malmö');
      else if (lookups < 4 && o.url) {
        lookups++;
        try {
          const d = await detail(o.url);
          areaCity.set(a, d.city && malmoText(d.city) ? 'Malmö' : d.city || a);
        } catch { areaCity.set(a, a); }
      } else areaCity.set(a, a);
    }
    return items.map((o) => listing('trianon', { ...o, city: areaCity.get(o.area) || o.area }));
  },
};
