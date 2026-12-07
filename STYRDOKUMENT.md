# Styrdokument – Bostadsjakt Malmö

Beslut, avgränsningar och att göra-lista. Uppdateras när något bestäms.

## Mål

Samla lediga hyreslägenheter i Malmö från många hyresvärdar på ett ställe, och hålla koll på bostadsköer.

## Beslut

- **Hosting:** gratis på GitHub. Actions skrapar 06, 12 och 18 (svensk vintertid), och Pages visar sidan.
- **Avgränsning:** bara Malmö kommun, inga studentbostäder.
- **Integritet:** ingen personlig info i repot. Köer, sparade och dolda annonser och filter sparas bara i webbläsaren (localStorage). Andra användare börjar med en tom sida.
- **Vyer:** kompakt lista och karta som man byter mellan, och en utfällbar minikarta per annons.
- **Notiser:** behövs inte, bostadsköerna har egna.
- **Regler för hämtning:** robots.txt och användarvillkor respekteras, och robotskydd (Cloudflare m.fl.) kringgås aldrig. Sajter som förbjuder hämtning blir länkar under "Fler sajter".
- **Prioritet bland spärrade sajter:** HomeQ först. Boplats Syd är lågt prioriterat.

## Att göra

### Bevakningsmejl (HomeQ, Sveafastigheter)

Beslutat: en ny Gmail tar emot mejlen, och de läses i GitHub Actions via IMAP.

- [x] Bevakning på HomeQ registrerad (mejl kommer bara när en ny lägenhet läggs upp).
- [ ] Vänta på första bevakningsmejlet från HomeQ.
- [ ] Klistra in mejlets text här i chatten (ta bort namn och personuppgifter), så tolkningen byggs efter hur mejlet faktiskt ser ut.
- [ ] Registrera bevakning hos Sveafastigheter (sveafastigheter.se/bostadsko) och vänta på ett exempelmejl.
- [ ] Skapa en ny Gmail för bevakningar, slå på 2-stegsverifiering och skapa ett app-lösenord.
- [ ] Vidarebefordra automatiskt från den privata mejlen till den nya, med ett filter på avsändare (HomeQ, Svea). Du behöver inte byta mejladress hos bostadsköerna.
- [ ] Lägg in adress och app-lösenord som hemligheter i GitHub (Settings → Secrets → Actions).
- [ ] Bygg källan `epost`. Den läser nya mejl från kända avsändare och sparar bara annonsfälten (adress, hyra, rum, storlek, länk), aldrig namn eller mejltext.
- Rikshem behövs inte här, eftersom RSS-flödet redan täcker deras lediga lägenheter.

### Webbläsartillägg för egna annonser

Beslutat: ett eget Chrome/Edge-tillägg (`extension/`) där du surfar själv och kopierar en annons med en knapp. Annonserna samlas i en JSON-fil som läses in på sidan och sparas bara i webbläsaren. Annonser utan sista ansökningsdag märks, och de tas aldrig bort automatiskt.

- [x] Tillägg med allmän tolkning (etiketter och textmönster) och popup där fälten kan rättas.
- [x] Import på sidan under "Egna annonser", med märkningen "Egen", sista dag, kartplacering och borttagning.
- [ ] Testa på HomeQ och anpassa tolkningen (`SITES` i `extension/extract.js`) efter vad som blir fel.
- [ ] Anpassa för fler sajter vid behov: Qasa, Sveafastigheter, Boplats Syd.

### Vitec-källor blockerade på GitHub

Brinova, Trianon och Jyma (och kanske CA Fastigheter) svarar inte från GitHubs servrar, men fungerar från en svensk dator. Gamla annonser ligger kvar tills källan svarar igen.

- [ ] Kontrollera felorsaken i nästa körning (källstatusen visar nu t.ex. `ECONNRESET`).
- [ ] Beslut: skrapa dem från egen dator (schemalagd uppgift eller egen GitHub-runner), eller låta bli.
- [ ] Fundera på om annonser från en källa som fallerat länge ska tas bort eller märkas som gamla.

### Öppna beslut

- [ ] **Balder** (`scraper/disabled/balder.js`, 5 annonser): läser deras sökmotor med en publik nyckel från sidans kod. Gråzon. Flytta till `scraper/sources/` om det är okej.
- [ ] **Franshill:** egen sajt, men annonserna kommer från HomeQ. Behåll eller ta bort?
- [ ] **HomeQ API:** mejla HomeQ och fråga om läsåtkomst till annonser för privat bruk (api.homeq.se/api-docs verkar vara för hyresvärdar).

### Kolla igen senare

- [ ] Grunden Fastigheter: sidan med lediga lägenheter är tom.
- [ ] Willhem: egen uthyrningsplattform våren 2027. Har de Malmö?
- [ ] Blocket Bostad: har bostadsdelen verkligen flyttat till Qasa? Ta i så fall bort länken.
- [ ] Hörnstenen, Jyma, Nevsten: tolkningen är inte testad mot riktiga annonser, eftersom de inte haft några lediga.
