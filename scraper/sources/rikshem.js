// Rikshem. Malmö hyrs mest ut via Boplats Syd, men "Rikshem Direkt"-lägenheter publiceras på
// Rikshems egna sida och i deras officiella RSS-flöde (länkat från /ledigt/lagenhet).
// Item: title = adress, category = område, description =
// "2:a, 34 kvm, hyra: 7202 kr. Boreliusgatan 2B, 302 36 Halmstad". Ingen robots.txt.
import { getText, cheerio, listing, isMalmo, clean } from '../lib.js';

const SRC = 'rikshem';
const HUMAN = 'https://minasidor.rikshem.se/ledigt/lagenhet';
const FEED = 'https://minasidor.rikshem.se/RSS/apartment.aspx';

export default {
  id: SRC,
  name: 'Rikshem',
  url: HUMAN,
  async fetch() {
    const $ = cheerio.load(await getText(FEED), { xmlMode: true });
    if (!$('rss, channel').length) throw new Error('Rikshem: svaret är inget RSS-flöde');
    return $('item').map((_, el) => {
      const i = $(el);
      const desc = clean(i.find('description').text());
      const area = clean(i.find('category').text());
      const address = clean(i.find('title').text());
      // Ort = sista kommadelen utan postnummer ("302 36 Halmstad" -> "Halmstad").
      const town = clean(desc.split(',').pop().replace(/^\s*\d{3}\s?\d{2}/, ''));
      // Bara orten: områden som "Norrköping innerstaden" ger annars falsk Malmö-träff.
      const malmo = isMalmo(town);
      return listing(SRC, {
        id: (i.find('link').text().match(/\/id\/([^/?#]+)/) || [])[1] || clean(i.find('guid').text()),
        address,
        area: malmo ? area.replace(/^Malmö\s+/i, '') : area,
        city: malmo ? 'Malmö' : town || 'okänd',
        rooms: (desc.match(/(\d+(?:[.,]5)?)\s*:a/) || [])[1],
        size: (desc.match(/([\d.,]+)\s*kvm/i) || [])[1],
        rent: (desc.match(/hyra:\s*([\d\s ]+)\s*kr/i) || [])[1],
        kind: /senior|55\+/i.test(desc) ? 'senior' : undefined,
        url: clean(i.find('link').text()) || HUMAN,
      });
    }).get();
  },
};
