import { getJson, listing, clean } from '../lib.js';

// Balders annonslista hämtas i webbläsaren från deras Typesense-sök (publik söknyckel i sidans JS).
const URL = 'https://www.balder.se/lediga-lagenheter/malmo';
const SEARCH = 'https://search.balder.se/collections/market_object/documents/search';
const KEY = 'yq3N83M+hBBSMsj48/zW3ZSgA7rloVAhrtVR5J3g4Dk=';

export default {
  id: 'balder',
  name: 'Balder',
  url: URL,
  async fetch() {
    const params = new URLSearchParams({
      q: '*',
      filter_by: 'location.municipality:=`skåne > malmö` && language:=sv && objectType:=rental && collection:=market_object',
      per_page: '250',
      sort_by: 'publishedAt:desc',
      exclude_fields: 'roomsAsGeo,sizeAsGeo',
    });
    const j = await getJson(`${SEARCH}?${params}`, { headers: { 'X-TYPESENSE-API-KEY': KEY } });
    if (!Array.isArray(j.hits)) throw new Error('Balder: oväntat svar från sök');
    return j.hits.map(({ document: d }) => {
      const area = clean(d.territory).replace(/^Malmö - /, '');
      return listing('balder', {
        id: d.slug,
        address: d.street,
        area,
        city: 'Malmö', // filtrerat på Malmö kommun
        rooms: d.numberOfRooms?.[0],
        size: d.size?.[0],
        rent: d.rentOrFee?.[0],
        floor: d.floor == null ? null : String(d.floor),
        moveIn: d.access,
        title: d.heading || d.title,
        url: `https://www.balder.se/bostader/${d.slug}`,
        image: d.images?.[0]?.url,
        lat: d.geolocation?.[0],
        lng: d.geolocation?.[1],
      });
    });
  },
};
