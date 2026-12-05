import { getHtml, listing, isMalmo, clean } from '../lib.js';

// Salana har mest Österlen/Lund men två fastigheter i Malmö. Tabellen blandar lägenheter och lokaler.
const URL = 'https://salana.se/objekt/';
// Gatuadress ur fritextrubriken, t.ex. "Stor 2:a Storgatan 29 Simrishamn" -> "Storgatan 29" (ej "Backgatan 3 rok").
const STREET = /[A-ZÅÄÖ][a-zåäöé]+(?:gatan|vägen|väg|gata|gränd|allé|torg|stigen|plan|backe)(?:\s*\d+\s*[A-Za-z]?\b(?![\d:]|\s*(?:rok|rum|m2|m²|kvm)))?/;

export default {
  id: 'salana',
  name: 'Salana Fastigheter',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    const rows = $('tr.location-grid-item');
    if (!rows.length && !/Utforska våra lediga objekt/.test($('body').text())) throw new Error('Salana: hittade ingen objekttabell');
    return rows.filter((_, el) => /lägenhet/i.test($(el).attr('class'))).map((_, el) => {
      const td = $(el).find('td').map((_, x) => clean($(x).text())).get();
      const [place, title, rooms, size, rent, moveIn] = td;
      const href = $(el).find('a[href*="/objekt/"]').attr('href');
      return listing('salana', {
        id: href?.split('/objekt/')[1]?.replace(/\/$/, '') || title,
        address: clean(title.match(STREET)?.[0]) || title,
        city: isMalmo(place) ? 'Malmö' : place || 'Okänd',
        rooms, size, rent,
        moveIn: /diskuteras/i.test(moveIn) ? 'Enligt överenskommelse' : moveIn,
        title,
        url: href,
      });
    }).get();
  },
};
