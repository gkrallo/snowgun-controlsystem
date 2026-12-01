# snowgun-controlsystem

Driftövervakning av snöanläggningen vid Lidköpings Vintersportklubb. Här bor
tre saker:

- en **brygga** som läser nuläget ur **styrsystemet** (Sufag/MND GSSystem),
- appen **Snökoll**, som visar det för snögruppen och där pistmaskinens
  förare mäter snödjup och rapporterar spårning,
- den **publika sidan** för gästerna, med spårkarta och spårläge.

**Snökoll: https://snow.pettersson.app** — kräver inloggning med Google och
att adressen står i medlemslistan.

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
- `functions/` — molnfunktionen som skickar pushlarmen.
- `firebase/` och `firebase.json` — databasens regler och utläggningen av
  Snökoll.
- `probe/` — sonden som kartlade databasen, och skriptet för läs-only-kontot.
- `test/` — proven, och skripten som ritar den publika sidans höjdprofil,
  länkbild och ikoner.
- `docs/` —
  [`anvandarhantering.md`](docs/anvandarhantering.md) (vem som får se vad,
  adresser, installation),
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
  [`arkitektur-och-risker.md`](docs/arkitektur-och-risker.md),
  [`granskning-gssystem.md`](docs/granskning-gssystem.md),
  [`ideer-och-roadmap.md`](docs/ideer-och-roadmap.md).
- `CLAUDE.md` — projektanteckningarna: regler, läget och fallgropar.
- `SECRETS.md` — lösenord (inte i git, fylls i lokalt).

## Prov

Från repots rot, före varje incheckning:

    node --test test/app.test.mjs test/sw.test.mjs test/sparkarta.test.mjs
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
    firebase deploy --only functions                                  (pushlarmen)

## Status (1 december 2026)

Hela kedjan från styrsystemet till Snökoll går sedan 16 november: appen på
egen adress sedan 17 november, pushlarm sedan 26 november, körfönster ur
riktig prognos sedan 28 november. Förarvyn för pistmaskinen (vyn Pist) finns
sedan 28 november, och den publika sidan sedan 1 december. Vad som är
utlagt, provat och inte provat står i `CLAUDE.md`.

Kvar att göra:

- **Läs-only-konto i SQL.** Bryggan går tills vidare med styrsystemets eget
  konto, som ett uttalat avsteg. Väntar på leverantören.
- **Flödesmätaren FT01** ska ställas in av elektrikern; appen rättar värdet
  tills dess.
- **Backup av styrdatorn** finns inte.
- En omstart av styrdatorn är inte provad.
- **Snödjupet från pistmaskinen** är inte mätt med ett riktigt pass än:
  basstationen för korrektioner saknas, så passen räknas fram i efterhand.
