import { getHtml, listing, isMalmo, abs, clean } from '../lib.js';

// LimhamnsHus listar sina lediga lägenheter server-renderat på limhamn.com.
// Varje annons länkar till HomeQ – vi hämtar ALDRIG homeq.se (deras villkor förbjuder
// automatiserad åtkomst), länken sparas bara som url.
const URL = 'https://limhamn.com/lediga-boenden/';

const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];

/** "1 februari 2027" -> "2027-02-01", annars originaltexten (t.ex. "Omgående"). */
function svDate(s) {
  const t = clean(s);
  const m = t.toLowerCase().match(/(\d{1,2})\s+([a-zåäö]+)\s+(\d{4})/);
  if (m) {
    const mi = MONTHS.findIndex((x) => x.startsWith(m[2].slice(0, 3)));
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return t || null;
}

export default {
  id: 'limhamnshus',
  name: 'LimhamnsHus',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    const list = $('.lagenheter__list');
    if (!list.length) throw new Error('limhamnshus: hittar inte .lagenheter__list – sidans struktur har ändrats');

    return list.find('.lagenheter__item').map((_, el) => {
      const c = $(el);
      const link = c.find('a[href]').first().attr('href');
      const url = abs(link, URL);
      const address = clean(c.find('h3').first().text());
      const town = clean(c.attr('data-municipality')) || clean(c.find('.post__meta').first().text());
      const tags = c.find('.post__tag').map((_, t) => clean($(t).text())).get();
      const roomsTag = tags.find((t) => /\b(rok|rum)\b/i.test(t));
      const sizeTag = tags.find((t) => /m2|m²|kvm/i.test(t));
      // HomeQ-id ur länken (".../lagenhet/297884-4rum-...") ger ett stabilt id.
      const hq = (link || '').match(/\/lagenhet\/(\d+)/);
      const access = clean(c.find('.lagenheter__access').text()).replace(/^Tillträde:\s*/i, '');
      // Kommunen (data-municipality) är tillförlitlig; adressen testas inte (isMalmo matchar delsträngar som "ön").
      const malmo = isMalmo(town);
      return listing('limhamnshus', {
        id: hq ? hq[1] : url,
        address,
        area: malmo && !/^malm[öo]$/i.test(town) ? town : null,
        city: malmo ? 'Malmö' : town,
        rooms: roomsTag,
        size: sizeTag ? sizeTag.replace(/m2|m²/i, '') : c.attr('data-area'),
        rent: clean(c.find('.lagenheter__rent').text()) || c.attr('data-rent-min'),
        moveIn: svDate(access),
        title: address,
        url,
        image: c.find('img.abs-img').attr('src') || null,
      });
    }).get();
  },
};
