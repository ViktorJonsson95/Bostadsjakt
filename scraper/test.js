// Testa en hämtare utan att skriva några filer.
// Användning: node scraper/test.js <källa-id>
const id = process.argv[2];
if (!id) { console.error('Ange källa, t.ex.: node scraper/test.js mkb'); process.exit(1); }
const { default: src } = await import(`./sources/${id}.js`);
const t0 = Date.now();
const items = await src.fetch();
const malmo = items.filter((l) => l.city === 'Malmö');
const missing = (k) => malmo.filter((l) => l[k] == null).length;
console.log(`${src.name}: ${items.length} totalt, ${malmo.length} i Malmö (${Date.now() - t0} ms)`);
console.log(`Saknar: address ${missing('address')}, rent ${missing('rent')}, rooms ${missing('rooms')}, size ${missing('size')}, url ${missing('url')}`);
const ids = new Set(malmo.map((l) => l.id));
if (ids.size !== malmo.length) console.log(`VARNING: ${malmo.length - ids.size} dubbletter av id`);
console.log(JSON.stringify(malmo.slice(0, 3), null, 1));
