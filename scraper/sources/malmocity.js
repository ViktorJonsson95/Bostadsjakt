import { getJson, listing, isMalmo, clean } from '../lib.js';

// Människosidan laddar sina annonser från ett publikt JSON-flöde (Vitec-export).
const URL = 'https://www.malmocityfastigheter.se/uthyrning/bostader';
const DATA = 'https://vitec.mcfab.se/bostader.php';
const DETAIL = 'https://minasidor.malmocityfastigheter.se/ledigt/detalj/id/';

const day = (v) => (v ? String(v).slice(0, 10) : null); // "2027-03-01T00:00:00" -> "2027-03-01"

export default {
  id: 'malmocity',
  name: 'Malmö City Fastigheter',
  url: URL,
  async fetch() {
    const data = await getJson(DATA, { headers: { Accept: 'application/json', Referer: URL } });
    if (!Array.isArray(data)) throw new Error('Malmö City Fastigheter: oväntat svar från bostader.php');
    const seen = new Set();
    const out = [];
    for (const o of data) {
      if (!o || !o.id || seen.has(o.id)) continue;
      if (o.objectgroup != null && o.objectgroup !== 1) continue; // 1 = bostad
      if (o.showweb === false) continue;
      seen.add(o.id);
      const address = clean(o.address1);
      const town = clean(o.address3) || clean(o.areaname);
      const area = clean(o.areaname);
      const text = `${o._objecttype_name || ''} ${o.description || ''}`.toLowerCase();
      let kind;
      if (/student/.test(text)) kind = 'student';
      else if (/senior|55\+|65\+/.test(text)) kind = 'senior';
      else if (/ungdom/.test(text)) kind = 'ungdom';
      out.push(listing('malmocity', {
        id: o.id,
        address,
        area: area && !/^malm[öo]$/i.test(area) ? area : null,
        city: isMalmo(town) ? 'Malmö' : town,
        rooms: o.rooms,
        size: o.size,
        rent: o.costshow === false ? null : o.cost,
        floor: o.floor == null ? null : String(o.floor),
        moveIn: day(o.availabledate || o.moveindate),
        deadline: day(o.showdateend), // "Publicerad till" – intresseanmälan stänger då
        kind,
        title: clean(o.description) || null,
        url: o.url || `${DETAIL}${o.id}`,
        image: o.imageurl || (o._photos && o._photos[0]) || null,
        lat: typeof o.latitude === 'number' && o.latitude ? o.latitude : null,
        lng: typeof o.longitude === 'number' && o.longitude ? o.longitude : null,
      }));
    }
    return out;
  },
};
