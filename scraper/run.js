// Kör alla hämtare, slår ihop resultaten och skriver site/data/listings.json.
// Användning: node scraper/run.js [källa ...]   (utan argument körs alla)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geocodeAll } from './geocode.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'site', 'data', 'listings.json');
const only = process.argv.slice(2);

const files = (await fs.readdir(path.join(here, 'sources'))).filter((f) => f.endsWith('.js')).sort();
let prev = { listings: [], sources: [] };
try { prev = JSON.parse(await fs.readFile(OUT, 'utf8')); } catch {}
const prevById = new Map(prev.listings.map((l) => [l.id, l]));
const now = new Date().toISOString();

const sources = [];
let listings = [];
for (const f of files) {
  const mod = await import(`./sources/${f}`);
  const src = mod.default;
  if (only.length && !only.includes(src.id)) continue;
  const t0 = Date.now();
  try {
    const items = await Promise.race([
      src.fetch(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('Tidsgräns (120 s)')), 120000)),
    ]);
    const malmo = items.filter((l) => l && l.city === 'Malmö');
    const seen = new Set();
    const unique = malmo.filter((l) => !seen.has(l.id) && seen.add(l.id));
    listings.push(...unique);
    sources.push({ id: src.id, name: src.name, url: src.url, ok: true, count: unique.length, checkedAt: now, ms: Date.now() - t0 });
    console.log(`✓ ${src.id.padEnd(22)} ${String(unique.length).padStart(3)} annonser  (${Date.now() - t0} ms)`);
  } catch (e) {
    // Nätverksfel ger bara 'fetch failed'; orsaken (t.ex. ECONNRESET) ligger i e.cause.
    const why = e.cause?.code || e.cause?.message;
    if (why) e.message = `${e.message} (${why})`;
    // Behåll förra körningens annonser om en källa tillfälligt fallerar.
    const kept = prev.listings.filter((l) => l.source === src.id);
    listings.push(...kept);
    const old = prev.sources.find((s) => s.id === src.id);
    sources.push({ id: src.id, name: src.name, url: src.url, ok: false, error: String(e.message || e).slice(0, 200), count: kept.length, checkedAt: now, lastOk: old?.ok ? old.checkedAt : old?.lastOk || null });
    console.log(`✗ ${src.id.padEnd(22)} FEL: ${e.message}`);
  }
}

// Vid körning av enstaka källor: behåll övriga källors data.
if (only.length) {
  listings.push(...prev.listings.filter((l) => !only.includes(l.source)));
  sources.push(...prev.sources.filter((s) => !only.includes(s.id)));
}

for (const l of listings) {
  const p = prevById.get(l.id);
  l.firstSeen = p?.firstSeen || now;
  if (l.lat == null && p?.lat != null) { l.lat = p.lat; l.lng = p.lng; }
}

await geocodeAll(listings);

listings.sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || a.id.localeCompare(b.id));
sources.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify({ updatedAt: now, sources, listings }, null, 1));
console.log(`\n${listings.length} annonser från ${sources.filter((s) => s.ok).length}/${sources.length} källor → ${path.relative(process.cwd(), OUT)}`);
