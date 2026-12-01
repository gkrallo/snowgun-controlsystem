# Den publika sidan (spårkartan för gästerna)

1 december 2026. Byggd ur förslag 5 efter Kristians "Ja, bygg". Adressen
blir **https://skidspar.pettersson.app** (Kristian, samma kväll). Den säger
med flit inte vilket spår: vill klubben ha med fler skidspår, också på
natursnö, ryms de på samma adress. Inget sådant är aktuellt nu.

**Inte utlagd:** webbplatsen är inte skapad i Firebase än, och adressen är
inte upplagd.

## Vad den är

`publik/` är en egen liten webbplats för gästerna: karta och höjdprofil för
Sparbanksspåret, var pistmaskinen är, när det senast spårades och pistades,
vädret och snötemperaturen. Den ligger i det här repot därför att den hänger
ihop med Snökoll: samma spårlinje, samma sträckor om tio meter, höjdprofilen
ur `app/barmark.json`, och reglerna för det den läser. Bara mappen `publik/`
läggs ut.

- `publik/index.html` — sidan. Inget skript i själva sidan: dess regler (CSP,
  i en `meta`-tagg) tillåter bara skript ur filer.
- `publik/rakna.js` — räkningen och spårets data. Provas i Node
  (`test/sparkarta.test.mjs`). Raden mellan `DATA-START` och `DATA-END` fylls
  av `node test/sparkarta-data.mjs --skriv`.
- `publik/sida.js` — det som ritar och lyssnar.

## Var uppgifterna kommer ifrån

| Uppgift | Källa |
|---|---|
| Spåret och höjdprofilen | vår egen inmätning, inskriven i `rakna.js` |
| Pistmaskinen, spårat, pistat, snötemperatur | `/publikt` i Snökolls databas, som förarvyn skriver (`docs/rtk-datamodell.md`) |
| Vädret | prognosen från Open-Meteo för spårets mittpunkt |
| Kartan | OpenFreeMap (bygger på OpenStreetMap) |

Sidan läser `/publikt` med en enda öppen läsning (`EventSource` mot
databasens REST-adress): först kommer allt, sedan bara det som ändras. Ingen
inloggning, ingen nyckel, inget Firebase-bibliotek, och sidan skriver
ingenting. Läsningen stängs när sidan inte syns.

## Gamla värden får aldrig se färska ut

- Maskinens ställe heter "sågs senast" efter en minut och visas inte efter
  en halvtimme.
- Går databasen inte att läsa står det **"Okänt"** i rutorna, inte "Inget
  registrerat". Tappas kontakten efter att något lästs sägs det under
  rutorna att uppgifterna kan vara gamla.
- Spårat och pistat säger hur mycket av varvet som gjordes ("Hela varvet"
  eller "0,6 av 2,3 km"), varnar efter två dygn och visar ingen tid efter en
  vecka.
- Snötemperaturen visas bara om den är mätt senaste dygnet.
- Tiderna i databasen är dess egen klocka. Går besökarens klocka efter
  godtas upp till fem minuter (`KLOCKFEL_MS`).
- Åkaren på kartan är en illustration, och sidan säger det.

`?demo` i adressen visar påhittade värden, märkta "Exempeldata", med
knapparna från förslaget. Då läses inte databasen.

## Att lägga ut den

Inte gjort. Stegen, i ordning:

1. **Välj webbplatsens id** (Kristian). Adressen är vald:
   `skidspar.pettersson.app`. Id:t blir en adress av typen `<id>.web.app`
   och går inte att byta. Förslag: `skidspar-lidkoping`.
2. **Skapa webbplatsen** i Firebase-projektet:
   `firebase hosting:sites:create <id> --project snoprognos`.
3. **Skriv id:t i `firebase.publik.json`** ("site"). Där står
   `ATT-BESTAMMA` tills dess, så att en utläggning inte kan gå fel väg.
   **Utan "site" hamnar utläggningen på Snökolls webbplats och skriver över
   den.** Ett prov vakar över att raden finns.
4. **Lägg ut:** `firebase deploy --only hosting --config firebase.publik.json`.
5. **Egen adress:** lägg till den under Hosting → webbplatsen → Add custom
   domain, och en CNAME hos Cloudflare (grått moln), som för `snow`.
   Inloggningens fyra ställen behövs inte: sidan loggar inte in.
6. **Länkens bild i Facebook** finns: `publik/delning.png` (slingan och
   höjdprofilen), ritad av `node test/delningsbild.mjs`. Adressen står hel
   i `og:url` och `og:image`. Första gången länken delas hämtar Facebook
   bilden; har den hunnit spara en äldre går den att hämta om i Facebooks
   "Sharing Debugger".

När klubbens webbfolk är med kan de länka hit, eller peka en adress under
klubbens domän mot samma webbplats. Båda adresserna kan gälla samtidigt.

## Att bestämma (Kristian)

- **Webbplatsens id** i Firebase.
- **Om sökmotorer ska få hitta sidan.** Nu står `noindex` i sidan och i
  `firebase.publik.json`.
- **Avsändaren.** Rubriken säger "Lidköpings VSK · Sparbanksspåret" och
  sidfoten "Sidan sköts av snögruppen".
- **Flygbilden** är borttagen: Esris villkor för en publik sida är inte
  kontrollerade.
- **Om sidan ska få bäddas in** på klubbens sida. Nu tillåts bara den egna
  adressen (`frame-ancestors 'self'` i `firebase.publik.json`).
- **Vilken snötemperatur som visas** när flera finns: nu den senast mätta.

## Inte provat

Sidan är provad lokalt mot den riktiga, tomma publika delen och med
inmatade händelser. Den är inte provad utlagd, inte i Facebooks inbyggda
webbläsare, och inte under ett riktigt pass.
