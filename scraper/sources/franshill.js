import { getHtml, listing, isMalmo, abs, clean } from '../lib.js';

// Franshill visar sina lediga lägenheter (synkade från HomeQ) på egen sida; ansökan sker via HomeQ.
const URL = 'https://www.franshill.se/hyresledigt/lagenhet/';

export default {
  id: 'franshill',
  name: 'Franshill',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    if (!/Filtrera lediga lägenheter|Visar \d+ av \d+/.test($('body').text())) {
      throw new Error('Franshill: kunde inte tolka sidan');
    }
    return $('article.homeq-card').map((_, el) => {
      const c = $(el);
      // Värdet bredvid en etikett, t.ex. "Boarea" -> "89 m²".
      const spec = (label) => clean(c.find('.homeq-spec-item').filter((_, s) => clean($(s).find('.homeq-spec-label').text()) === label).find('.homeq-spec-val').text());
      const cityTxt = clean(c.find('.homeq-card-pill-city').text()) || clean(c.find('.homeq-card-subtitle').text()).split('•')[0];
      const address = clean(c.find('.homeq-card-title').text());
      const url = abs(c.find('a.homeq-card-btn').attr('href'), URL);
      return listing('franshill', {
        id: url?.match(/hyresledigt\/(\d+)-/)?.[1] || url,
        address,
        city: isMalmo(cityTxt) ? 'Malmö' : clean(cityTxt) || 'Okänd',
        rooms: spec('Antal rum'),
        size: spec('Boarea'),
        rent: c.attr('data-rent') || spec('Månadshyra'),
        moveIn: c.attr('data-date') || spec('Inflyttning'),
        url,
        image: c.find('img.homeq-card-image').attr('src') || null,
      });
    }).get();
  },
};
