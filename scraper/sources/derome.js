// Derome Förvaltning. Listsidan är server-renderad med "stubbar" (li med filtervärden
// och en kodad kartmarkör som innehåller detaljlänken). Korten fylls i av JS, men
// detaljsidorna är server-renderade. Vi hämtar bara detaljsidor för Malmö-stubbar.
import { getHtml, listing, isMalmo, abs, clean } from '../lib.js';

const BASE = 'https://www.deromefastighet.se';
const URL = `${BASE}/hyr-bostad/sok-ledigt/lediga-lagenheter`;
const SRC = 'derome';

/** "livingarea=50-60|rooms=2|district=1280|hyrtyp=2" -> { livingarea, rooms, district, ... } */
function parseFilters(s) {
  const o = {};
  for (const part of String(s || '').split('|')) {
    const i = part.indexOf('=');
    if (i > 0) o[part.slice(0, i)] = part.slice(i + 1);
  }
  return o;
}

/** "url:/lediga-lagenheter/lagenhet/2810-103-1|size:small|icon:...|55.61628,12.98065" */
function parseMarker(s) {
  let dec = '';
  try { dec = decodeURIComponent(String(s || '')); } catch { dec = String(s || ''); }
  const url = (dec.match(/url:([^|]+)/) || [])[1] || null;
  const ll = dec.match(/\|(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\s*$/);
  return { path: url, lat: ll ? Number(ll[1]) : null, lng: ll ? Number(ll[2]) : null };
}

async function fetchDetail(url) {
  const $ = await getHtml(url);
  const spec = {};
  $('.specifications-item').each((_, el) => {
    const k = clean($(el).find('.title').first().text()).toLowerCase();
    const v = clean($(el).find('span').not('.title').first().text());
    if (k && v && !(k in spec)) spec[k] = v;
  });
  const h1 = clean($('h1').first().text()).replace(/\s*-\s*L[äa]genhet\s*$/i, '');
  return { spec, h1, image: $('meta[property="og:image"]').first().attr('content') || null };
}

export default {
  id: SRC,
  name: 'Derome Förvaltning',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    const list = $('[data-productlist]');
    if (!list.length) throw new Error('Derome: hittar inte [data-productlist] på listsidan');

    // district-id -> ortnamn från filterfacetterna
    const districts = {};
    $('input[name="district"]').each((_, el) => {
      const id = $(el).attr('value');
      const lab = $(`label[for="${$(el).attr('id')}"]`).clone();
      lab.find('.filter-count').remove();
      if (id) districts[id] = clean(lab.text());
    });

    const stubs = list.find('li.product-list__item[data-filtervalues]').map((_, el) => {
      const f = parseFilters($(el).attr('data-filtervalues'));
      const m = parseMarker($(el).attr('data-marker'));
      return { f, ...m, guid: $(el).attr('data-guid') };
    }).get().filter((s) => s.path && /\/lagenhet\//.test(s.path)); // hoppa över nyproduktionsprojekt

    const out = [];
    for (const s of stubs) {
      const town = districts[s.f.district] || '';
      const url = abs(s.path, BASE);
      const id = s.path.split('/').filter(Boolean).pop();
      if (!isMalmo(town)) {
        out.push(listing(SRC, { id, city: town || 'okänd', rooms: s.f.rooms, url, lat: s.lat, lng: s.lng }));
        continue;
      }
      let d = { spec: {}, h1: '', image: null };
      try { d = await fetchDetail(url); } catch { /* behåll stubben */ }
      const sp = d.spec;
      const fullAddr = sp['adress'] || '';
      const address = fullAddr.split(',')[0] || d.h1 || null;
      const malmo = isMalmo(fullAddr, town) || isMalmo(town);
      out.push(listing(SRC, {
        id,
        address,
        city: malmo ? 'Malmö' : town,
        rooms: sp['antal rum'] || s.f.rooms,
        size: sp['boyta'],
        rent: sp['månadsavgift'] || sp['hyra'],
        moveIn: sp['inflyttningsdatum'] || sp['tillgänglig från'] || sp['inflyttning från'],
        deadline: sp['anmäl senast'],
        title: d.h1 || null,
        url,
        image: d.image,
        lat: s.lat,
        lng: s.lng,
      }));
    }
    return out;
  },
};
