# Bostadsjakt Malmö

Samlar lediga hyreslägenheter i Malmö från hyresvärdarnas egna webbplatser och visar dem i en lista eller på en karta. Sidan har också en kölista, där var och en håller koll på sina egna bostadsköer. Listan sparas bara i besökarens egen webbläsare.

## Så funkar det

- `scraper/sources/*.js`: en hämtare per hyresvärd. Var och en returnerar annonser i ett gemensamt format (se `scraper/lib.js` och `scraper/sources/_TEMPLATE.md`).
- `scraper/run.js`: kör alla hämtare, behåller förra körningens annonser om en källa tillfälligt fallerar, placerar ut adresser på kartan (OpenStreetMap Nominatim, cachat i `scraper/geocache.json`) och skriver `site/data/listings.json`.
- `site/`: statisk webbsida (lista, karta med Leaflet, mina köer, länkar). Inga byggsteg.
- `.github/workflows/update.yml`: GitHub Actions kör hämtningen kl 06, 12 och 18 och publicerar `site/` på GitHub Pages.

Sajter som förbjuder automatisk hämtning i sina villkor (t.ex. Boplats Syd och HomeQ), eller som stoppar robotar, hämtas inte. De finns som länkar under "Fler sajter" (`site/links.js`).

## Köra lokalt

```
npm install
npm run scrape          # hämtar alla källor
node scraper/test.js mkb  # testar en källa utan att skriva filer
npm run serve           # visar sidan på http://localhost:8080
```

## Lägga till en hyresvärd

Skapa `scraper/sources/<id>.js` enligt `_TEMPLATE.md`, testa med `node scraper/test.js <id>` och committa.

## Publicera på GitHub

1. Skapa ett nytt repo på GitHub och pusha koden.
2. Under **Settings → Pages**: välj *Source: GitHub Actions*.
3. Under **Actions**: kör "Hämta annonser och publicera" en gång manuellt. Därefter körs den automatiskt.
