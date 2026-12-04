// AB Hörnstenen (fastighet.net, SvelteKit).
// OBS: POST /www/api/search returnerar *fastigheter* (PropertyName, AreaName, VisibleVacant),
// inte lediga lägenheter. Lediga objekt finns i den publika listan
// GET /public/<ClientID>/api/list -> { rows, rowCount } (se pages/public/[ClientID] i appens JS).
// Hörnstenen = ClientID 11 (paraply), Hörnstenen Skåne = ClientID 10 (www/hskane, där Malmö ligger).
// Radfält enligt appens JS: ObjectCode, ObjectTypeDescription, UnitAddress, UnitName, UnitCode,
// PropertyName, PropertyCode, AreaName, SubAreaName, Area (kvm), Price, Description, ImageID.
import { getJson, listing, isMalmo, clean, num } from '../lib.js';

const SRC = 'hornstenen';
const BASE = 'https://www.fastighet.net';
const HUMAN = `${BASE}/www/hornstenen`;
const CLIENTS = [11, 10];

const pos = (v) => { const n = num(v); return n && n > 0 ? n : null; };

function rooms(...texts) {
  for (const t of texts) {
    const s = String(t || '').toLowerCase();
    const m = s.match(/(\d+(?:[.,]5)?)\s*(?:rum|rok|r\.o\.k|r o k|:a)\b/);
    if (m) return m[1].replace(',', '.');
    if (/\b(etta|1:a)\b/.test(s)) return 1;
    if (/\btvåa\b/.test(s)) return 2;
    if (/\btrea\b/.test(s)) return 3;
    if (/\bfyra\b/.test(s)) return 4;
  }
  return null;
}

function moveIn(desc) {
  const m = String(desc || '').match(/(?:inflytt\w*|tillträde|ledig\s+fr[åa]n)[:\s]+([^\n.,]+)/i);
  return m ? clean(m[1]) : null;
}

export default {
  id: SRC,
  name: 'AB Hörnstenen',
  url: HUMAN,
  async fetch() {
    const seen = new Set();
    const out = [];
    for (const cid of CLIENTS) {
      const data = await getJson(`${BASE}/public/${cid}/api/list`);
      if (!data || !Array.isArray(data.rows)) {
        throw new Error(`Hörnstenen: oväntat svar från /public/${cid}/api/list`);
      }
      for (const r of data.rows) {
        const key = clean(r.ObjectCode) || `${clean(r.PropertyCode)}-${clean(r.UnitCode)}` || clean(r.UnitAddress);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const type = clean(r.ObjectTypeDescription);
        // Bara bostäder (inte lokaler/garage/p-platser).
        if (/lokal|kontor|butik|garage|parkering|p-plats|förråd|carport/i.test(type)) continue;
        const address = clean(r.UnitAddress) || clean(r.PropertyName) || null;
        const town = clean(r.AreaName);
        const area = clean(r.SubAreaName) || null;
        const malmo = isMalmo(town, area, address, r.PropertyName);
        out.push(listing(SRC, {
          id: key,
          address,
          area,
          city: malmo ? 'Malmö' : town || 'okänd',
          rooms: rooms(type, r.UnitName, r.Description),
          size: pos(r.Area),
          rent: pos(r.Price),
          moveIn: moveIn(r.Description),
          kind: /student/i.test(type) ? 'student' : /senior|55\+/i.test(type) ? 'senior' : undefined,
          title: [type, address].filter(Boolean).join(', ') || null,
          url: `${BASE}/public/${cid}`,
          image: r.ImageID ? `https://fastighet.s3.eu-central-1.amazonaws.com/clients/${cid}/files/${r.ImageID}` : null,
        }));
      }
    }
    return out;
  },
};
