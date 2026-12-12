# snowgun-controlsystem

Driftövervakning av snöanläggningen vid Lidköpings Vintersportklubb. Här bor
tre saker:

- en **brygga** som läser nuläget ur **styrsystemet** (Sufag/MND GSSystem),
- appen **Snökoll**, som visar det för snögruppen och där pistmaskinens
  förare mäter snödjup och rapporterar spårning,
- den **publika sidan** för gästerna, med spårkarta och spårläge.

**Snökoll: https://snow.pettersson.app** — kräver inloggning med Google och
att en administratör gett kontot åtkomst. Den som saknar åtkomst kan söka
den i appen.

**Den publika sidan: https://skidspar.pettersson.app** — öppen för alla, utan
inloggning.

Det här repot är **privat** och hålls privat — det innehåller uppgifter om
anläggningens interna styrsystem. Riktiga lösenord ligger **inte** i git (se
`SECRETS.md`, som är `.gitignore`-ad). Det hålls skilt från
[`snowgun-forecast`](../snowgun-forecast), prognosappen, som är publik.

Allt här **läser bara** ur anläggningen. Varken bryggan, appen eller den
publika sidan kan starta, stoppa eller ändra något i den.

## Hur det hänger ihop

    styrsystemets databas  ->  bryggan  ->  Firebase  ->  appen Snökoll
    (SQL Server på             (PowerShell     (Realtime     (snow.pettersson.app,
     styrdatorn)                på styrdatorn)  Database)     går att installera)

    pistmaskinen (puck och telefon)  ->  Snökoll, vyn Pist  ->  Firebase
                                                                   |
                                         den publika delen, /publikt
                                                                   |
                                         den publika sidan (skidspar.pettersson.app)

Bryggan läser var 20:e sekund och skickar bara det som ändrats. Den öppnar
ingen port in till styrdatorn.

Driftdatan kräver inloggning. Det enda i databasen som går att läsa utan
inloggning är den publika delen, `/publikt`: vilken sträcka pistmaskinen är
på, när det spårades, snötemperaturen och anslagstavlans meddelanden. Inget
från styrsystemet står där.

## Innehåll

- `app/` — appen Snökoll: en fil (`index.html`), plus det som gör den
  installerbar och den inmätta barmarken (`barmark.json`).
- `publik/` — den publika sidan för gästerna. Läggs ut på en egen webbplats,
  skild från Snökoll, med `firebase.publik.json`.
- `forslag/` — klickbara förslag med påhittad data, som bara läggs på en
  förhandslänk. Aldrig under `app/`.
- `bridge/` — bryggan och autostarten. Börja i [`bridge/README.md`](bridge/README.md).
- `functions/` — molnfunktionerna: pushlarmen, gästernas notiser, notisen
  om en ansökan, rensningen av gamla konton och besöksräkningen.
- `firebase/` och `firebase.json` — databasens regler och utläggningen av
  Snökoll.
- `probe/` — sonden som kartlade databasen, och skriptet för läs-only-kontot.
- `test/` — proven, och skripten som ritar den publika sidans höjdprofil,
  länkbild och ikoner.
- `docs/` —
  [`anvandarhantering.md`](docs/anvandarhantering.md) (vem som får se vad,
  adresser, installation),
  [`roller-och-atkomst.md`](docs/roller-och-atkomst.md) (rollerna, ansökan
  och hur ett konto tas bort),
  [`besoksrakning.md`](docs/besoksrakning.md) (hur besöken räknas, och vad
  som inte sparas),
  [`kolumnmappning.md`](docs/kolumnmappning.md) (vilket värde som är vad, och
  pumphuset),
  [`damm-matningar.md`](docs/damm-matningar.md) (dammen),
  [`rtk-livematning.md`](docs/rtk-livematning.md) och
  [`rtk-datamodell.md`](docs/rtk-datamodell.md) (snödjupet från pistmaskinen,
  och den publika delen av databasen),
  [`publik-sida.md`](docs/publik-sida.md) (den publika sidan: hur den
  fungerar och läggs ut),
  [`forslag-forarvy.md`](docs/forslag-forarvy.md) och
  [`forslag-pushlarm.md`](docs/forslag-pushlarm.md),
  [`plan-brygga-firebase.md`](docs/plan-brygga-firebase.md),
  [`plan-utbyggnad.md`](docs/plan-utbyggnad.md),
  [`meta-app-facebook.md`](docs/meta-app-facebook.md),
  [`arkitektur-och-risker.md`](docs/arkitektur-och-risker.md),
  [`granskning-gssystem.md`](docs/granskning-gssystem.md),
  [`ideer-och-roadmap.md`](docs/ideer-och-roadmap.md).
- `CLAUDE.md` — projektanteckningarna: regler, läget och fallgropar.
- `SECRETS.md` — lösenord (inte i git, fylls i lokalt).

## Prov

Från repots rot, före varje incheckning:

    node --test test/app.test.mjs test/sw.test.mjs test/sparkarta.test.mjs test/notis.test.mjs test/vader.test.mjs
    firebase emulators:exec --only database --project demo-snokoll "node --test test/regler.test.mjs"
    cd functions; npm test
    powershell -ExecutionPolicy Bypass -File bridge\brygga.ps1 -Sjalvtest

Regelproven går mot Firebases lokala emulator (kräver Java) och rör aldrig
den riktiga databasen.

## Utläggning

Från repots rot, efter proven. Reglerna läggs ut före appen när båda ändrats.

    firebase deploy --only database                                   (reglerna)
    firebase deploy --only hosting                                    (Snökoll)
    firebase deploy --only hosting --config firebase.publik.json      (den publika sidan)
    firebase deploy --only functions                                  (molnfunktionerna)

## Status (12 december 2026)

Hela kedjan från styrsystemet till Snökoll går sedan 16 november: appen på
egen adress sedan 17 november, pushlarm sedan 26 november, körfönster ur
riktig prognos sedan 28 november. Förarvyn för pistmaskinen (vyn Pist) finns
sedan 28 november, och den publika sidan sedan 1 december. Detaljerna, och
vad som är provat och inte provat, står i `CLAUDE.md`.

Det som kommit sedan den publika sidan lades ut:

- **Notiser till gästerna** (utlagt 5 december): en notis när en omgång
  spårning är klar och en när anslagstavlan får ett nytt meddelande.
- **Snödjupet i 3D** i Snökoll (utlagt 3 december), med ytan mellan dragen
  framräknad sedan 7 december.
- **Startmenyn, rollerna och integritetssidan** (utlagt 9 december):
  administratör, medlem och volontär, ansökan om åtkomst i appen, och
  texten om personuppgifter. Inloggning med Facebook är inte påslagen:
  Meta-appen finns inte än.
- **Förarpanelen** (vyn `panel`, utlagd 9 december som prov bredvid Pist).
  Kartan som följer maskinens front, så att en backning inte vänder den
  (12 december), är incheckad men **inte utlagd**. Panelen är inte provad
  med riktig puck i maskinen.
- **Skidvädret** på den publika sidan (utlagt 9 december): rutan Väder nu
  fäller ut 48 timmars prognos.
- **Basstationen** (utlagt 10 december): basens låsta läge under `/bas`,
  och vyn Admin → Basstationen. Basens eget program är byggt men inte
  installerat, och ingen uppställning finns än.
- **Dela till Facebook** (utlagt 11 december): administratörer delar ett
  meddelande från anslagstavlan genom telefonens delningsruta. Snökoll
  publicerar ingenting själv.
- **Besöksräkningen** (byggd 9 december, se `docs/besoksrakning.md`): en
  egen räknare utan kakor och utan tredje part. Siffrorna står under
  Admin → Besök och syns bara för administratörer. Sedan 11 december är
  vyn delad i Spårkartan och Appen, och länken klubben delar på Facebook
  (den slutar på `?fb`) räknas för sig. Appen och den publika sidan med
  detta är utlagda, kontrollerat utifrån 12 december: samma filer som i
  repot. **Om funktionen `besok` är utlagd med uppdelningen och `?fb` går
  inte att se utifrån.** Det syns så här: öppna
  `https://skidspar.pettersson.app/?fb` i en telefon och se att besöket
  kommer under "Klubbens länk på Facebook" i vyn. Så länge funktionen är
  den äldre räknas ett besök genom `?fb` inte alls. Kontrollen av
  `adr/fastly` efter den första utläggningen (steg 3 i dokumentet) är inte
  antecknad; den görs i Firebase-konsolen.

Kvar att göra:

- **Läs-only-konto i SQL.** Bryggan går tills vidare med styrsystemets eget
  konto, som ett uttalat avsteg. Väntar på leverantören.
- **Flödesmätaren FT01** ska ställas in av elektrikern; appen rättar värdet
  tills dess.
- **Backup av styrdatorn** finns inte.
- En omstart av styrdatorn är inte provad.
- **Snödjupet från pistmaskinen** mäts inte direkt än. Passen räknas fram i
  efterhand (kvällspassen 2, 6 och 9 december), eftersom basstationen för
  korrektioner inte är på plats. Mätning med RTK-fix i maskinen är inte
  provad.
- **Bemanning** i Snökoll är bara en sida som säger att funktionen kommer.
