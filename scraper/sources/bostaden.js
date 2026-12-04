// Bostaden i Malmö (Limhamn). Klassisk ASP, ISO-8859-1. Listan saknar adress, så
// detaljsidan (objekt_f.asp?i=<id>) hämtas för annonser i Malmö kommun.
// Använd bostaden.se utan www (www-värden visar en död sida).
import { get, cheerio, listing, isMalmo, abs, clean } from '../lib.js';

const SRC = 'bostaden';
const BASE = 'https://bostaden.se/';
const URL = `${BASE}lediga_lgh.asp`;

async function load(url) {
  const res = await get(url);
  const buf = await res.arrayBuffer();
  return cheerio.load(new TextDecoder('windows-1252').decode(buf));
}

/** Läs "Rubrik: | värde"-rader ur en tabell till ett objekt med gemena nycklar. */
function readTable($, root) {
  const o = {};
  root.find('tr').each((_, tr) => {
    const k = clean($(tr).find('td.rub').first().text()).replace(/:$/, '').toLowerCase();
    if (!k) return;
    const v = clean($(tr).find('td').not('.rub').first().text());
    if (v && !(k in o)) o[k] = v;
  });
  return o;
}

export default {
  id: SRC,
  name: 'Bostaden i Malmö',
  url: URL,
  async fetch() {
    const $ = await load(URL);
    if (!$('.objekt_rub').length && !/Lediga L[äa]genheter/i.test($('#right').text())) {
      throw new Error('Bostaden: känner inte igen listsidan (saknar .objekt_rub)');
    }
    const out = [];
    for (const el of $('.obj_list_obj').toArray()) {
      const c = $(el);
      const t = readTable($, c);
      const href = c.find('a[href*="objekt_f.asp"]').attr('href');
      const url = href ? abs(href, BASE) : null;
      const id = (String(href || '').match(/[?&]i=(\d+)/) || [])[1] || url;
      const kommun = t['kommun'] || '';
      let d = {};
      if (url && isMalmo(kommun)) {
        try {
          const $d = await load(url);
          d = readTable($d, $d('.full_obj'));
        } catch { /* bara listdata */ }
      }
      const img = c.find('#infobildhalf img, img').first().attr('src');
      const address = d['adress'] || null;
      const area = d['område'] || null;
      out.push(listing(SRC, {
        id,
        address,
        area,
        city: isMalmo(kommun, area) ? 'Malmö' : kommun || 'okänd',
        rooms: t['storlek'] || d['storlek'], // t.ex. "2 rok", "1 kokvrå"
        size: t['kvm'] || d['kvm'],
        rent: t['hyra'] || d['hyra'],
        moveIn: d['inflyttning'] || d['tillträde'] || d['ledig från'] || t['inflyttning'] || t['tillträde'],
        title: [t['storlek'], address].filter(Boolean).join(', ') || null,
        url,
        image: img && !/no_img/.test(img) ? abs(img, BASE) : null,
      }));
    }
    return out;
  },
};
