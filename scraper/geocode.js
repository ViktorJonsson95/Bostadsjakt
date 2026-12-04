// Placerar ut annonser på kartan via OpenStreetMap Nominatim.
// Resultat cachas i scraper/geocache.json så att varje adress bara slås upp en gång.
// Nominatims regler: max 1 anrop/sekund och en User-Agent som identifierar appen.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(here, 'geocache.json');
const UA = process.env.GEOCODER_UA || 'bostadsjakt-malmo/1.0 (open source apartment listing aggregator)';
const MAX_LOOKUPS = 150; // per körning, för att vara snäll mot tjänsten

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const key = (l) =>
  `${(l.address || '').toLowerCase().replace(/\s+/g, ' ').replace(/\s*(lgh|lägenhet|nr)\.?\s*\d+.*$/i, '').trim()}|malmö`;

export async function geocodeAll(listings) {
  let cache = {};
  try { cache = JSON.parse(await fs.readFile(CACHE, 'utf8')); } catch {}
  let lookups = 0;
  for (const l of listings) {
    if (l.lat != null || !l.address) continue;
    const k = key(l);
    if (!(k in cache)) {
      if (lookups >= MAX_LOOKUPS) continue;
      lookups++;
      cache[k] = await lookup(l.address);
      await sleep(1100);
    }
    if (cache[k]) [l.lat, l.lng] = cache[k];
  }
  await fs.writeFile(CACHE, JSON.stringify(cache, null, 0));
  if (lookups) console.log(`Kartplacering: ${lookups} nya adresser slogs upp`);
}

async function lookup(address) {
  const street = address.replace(/\s*(lgh|lägenhet|nr)\.?\s*\d+.*$/i, '').split(',')[0].trim();
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=se&street=${encodeURIComponent(street)}&city=Malm%C3%B6`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const [hit] = await res.json();
    return hit ? [Number(Number(hit.lat).toFixed(5)), Number(Number(hit.lon).toFixed(5))] : null;
  } catch {
    return null;
  }
}
