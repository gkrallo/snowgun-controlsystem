# Infosidorna: inbjudan, pistförarguiden och Om appen

Skrivna 26 december 2026 på Kristians uppdrag. **Inbjudan och Om-sidorna
är utlagda sedan samma dag** (Kristian), kontrollerat utifrån på
https://snokoll-lidkoping.web.app: samma filer som i repot, svarshuvudena
finns och guiden ger 404. snokoll.pettersson.app fungerar sedan samma
eftermiddag. Inte sett på en riktig telefon.
Sidorna ligger i `info/`, utanför `app/` och `publik/`, så att ingen
utläggning av appen eller Spårkartan råkar ta dem med sig.

- `index.html` (`/`): inbjudan, lockar nya användare. Vyer ur appen, Spårkartan, hur man
  får ett konto och vad varje nivå kan göra.
- `pistforare.html` (`/pistforare`): kort guide för förarna. **Läggs inte ut
  förrän luckorna är ifyllda.** Avstämd 26 december mot det nya flödets
  omgång 1, 2 och 3, läst ur koden och sett i `?demo`, inte i maskinen.
- `om.html` (`/om`) och `en/about.html` (`/en/about`): om projektet, på svenska och engelska. Ändras
  den ena ska den andra ändras.
- `info.css`: gemensamt utseende. En ny sida, till exempel
  snötillverkarguiden, behöver bara länka till den.
- `bilder/`: tagna i `?demo`, alltså med påhittade värden och utan personer.

Prov: `node --test test/info.test.mjs`.

## Vad Om-sidan inte får säga

Den skickas till onocoy och till kanonsystemets leverantör. Om anläggningens
data står bara att den visas, för läsning. Inget om hur den hämtas, inga
säkerhetsdetaljer, inga tillverkarnamn på kanonsystemet och inga personnamn
utan Kristians godkännande. Ett prov vakar.

## Var siffrorna kommer ifrån (räknade 26 december 2026)

| Siffra | Källa |
|---|---|
| 2,3 km | spårlinjen i `publik/rakna.js` (`SPARDATA.linje`), 2 328 m |
| ungefär 20 m höjdskillnad | `SPARDATA.hojd`: 77,7–97,6 m |
| 8 735 rutor bar mark | antalet `cells` i `app/barmark.json` |
| 293 ändringar, 11 november – 23 december | `git rev-list --count HEAD` på `4ae7c7a` |
| 290 med Claude som medförfattare | raden `Co-Authored-By: Claude` i incheckningarna |
| 582 prov | 373 i `test/` utan reglerna, 71 för reglerna, 138 i `functions/`; alla gick igenom |
| inom 1 cm i median, efter en fast rättning på 16 cm | kvällspasset 20 december: live minus efterberäkningen −0,8 cm med rättningen, +15,2 utan (`snowgun-forecast/CLAUDE.md`), inte räknat om här |
| brunnslocken inom ungefär 3 cm | 15 november mot 20 december, −3,5 till +1,6 cm (samma fil); brunn 4 fick ingen fix den dagen och ingår inte |
| borrhålen, 3 och 6 cm | 6 december: brunn 7 26 mot 29 cm, brunn 6 46 mot 40 cm (`docs/rtk-livematning.md`), efterberäknat pass, medianen inom 10 m från brunnen |
| cirka 13 h mätdata, 12 dagar | `pass.pos` i Snöprognos `matdata/`, 10 november – 20 december, bara tid inom 150 m från spårlinjen: 12,8 h. Puckens råfiler är längre (18,5 h), men där ingår tid i garaget och på väg till och från spåret. Pass som bara skickats live ingår inte |
| Snöprognos: 72 ändringar, första 14 december 2025 | gitloggen i `snowgun-forecast` |
| Snöprognos: cirka 33 timmar, 42 dagar | ur uppdraget, inte räknat om här |

Kristian 26 december: han har ingen räkning på timmarna på själva spåret,
så rutan visar i stället den loggade mättiden. Den är inte snögruppens
arbetstid. Tiden för Snökoll saknas.

## Nivåerna i inbjudan

Avstämda mot `firebase/database.rules.json` och `farSe`/`farSkriva` i appen:
en volontär kan bara skriva sin egen ansökan, sitt nummer och sina notiser,
och ta bort sin egen rad. Ingen nivå kan styra anläggningen.

## Adressen: snokoll.pettersson.app

Kristian valde den 26 december (genom sessionen Snöprognos och snödjup).
Sidorna får en egen webbplats i samma Firebase-projekt, skild från Snökoll
och Spårkartan: `snokoll-lidkoping`. Kristian skapade den 26 december och lade
till domänen i Firebase och CNAME-raden i Cloudflare.

| Adress | Fil |
|---|---|
| `/` | `info/index.html`, inbjudan |
| `/om` | `info/om.html` |
| `/en/about` | `info/en/about.html` (Kristians ja 26 december) |
| `/pistforare` | `info/pistforare.html`, **läggs inte ut än** |

- Inställningarna ligger i `firebase.info.json`. **Raden `site` får aldrig
  tas bort: utan den skrivs Snökoll över.** Ett prov vakar.
- `cleanUrls` ger adresser utan `.html`. Länkarna mellan sidorna är relativa.
- Guiden hålls utanför av raden `pistforare.html` under `ignore`, och ingen
  annan sida länkar till den.
- Lokalt visas de rena adresserna bara i Firebase egen emulator, inte med
  Pythons server: `firebase emulators:start --only hosting --config
  firebase.info.json --project demo-snokoll`. **Emulatorn bryr sig inte om
  `ignore`**, så guiden går att läsa där, och den visar inte
  svarshuvudena (spärrlistan med flera). Så är det med Spårkartans fil också,
  och i drift skickas de. Kontrollera dem efter utläggningen:
  `curl -sI https://snokoll-lidkoping.web.app/`. Spärrlistan är provad med
  en egen server 26 december och stoppade inget på sidorna.

### Steg för steg, en gång

1. Skapa webbplatsen:
   `firebase hosting:sites:create snokoll-lidkoping --project snoprognos`.
   Är namnet upptaget: välj ett annat och ändra `site` och provet.
2. Lägg ut sidorna: `firebase deploy --only hosting --config
   firebase.info.json --project snoprognos`. Kontrollera
   https://snokoll-lidkoping.web.app.
3. Firebase-konsolen → Hosting → webbplatsen `snokoll-lidkoping` → Add
   custom domain → `snokoll.pettersson.app`, utan omdirigering.
4. Cloudflare → pettersson.app → DNS → Records → Add record: CNAME, namn
   `snokoll`, mål `snokoll-lidkoping.web.app`, **DNS only (grått moln)**.
   Med orange moln kan Firebase inte utfärda certifikatet.
5. Tillbaka i Firebase: Verify. Certifikatet tog drygt en halvtimme för
   Spårkartan.

Sidorna har ingen inloggning, så API-nyckeln, Authorized domains och
OAuth-klienten behöver inte ändras. Tas webbplatsen bort någon gång ska
CNAME-raden bort samtidigt.

### När guiden ska läggas ut

Fyll i luckorna, ta bort utkastrutan och fotoplatserna, ta bort
`pistforare.html` ur `ignore`, ändra provet och lägg ut igen. Läs den en
gång till mot panelen efter första riktiga passet med det nya flödet, och
mot den första riktiga notisen "Nu spåras Sparbanksspåret".

## Länken "Bjud på kaffe"

Längst ner på `om.html`, på Kristians önskan 26 december:
https://kps-sponsring.netlify.app. Texten säger att pengarna går till den
som bygger appen och inte till klubben. Swish-numret skrivs inte ut hos oss.
Länken finns inte på den engelska sidan, eftersom Swish i praktiken bara
fungerar i Sverige; Kristian avgör.

## Länkar i appen

I `app/index.html`, inlagda 26 december (ett prov kontrollerar att sidorna
de leder till finns och läggs ut):

- inloggningssidans fot: "Ny här? Vad är Snökoll?" → inbjudan
- Min profil, kortet Om Snökoll: "Om appen" → Om-sidan

Kvar att lägga in:

- Pistmaskin → Inställningar, och bakom frågetecknet i förarpanelen:
  "Pistförarguide" → guiden, först när den är utlagd

## Före utläggningen av guiden

Ta bort luckorna (`lucka`), fotoplatserna (`fotoplats`) och rutan `utkast`.
