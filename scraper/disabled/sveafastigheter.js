import { getHtml, listing, isMalmo, abs, clean } from '../lib.js';

// Sidan innehåller alla lediga i hela Sverige (~550) i en enda HTML-lista.
// robots.txt förbjuder /page/, ?page=, ?filter=, ?sort= – vi hämtar bara bas-URL:en.
const URL = 'https://sveafastigheter.se/se-alla-lediga-lagenheter-for-uthyrning';

export default {
  id: 'sveafastigheter',
  name: 'Sveafastigheter (KlaraBo)',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    const items = $('li.homeq_item');
    if (!items.length) throw new Error('Sveafastigheter: hittade inga li.homeq_item');
    return items.map((_, el) => {
      const c = $(el);
      const municipality = clean(c.find('.homeq_municipality').text()); // kommun, t.ex. "Malmö"
      const place = clean(c.attr('data-city')); // ort/område, t.ex. "Limhamn"
      const address = clean(c.attr('data-title') || c.find('.homeq_title').text());
      const lower = c.find('.lower span').map((__, s) => clean($(s).text())).get();
      const area = place && place.toLowerCase() !== municipality.toLowerCase() ? place : null;
      return listing('sveafastigheter', {
        id: c.attr('data-id') || c.attr('id'),
        address,
        area,
        // Exakt kommunmatchning: lib.isMalmo ger falsk träff på t.ex. "Jönköping" (innehåller "ön").
        city: /^malm[öo]$/i.test(municipality) || (!municipality && isMalmo(place)) ? 'Malmö' : municipality || place,
        rooms: c.attr('data-rum') || lower.find((s) => /ROK|rum/i.test(s)),
        size: lower.find((s) => /m²|m2/i.test(s)),
        rent: c.attr('data-hyra') || lower.find((s) => /kr/i.test(s)),
        moveIn: c.attr('data-inflytt'),
        url: abs(c.find('a[href]').first().attr('href'), URL),
        image: c.attr('data-src') || null,
      });
    }).get();
  },
};
