import { getHtml, listing, isMalmo, clean } from '../lib.js';

// Standardfliken är "Lägenhet" (lokaler/kontor ligger på ?typ=...).
const URL = 'https://vitaorn.se/lediga-objekt/';
const OTHER = /\b(lund|lomma|burlöv|arlöv|vellinge|staffanstorp|svedala|trelleborg|helsingborg)\b/i;

export default {
  id: 'vitaorn',
  name: 'Vita Örn',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    const table = $('table.object-list');
    if (!table.length) throw new Error('Vita Örn: hittade ingen objekttabell');
    return table.find('tbody tr[data-url]').map((_, el) => {
      const r = $(el);
      const td = (cls) => clean(r.find(`td.${cls}`).text());
      const url = r.attr('data-url');
      const address = td('address');
      const area = td('omrade');
      // Vita Örn förvaltar bara i Malmö; okända områden antas ligga i Malmö om de inte uttryckligen är en annan ort.
      const city = isMalmo(area, address) || !OTHER.test(area) ? 'Malmö' : area;
      return listing('vitaorn', {
        id: url.match(/hyresobjekt\/([^/]+)/)?.[1] || url,
        address,
        area,
        city,
        rooms: td('rooms'),
        size: td('area'),
        rent: td('rent'),
        floor: td('vaning'),
        moveIn: td('movein'),
        url,
      });
    }).get();
  },
};
