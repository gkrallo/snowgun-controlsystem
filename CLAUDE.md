# snowgun-controlsystem — projektanteckningar

Systersrepo till `snowgun-forecast` (snöprognos-appen). Här samlas allt vi lär
oss om **styrsystemet** (Sufag/MND GSSystem) och arbetet med att exportera
**livedata** därifrån till Firebase.

## Grundregler

- **Privat repo, hålls privat.** Innehåller uppgifter om anläggningens interna
  styrsystem. Får aldrig slås ihop med `snowgun-forecast`, som är publikt via
  GitHub Pages.
- **Riktiga lösenord ligger aldrig i git.** De hör hemma i `SECRETS.md`, som är
  `.gitignore`-ad. I spårbara filer används platshållare som `<GSS_LOGIN_LÖSEN>`.
  Skälet: git-historik är svår att städa i efterhand, och ett privat repo kan
  senare delas eller göras publikt.
- **Svenska i allt** som syns, och i anteckningar — samma som i forecast-repot.
- **Bygg inget som kan styra anläggningen.** Bara läsning. Helst ska
  kontrollrums-PC:n bara skicka ut data, inget öppnas mot internet in.
- Nedladdade programbinärer (`GSSystem/`, `*.exe`, `*.dat`, `*.msi`) checkas
  inte in — de är stora och ägs av tillverkaren. Se `.gitignore`.

## Beslut (2026-11-11)

- **Bara läsning och övervakning** — appen får aldrig styra anläggningen. För
  faktisk styrning finns Google Remote Desktop mot kontrollrums-PC:n.
- **Inloggning krävs** (Firebase Auth). Datan är inte för allmänheten.
  Undantaget är den publika delen, `/publikt` (1 december), se punkt 6
  under "Hårda regler".
- **Egen app, skild från den publika prognosappen.** Koden bor här, isär från
  öppna `snowgun-forecast`. Appen heter Snökoll och ligger på Firebase Hosting,
  **https://snow.pettersson.app** (sedan 17 november 2026). Inte GitHub Pages.

## Läget (17 november 2026)

Hela kedjan går: styrsystemet → bryggan → Firebase → appen, med inloggning.

**Efter kodgranskningen 28 november** (listan står i
`snowgun-forecast/matdata/granskning-2026-11-28.md`) är Snökolls fynd rättade
och incheckade, med prov. **Reglerna, appen och larmfunktionen lades ut 28
november kväll** (reglerna först, sedan appen och `vakt` vid 19:30). Den
utlagda sidan är kontrollerad utifrån: samma fil som i repot,
säkerhetshuvudena finns, biblioteken laddas med sina kontrollsummor,
förslagssidorna svarar 404, och Firebases egna sidor för inloggningen
(`/__/auth/…`) har ingen ramspärr. **Bryggan 13 går på styrdatorn sedan 30
november 20:11** (se `bridge/README.md`); larmet "Styrsystemet står" och fem
minuters gräns i appen kräver den, och är inte sedda i verkligheten än.
Kristian provade inloggningen och en provnotis efter
utläggningen samma kväll: båda fungerade.
Kristian bestämde samma kväll: förslagssidorna bara på
förhandslänken (`forslag/`), Vattenråd märks som skiss, dammens läckage och
reservtakt är fasta värden lika för alla, ett pushlarm när styrsystemet
står, och översiktens besked "Läget nu" (nedan). Se "Mönster efter
kodgranskningen" nedan.

- **Bryggan** (`bridge/brygga.ps1`, version 13 på styrdatorn sedan 30
  november 20:11, se `bridge/README.md`; TT01 vid drift och snökvaliteten
  per enhet kom med version 12) går på
  styrdatorn som en
  schemalagd uppgift, läser var 20:e sekund och skickar bara ändringar.
  **Den går med `GSS_Login` enligt ett uttalat avsteg** — leverantören har
  inte svarat om `sa`, och utan `sa` går läs-only-kontot inte att skapa. Se
  `bridge/README.md`. Avsteget ska bort så snart `snogrupp_ro` finns.
- **Firebase** (projekt `snoprognos`): Realtime Database
  `snoprognos-default-rtdb` i europe-west1, regler i
  `firebase/database.rules.json`. Bryggan skriver `/live` och `/hist`,
  medlemmar läser, administratörer sköter `/members`. Medlemmar skriver
  dammens avläsningar och kalibreringar under `/damm` (sina egna; sedan 25
  november, provat i emulatorn). `/hist` får en punkt
  var femte minut och sparas hela säsongen (bryggans version 4, 22 november;
  runt 4 MB per säsong). **Appen får aldrig hämta hela `/hist` när den
  öppnas** — det är läsningen som kostar. Den lyssnar på det senaste
  dygnet; längre perioder (3 dygn, vecka, månad, säsong) hämtas en gång när
  man väljer dem över kurvorna (`setHistRange`, `loadHist`) och visas som
  medelvärden, högst 600 punkter. Valet sparas medvetet inte till nästa
  gång appen öppnas. Från bryggans version 5 har varje punkt också `e`:
  luft och våttemperatur för de enheter styrsystemet hört de senaste 15
  minuterna; från version 7 också deras flöde, och punkten har `flodeSum`
  (runt 18 MB per säsong). Lägg inte till fler fält per enhet
  utan att räkna på vad en hämtning av säsongen då kostar.
- **Gamla värden får aldrig se live ut.** Värdena kan vara gamla på tre
  sätt, och appen skiljer dem åt (`dataLage`, 28 november): bryggan har
  tystnat (`brygga`), bryggan når inte databasen (`sql`), eller bryggan går
  men styrsystemet skriver inga nya värden (`gss`; ur `meta/gssAlder` från
  bryggan 13, annars `gssTid` mot hjärtslaget som svensk tid). Använd
  `dataOld()`, `dataTid()` och `gammalText()` — titta aldrig bara på
  `meta.ts`. Vyn ritas om var 30:e sekund också utan ny data (`tidGar`), så
  att åldrar räknas upp och "Kör" försvinner. Det som räknas ur nuläget
  (dammens uttag nu, vattenrådets förslag) är okänt när datan är gammal,
  inte "det senaste". Ett kort vars enhet är tyst, eller
  allt när datan är gammal, får klassen `old`: streckad kant, nedtonade
  siffror och en klocka med åldern (`agoHTML`). Gult och rött är för larm,
  inte för gammal data. Chippen säger "Hörs"/"Tyst" när läget inte är känt
  — "Kontakt" i blått lästes som att enheten körde — och "Kör" bara när
  läget säger det och enheten hörs just nu. Värden med
  historik går att trycka på (`histAttr`, `openHist`). TT01
  (vattentemperaturen i pumphuset) mäter bara strömmande vatten: står
  pumparna (FT01 under 2 m³/h) blir den grå, med "senast vid drift" under
  skissen (`tt01Rad`, från bryggan 12).
- **Verkligheten styr när ni kör, prognosen är för att mobilisera**
  (Kristian, 28 november). Översiktens kort "Läget nu" ger ETT besked, med
  källan utskriven (`twNu`, `lagetNu`): kanonernas egna givare när minst en
  hörs — medianen av dem som går, annars av dem som hörs — sedan
  väderstationen (märkt "visar ofta för varmt"), och prognosen bara om inget
  annat finns. Varje enhet bedöms mot sin egen startgräns i styrsystemet
  (`startGrans`), också på kartan. Prognosen står under egen rubrik, "Framåt
  — prognos", utan eget besked om nu, men med hur den ligger till mot
  kanonerna just då. Lägg aldrig tillbaka två jämbördiga besked om nuläget.
  Körfönstret är planeringsvyn och räknar som Snöprognos.
- **Appen** loggar in med Google, visar riktig data och går att installera på
  hemskärmen. Det som saknas i datan visas som saknat, aldrig som påhittade
  siffror: öppna ringar, dyssteg och strypning. Körfönstret är riktig
  prognos (se nedan), och
  dammen är appens egen beräkning. Volymen kommer ur ritningen, men krönet
  och snorkeln är inmätta mot vattenytan (24 november): 100 % är snorkeln,
  3,37 m ≈ 4 110 m³, och varningen ligger 5 cm över den. Måttbandet läses
  bara vid snorkeln, se `docs/damm-matningar.md`. Slänten är ritningens
  1:1,5 hela vägen (`SF_NED` = `SF`): mot rättat FT01 stämde måttbandet
  inom 1 % för 40 → 120 och 120 → 178 cm. Appen räknade 1:1,3 under 40 cm
  en dag (28 november), ur flytpunkten med lådan 27/11, som låg cirka 3 cm
  för lågt. Flytpunkten 28/11 bekräftade 1:1,5: ytan sjönk 77–80 cm sedan
  24/11, mot 76,5 med 1:1,5. En enskild flytpunkt har några cm fel i höjd
  (±40 m³), så lådan ensam avgör aldrig slänten. Avläsningarna av
  vattenmätaren (start, stopp, emellan) förs i appen i stället för i Excel,
  och påfyllningen räknas ur dem. Mätningarna med måttband sparas
  gemensamt. Loggen i Damm-koll visar avläsningar, pumppass och mätningar,
  och varje flik går att ladda ner för Excel. Säg "mätning", inte
  "kalibrering", i det som syns — ordet förvirrade.
- **Körfönstret är inte längre ett exempel** (28 november). Det hämtar
  prognosen från Open-Meteo för spårets mittpunkt, samma punkt och samma
  anrop som Snöprognos, och räknar som Snöprognos (`index.html` där,
  avsnitt 2–7): psykrometrisk våttemperatur, startgräns −2,5 °C för fläkt
  och −4 för lans skjuten nedåt av vattnet, kvalitetslinjen 0,4 °C per steg,
  kapaciteten (`capacity()`), vindgränserna 5 och 9 m/s och sidodriften.
  Ändras räkningen där ska den ändras här också. Provat 28 november:
  gränser, våttemperatur, kapacitet och körfönster blev desamma som i
  Snöprognos. Tvärvinden räknas vid brunnarna där enheterna hörs (värsta
  riktningen inom räckvidden, medianen över enheterna), annars längs hela
  spåret. Kvalitet och vattentemperatur ställs per telefon (`snokollKorf`),
  förval som i Snöprognos (5 och 1,5 °C); TT01 erbjuds bara när pumparna
  går, eftersom vattnet i pumphuset står varmt annars. Prognosen sparas
  aldrig i telefonen: den hämtas när Körfönster eller Översikt öppnas och
  var 30:e minut, och korten blir streckade när den är över två timmar
  gammal. Väderstationen visas bredvid men räknas aldrig in.
- **FT01 (flöde ut) är `dep12/k125`**, utpekad 25 november när pumparna
  startade. Omvandlaren (Siemens MAG 5000, från 2023) har inget SENSORPROM
  och är inställd för DN 40 med kalibreringsfaktorn 1,9634950. Givaren i
  röret (MAG 3100, 2019) är DN 65 med 3,552451. FT01 visar därför cirka
  55 %, och felet är linjärt. **Appen rättar FT01 med 3,552451 / 1,9634950
  = 1,809** överallt, i nuvärdet och i historiken (`FT01_FAKTOR`, `ft01()`,
  Kristian 28 november). Rättat blev 24–27 november 683 m³, mot 679 m³ ur
  måttbandet med slänten 1:1,5. **När omvandlaren ställts in: sätt
  `FT01_RATTAD` till tiden det gjordes**, så rättas bara äldre värden.
  Annars blir FT01 dubbelt rättad. Stödsidan för elektrikern är en privat
  artefakt, https://claude.ai/artifact/XayFgmnJaZzmyh8v7jMHdW. Se
  `docs/kolumnmappning.md` och bilderna i `FT01waterflowsensor/`.
- **Kanonernas flöde är räknat, inte mätt** (bryggan 7): "Real water flow"
  = teoretiskt × √(tryck ÷ börtryck), 0 när kanonen står. Det summeras och
  läggs bredvid FT01. Summan är cirka 120 % av rättat FT01 (119–123 %
  24–28 november). Teoretiskt flöde står
  kvar när kanonen står och får aldrig summeras. Flödet ligger i `q`, inte
  i `eau` (som bara är ?demo).
- **Dammens uttag dödräknas ur kanonerna, kalibrerat mot FT01.** Bryggan 11
  räknar varje timmes vatten ur styrsystemets statistik till `/vattenTimme`
  (nyckel = timmens början i UTC). Appen drar summan sedan senaste
  måttbandsmätningen (`damDrawnSince`), räknad som **83 %** av kanonernas
  beräknade vatten (`UTTAG_FAKTOR`, 28 november). Kanonerna räknar cirka
  120 % av rättat FT01; förut var faktorn 0,9, ur flytpunkten. Uttaget just
  nu är rättat FT01 när pumparna går, annars kanonerna × 0,83. Loggen
  jämför två måttbandsmätningar med det. Bryggan 11 installerades 28 november och räknade
  hela säsongen bakåt. Timvattnet stämmer med `flodeSum` i `/hist` (1 130 mot
  1 130 m³ under de 35 timmar båda finns). Saknas `/vattenTimme` står dammen
  kvar på senaste mätningen och visas som gammal ("Uttaget saknas sedan
  mätningen").
- **Pushlarm** är utlagda sedan 26 november 16:20 (`docs/forslag-pushlarm.md`,
  "Byggt 26 november"). Läggs ut med `firebase deploy --only functions`.
  Funktionen körs som projektets standardkonto
  (`726097160825-compute@…`), som i det här projektet inte fick några roller
  automatiskt. Det har fått Cloud Build Service Account (bygget), Firebase
  Realtime Database Admin, Firebase Authentication Viewer och Firebase
  Cloud Messaging **API** Admin. Utan dem bygger den inte, eller säger att
  "authentication credentials … are invalid". Rollen som bara heter
  Firebase Cloud Messaging Admin räcker inte: FCM svarade
  `mismatched-credential … cloudmessaging.messages.create denied` och ingen
  notis gick ut (26 november). Svaret på senaste provnotisen står i
  `/larmlage/prov`. En molnfunktion, `vakt` i `functions/`, körs varje minut,
  läser `/live` och skickar notiser via FCM. Logiken i `functions/larm.js`
  provas med `npm test` i `functions/` (`larm.test.js` och `vakt.test.js`)
  och ska gå igenom före varje utläggning. Ordningen ligger i
  `functions/vakt.js`: varje notis läggs i kön `/larmlage/ko` i samma
  skrivning som läget, och kön töms först när minst en telefon fått den.
  Annars provas den igen nästa minut, i upp till en timme (28 november).
  Larmet "Styrsystemet står" (28 november) går när `meta/gssAlder` är över
  tio minuter, alltså bara med bryggan 13; då bedöms inte kanonerna.
  Tomma listor sparas inte i Realtime Database — spara en egen markering
  (som `larmSedd`) när "tomt" ska gå att skilja från "aldrig sparat". `functions/` är det enda i repot som kräver npm; appen är
  fortfarande en fil utan bygge. Kräver Blaze (Kristians beslut) och
  nyckeln för webbnotiser i `window.notisNyckel`. Larmen styr ingenting.
- **Snömängden är vatten × 1,5**, uppmätt med pucken på högen vid brunn 5
  (kanon 8) 27 november: 190 ± 15 m³ snö på 133 m³ räknat vatten.
  Styrsystemet räknar med 2,2. Ingen kanon mäter snö. Bryggan 8 summerar bara vattnet, per enhet sedan den kom till
  brunnen (nollas vid byte av brunn, sågtand) och per säsong från 1 augusti,
  i `brygga-state.json`. Vattnet före bryggan 8 läggs till en gång med
  `-Bakat` (version 9) ur styrsystemets statistik per kanon och journalens
  inkopplingar; filen stämplas så att det inte kan räknas dubbelt. Gjort
  26 november, med brunnsdelen rättad av `-BakatBrunn` (version 10): journalens
  text börjar inte med "Appeared" i databasen, och version 9 tappade
  stämpeln vid nästa sparning. Rapporten `bakat_*.txt` på styrdatorn är
  därför också ett spärr — `-Bakat` vägrar om den finns. **`-TaBort` stoppar
  inte en brygga som går**; processen måste avslutas för hand.
  Faktorn står på ett ställe i appen (`SNO_FAKTOR`). Den bygger på en hög
  och en mätning (Kristian valde 1,5 den 28 november), se
  `docs/kolumnmappning.md`.
- **Lamporna** (ringar 1–4, hydrant, kompressor, fläkt …) skickas från
  bryggan 7 som tända bitar och sparas i historiken bara när de ändras.
  Sonden version 3 (28 november) gav Sufags namn på varje kolumn. Det äldre
  kortets lampor är därför säkra och visas med namn. SGC400 har bara namn på
  orden ("Mot Etat 1–2" …), inte på bitarna. 453 bit 11 och 12 är två
  vattensteg, tolkade ur flödet och märkta "?". Bit 0 och 1, som förut
  visades som ring 1 och 2, är tända hela tiden kanonen går. Lägg in en
  lampa i `LAMPOR` först när den jämförts med skärmen eller Sufags
  beskrivningar, aldrig ur en gissning utan märkning. Snökvaliteten och
  start-/stoppgränsen per enhet kommer med bryggan 12 (kanonerna på 5 och
  −2,5/−2, lansarna −3/−2,5 och Lans 7 på kvalitet 4, den 28 november).
- **Väderstationen vid brunn 7 visar för varmt**, 0,3–1,7 grader och
  ojämnt, medan fukten i luften stämmer (jämfört med kanon 3 vid samma
  brunn 25 november). Troligen uppvärmd givare, inte en offset — lägg
  ingen fast rättning på den. Detaljer i `docs/kolumnmappning.md`.
- **Enheterna heter efter Modbus-adressen** ("Kanon 4", "Lans 6"), som
  styrsystemets skärm visar och snögruppen säger. Adress = n° + 2 på SGC400,
  = n° på det äldre kortet. Brunnen ("Shelter") skickas från bryggans
  version 6 och placerar enheterna på kartan. Läget (kolumn 415: 6 kör,
  1 fel, 2 stoppad, 11 OK) visas bara när enheten hörs — en urkopplad enhet
  behåller sitt sista läge. Det äldre kortet saknar läget och räknas som
  körande när vatten går. **Startar, Stannar och Väntar** (12 december)
  läses ur enhetens senaste rad i loggboken (`/live/handelser`, bryggans
  tio senaste; texterna "starting phase", "stopping phase" och "waiting"
  i `FAS`, `fasAv`, `fasNu`). Starten tar 8–10 minuter, och förut såg
  kanonen stoppad ut hela den tiden (Kristian, 12 december). Lägestalet
  avgör fortfarande kör, stoppad och fel; fasen visas bara för en enhet
  som hörs, mätt mot styrsystemets klocka, och en start eller ett stopp
  äldre än 30 minuter (`FAS_MAX_MS`) räknas inte. En enhet som startar
  eller stannar räknas inte som körande. Administratörer ser lägestalet
  på enhetens sida. Pushlarmet "har stannat" väntar medan kanonen står i
  startfas, högst 20 minuter och aldrig längre än 30 minuter efter att
  den slutade köra (`startVanta`, `startTak` i `functions/larm.js`).
  **Inte sett mot riktiga data:** om lägestalet lämnar 6 redan när
  stoppfasen börjar larmar notisen fortfarande efter tre minuter under
  stoppfasen. Läs av lägestalet vid nästa omstart innan regeln ändras.
  Provat med påhittade händelser och i telefonbredderna. Appen utlagd
  12 december 18:22, kontrollerad utifrån (samma fil som i repot på båda
  adresserna). Larmfunktionen utlagd samma kväll omkring 18:30
  (Kristian); `vakt` går varje minut utan fel i loggen, men vilken kod
  som går syns inte utifrån. Inte sett på telefonen. **Kanonen på adress 2
  finns inte längre** men står kvar i styrsystemets databas med flit; appen
  hoppar över den och dess gamla larm.
- **Larmlistan är städad (13 december, Kristians beslut).** Två rader
  mötte varje ny medlem som okvitterade larm, eftersom en kvittering bara
  sparas i telefonen (`snokollAck`), aldrig i databasen. (1) **Att bryggan
  går med det skrivande kontot är inget larm längre.** Bryggan skickar
  `meta/skrivkonto` som förut, men appen gör ingen larmrad av det: det
  står som en lugn rad under larmlistan, bara för administratörer
  (`bryggKontoHTML`, den som ser avdelningen Admin), så att avsteget inte
  glöms bort. Raden försvinner av sig själv när bryggan går med
  läs-only-kontot. (2) **En förekomst av ett gammalt fel är dold för
  alla** (`DOLDA_LARM`, `styrLarm`): "Networked Snowgun 1 901 — Fault
  water pressure channel" med starttiden 27/10/2024 09:49:09. Listan
  döljer en förekomst (id och starttid, som bryggan skriver dem), aldrig
  en feltyp: samma fel med en ny starttid visas som vanligt, okvitterat.
  **Lägg bara till en rad där när Kristian sagt det, och dölj aldrig en
  hel feltyp** — då kan ett riktigt tryckfel missas. Den dolda raden
  räknas inte i siffror, märken eller banderoller. "SGC300 0 2 general
  fault" har samma starttid och döljs sedan tidigare av regeln för
  adress 2. Båda raderna har samma sekund, så starttiden kan vara stunden
  då styrsystemet startades om: kommer raden tillbaka med en ny tid efter
  en omstart av styrsystemet får den läggas in på nytt. **Notiserna har
  samma lista** (`DOLDA_LARM` och `larmDolt` i `functions/larm.js`,
  Kristian samma kväll): utan den gick notisen "Larm i styrsystemet" om
  en rad som inte syns i appen, om raden försvann ur styrsystemets lista
  och kom tillbaka med samma starttid. Samma fel med en ny starttid ger
  en notis som vanligt. **Listan och frågan ska stå lika i appen och i
  larmfunktionen**: ändras den ena ska den andra ändras, och ett prov i
  `test/app.test.mjs` jämför dem. Larmfunktionen med listan utlagd
  13 december 17:11 (Kristians ja). Kontrollerat: `vakt` gick varje
  minut utan fel efteråt, och vaktens minne (`/larmlage/minne/larmKanda`)
  har inte längre den dolda raden fast den står i `/live/larm`, så det är
  den nya koden som går. Inte sett: att en notis uteblir på riktigt (det
  kräver att raden försvinner och kommer tillbaka). Ingen knapp för
  att dölja larm är byggd; det är ett möjligt senare steg. Provat med
  prov (också baklänges) och i förhandsvisningen i telefonbredderna med
  de två riktiga raderna inmatade. Appen utlagd 13 december 16:58
  (Kristians ja; bara appen), kontrollerad utifrån: samma fil som i
  repot på båda adresserna, och inloggningssidan öppnas. Inte sett
  inloggad eller på en telefon. När listan lades i larmfunktionen
  ändrades en kommentar i appen (ingen kod), och appen lades ut på nytt
  17:13: samma fil som i repot på båda adresserna.
- **Livemätning av snödjup (RTK) är påbörjad** (28 november), se
  `docs/rtk-livematning.md`. Kristians beslut: all RTK-hantering hör hemma
  här, Snöprognos förblir öppen och ska inte hänvisa till RTK, och barmarken
  flyttas hit. En pistmaskin i vinter, med pucken (SparkFun RTK Facet) på
  taket och en egen bas via onocoy (inte på plats än). **onocoy-uppgifterna
  finns bara i pucken**, som hämtar korrektionerna själv över wifi — aldrig
  i appen, i repot eller under `app/`. Ingen nyckel finns sparad någonstans.
  Första steget är byggt: vyn **Mätprov** (`rtk`), som läser pucken över
  Bluetooth, jämför med barmarken och sparar kontrollpunkter under
  `/pist/kontroll`. Barmarken är räknad mot Swepos (SWEREF 99) och
  livemätningen kommer i den ram som är vald hos onocoy: **ETRS89**
  (ETRF2000, epok 2010,0, onocoys förval för ramen), valt av Kristian
  28 november, och den får inte ändras efter att
  kontrollpunkterna är mätta. Skillnaden ska mätas, och **ingen rättning
  läggs på förrän Kristian bestämt den**. **Barmarken ligger i
  `app/barmark.json`** sedan 29 november (Kristian: den får ligga öppet).
  Snöprognos egen kopia är fryst och tas bort när flytten är klar: lägg
  aldrig in ett pass på två ställen. `BAR_ORIGO` och `BAR_M` måste vara
  samma tal som i Snöprognos, och origo får aldrig flyttas. Marken mellan
  de körda linjerna räknas fram (`barFyll`), rad för rad som `bareFill` i
  Snöprognos: på den riktiga filen ger de samma 8 113 rutor. Förarvyn
  använder den framräknade marken, Mätprov bara mätt mark. Reglerna och appen med Mätprov
  lades ut 28 november kväll (reglerna först) och är kontrollerade utifrån:
  samma fil som i repot, `/pist` stängt för oinloggade, barmarken går att
  hämta. Kristian anslöt den riktiga pucken från sin Android samma kväll:
  Bluetooth, läge och höjdosäkerhet fungerar. RTK-fix, mätning och
  sparande är inte provade (basen saknas). **Datamodellen för maskinens
  mätning** står i `docs/rtk-datamodell.md`, med regler och prov (en
  låtsasmaskin i emulatorn). **Förarvyn är byggd** som vyn `pist` (en
  knapp, tre lampor, djupet stort), provad bara med låtsaspuck: allt som
  ska skickas läggs först i en kö i telefonen (`snokollPistKo`) och tas
  bort när databasen tagit emot det, men **läget köas aldrig** — ett gammalt
  läge som skickas sent skulle se färskt ut. Ett prov i
  `test/regler.test.mjs` skickar appens egna sändningar mot reglerna; ändras
  det ena ska det provet gå igenom. Bara konton under
  `/pist/konton` får mäta, antingen maskinens eget (fast enhet, lösenord)
  eller en medlems (egen telefon; Kristian vill ha båda), läget i `nu`, senaste snöytan per meterruta i `yta`
  (höjd, inte djup), sammanfattning per sträcka i `strack`, och passets
  logg i `passdata`, som bara går att fylla på. Hela rutnätet är cirka
  20 000 rutor och 0,7 MB: **ingen vy får lyssna på hela `yta` som
  förval**, översikten läser `strack`. Reglerna för maskinens grenar och
  appen med förarvyn lades ut 28 november 23:45 (reglerna först),
  kontrollerat utifrån. Kristian provade strax efteråt med den riktiga
  pucken: maskinen upplagd, kontot tillagt, passet skickat och läget
  tillbaka inom en sekund. RTK-fix och riktiga rutor är inte provade.
  **Mer än 60 m från spårlinjen sparas inga rutor och skickas inget läge**
  (`PIST_NARA_M`): ingen ska visa var hen bor för att passet inte stoppades.
  En platta ska ordnas till maskinen, men förarvyn ska också gå på en
  telefon (Kristian, 29 november: på fyrhjulingen och under utvecklingen).
  **Snödjupets färger** är förarnas (6 december, `DJUP_STEG`): målet är
  70 cm, mörkrött under 20 (7 december: i en kris ska det synas var det är
  riktigt dåligt), rött 20–40, gult 40–70, grönt 70–100 och blått över en
  meter, med nyans inom varje steg. De står på ett ställe och gäller förarvyn,
  remsan, kartan och 3D. Grönt, gult och rött är samma färger som
  enheternas lägen på kartan; djupet ritas som linje, enheterna som ringar.
  **Kartan visar snödjupet** per tio meter spår (`snoSegment`, ur
  `pist/strack`, som förarvyn skriver) och pistmaskinen (`pist/nu`).
  Sträckor äldre än ett dygn ritas streckade. Förarvyn har remsan "Framför
  dig" (femton rutor om tio meter i färdriktningen), och sedan 2 december
  kortet "Var du är": hela spåret och en närbild med puckens läge, ritade
  utan bakgrundskarta, också före start och utan korrektioner
  (`pistKartaHTML`). Det körda i passet ritas ur telefonens minne
  (`pist.spar`) och får aldrig sparas eller skickas. Lampan säger "GPS
  utan RTK" när pucken har ett läge utan korrektioner. Utlagt 2 december
  18:07, kontrollerat utifrån; inte provat med den riktiga pucken.
  **Efter premiären 2 december** (`docs/rtk-livematning.md`, "Premiären"):
  i gatan går spåret åt båda hållen med benen 5–8 m isär, och läget
  hoppade mellan dem, så att gästerna såg maskinen "2,1 km från starten".
  Den publika texten har inget avstånd längre, läget håller sig till sitt
  ben (`sparNarmast` med `pist.ben`, byter först vid 4 m skillnad), och
  över ±5 m i sidled (`PIST_OSAKER_M`) är läget "Osäkert läge": inget
  skickas eller markeras. Ingen dödräkning. **Snödjupet i 3D** är vyn
  `sno3d` (MapLibre från cdnjs med kontrollsumma, laddas först i vyn):
  `pist/yta` hämtas en gång när vyn öppnas, aldrig med en lyssnare.
  Den visar senaste ytan per ruta från alla pass; rutor äldre än ett dygn
  tonas ner (`djupTona`, 7 december). **Ytan mellan dragen räknas fram**
  (`snoFyll`, 7 december): pucken sitter över höger band men fräsen
  slätar ut hela bredden, så mellan två mätta linjer i samma pass (högst
  tre timmar emellan, högst 8 m isär) räknas ytan rakt fram med barmarkens
  räkning (`barFyll`), och en äldre mätning där emellan ersätts. Det
  räknas när vyn ritas och **sparas aldrig**: `pist/yta` innehåller bara
  det pucken mätt. Texten säger hur mycket som är mätt och framräknat, och
  "Bara mätt" stänger av det. Inte gjort: ett ensamt drag och ytan utanför
  det yttersta (kräver att varje ruta vet åt vilket håll maskinen stod;
  måtten mätte Kristian 12 december, se "Pistmaskinens mått" där), och schaktning är inte provad mot något facit. Se
  `docs/rtk-livematning.md`, "Ytan mellan dragen räknas fram". Utlagt
  7 december 12:09, kontrollerat utifrån på `snoprognos.firebaseapp.com`
  (samma fil som i repot); `snow.pettersson.app` var spärrad av ett
  webbfilter i nätet datorn satt på. Kristian såg samma dag på telefonen
  att adressen öppnas och att 3D-vyn har valet "Med framräknat".
  Appen och den publika sidan utlagda 3 december 06:10, kontrollerade
  utifrån (samma filer som i repot); inte provat med riktiga mätningar.
  **Telefonen i pistmaskinen** (4 december): Starta ansluter
  pucken och startar passet i ett tryck, förarvyn ansluter själv till en
  puck telefonen redan känner (`puckTyst`, `getDevices()`; med den riktiga
  pucken 4 december fungerade det först med flaggan "Web Bluetooth new
  permissions backend" i `chrome://flags`), och telefonens batteri står bland lamporna
  (`battHTML`). **Puckens batteri går inte att läsa** med SparkFun RTK
  Firmware v4.4: Bluetooth bär bara GNSS-strömmen, och wifi-sidan, som
  visar batteriet, stänger av Bluetooth. Det syns bara på puckens skärm,
  och förarvyn påminner om det ovanför Starta. Pucken stannar på v4.4
  (Kristian, 4 december). Telefonen loggar in med ett eget Google-konto
  som är medlem och får läsa hela Snökoll (Kristian, 4 december); ingen
  inloggning med lösenord för maskinen byggs. Utlagt 4 december 21:34,
  kontrollerat utifrån. Kristian provade samma kväll med den riktiga
  pucken: Starta, anslutningen och telefonens batteri fungerar. Pist kan
  vara startvy per telefon (rutan "Den här telefonen" i Pist,
  `snokollStart`, `startVy`; en larmnotis öppnar ändå larmen) och står som
  en stor knapp överst på Översikt (`pistGenvag`); utlagt 4 december
  23:20, kontrollerat utifrån, och Kristian såg samma kväll att appen
  startar i Pist på hans telefon.
  Uppsättningen av telefonen står i `docs/rtk-livematning.md`.
  Barmarken, kartan och
  remsan lades ut 29 november 06:53 och är kontrollerade utifrån. Provat
  med påhittade värden, inte med riktiga mätningar.
  **Utan korrektioner mäts passet i efterhand** (30 november, inför
  schaktningen 3 december): pucken loggar rådata, läget räknas fram mot
  Swepos som barmarken, och .pos-filen läses in under Pist → "Läs in ett
  efterberäknat pass" (`efterRakna`, `efterBuntar`). Maskinens rättning
  (`dh`, `dn`, `de`) läggs **inte** på en sådan fil: den ligger redan i
  barmarkens system. Tiden på rutor och sträckor är mätningens, aldrig
  inläsningens, och en sträcka med nyare sparad mätning skrivs inte över.
  Varje inläsning blir ett eget pass (`…-e…`). Reglerna låter ett pass
  äldre än två dygn skickas om oförändrat men inte ändras; utan det
  fastnade kön. Provat mot barmarkspasset 16 november (djup 0 cm i median),
  inte mot ett pass från maskinen. Reglerna och appen lades ut 1 december
  05:37 (reglerna först), kontrollerat utifrån, och Kristian såg att
  inloggningen fungerar och att det står "Live"; ingen har läst in en fil
  inloggad än. Ordningen på maskinen står i `docs/rtk-livematning.md`.
- **Basstationen** (10 december, utlagd samma kväll runt 21:45, reglerna
  först): den egna basen vid brunn 7
  sänder från ett låst läge, en uppställning under `/bas`, i stället för
  survey-in vid varje omstart (som flyttade den en meter). Gränssnittet
  bestämdes med sessionen för basens program (repot `kristians_rtk`) och
  står i `docs/rtk-datamodell.md`, "Basstationen"; ändra det inte utan att
  stämma av med den. En uppställning går aldrig att ändra i läge, ram, epok
  eller källa, och ingenting under `/bas` tas bort utom förslagen. Vyn
  Admin → Basstationen (`vBas`) visar basens läge (gammalt efter fem
  minuter, `BAS_GAMMAL_MS`), uppställningen som gäller, en ny (två tryck,
  avslutar den gamla i samma skrivning), inmatningen, förslagen, alla
  uppställningar och basens konto. Kontrollpunkter och startade pass får
  fältet `bas` = "bas1/{id}" (`basAktiv()`); efterberäknade pass inte.
  Kalibreringen sparas under Mätprov (`basKalibSpara`), bara av
  administratörer, och lägger ingen rättning på något. Provat med prov och
  baklänges, i emulatorn (också appens egna skrivningar) och i
  telefonbredd i `?demo=admin`; inte med den riktiga basen. Kontrollerat
  utifrån efter utläggningen: utan inloggning ger `/bas` 401 och `/publikt`
  går att läsa, bryggan skrev vidare, och appen är samma fil som i repot på
  båda adresserna. Basens program (UM982 och ESP32) är byggt men inte
  installerat; basens konto är inte upplagt och ingen uppställning finns än.
- **Utbyggnaden är utlagd sedan 9 december runt 06:35** (reglerna först,
  sedan funktionerna och appen): förarpanelen, startmenyn, rollerna,
  mobilnumren och integritetssidan. Kontrollerat utifrån: utan inloggning
  ger allt 401, också `/atkomst`, `/ansokan` och `/kontakt`, och
  `/publikt` går att läsa men inte skriva; de utlagda filerna är samma som
  i repot på båda adresserna; `ansokanvakt` gick utan fel de första
  körningarna, och den publika sidan var orörd. Kristian provade samma
  morgon: det står "Live" och klockan går, en ansökan som volontär kom
  fram, notisen till administratören öppnade appen, godkännandet
  fungerade och provnotisen kom. Inte provat på riktigt: Facebook
  (Meta-appen finns inte), att ta bort sitt nummer och sitt konto,
  rensningen (går första gången 1 januari) och förarpanelen med den
  riktiga pucken. Planen står i `docs/plan-utbyggnad.md` och
  utläggningen i `docs/roller-och-atkomst.md`.
- **Gamla Pist är borta (12 december).** Förarpanelen är vyn man mäter
  i ("väldigt uppskattad", Kristian 12 december), och vyn `pist` med
  `vPist`, skissen "Var du är" (`pistKartaHTML`), remsan "Framför dig",
  kortet "Det medlemmarna ser", `battHTML` och knappen på Översikt
  (`pistGenvag`) finns inte längre. Det som står om dem längre upp är
  historik. `go('pist')` och en sparad startvy `pist` leder till
  panelen (`vyRatt`, `startVy`). Det som bara fanns i gamla Pist har
  flyttat: "Släng dem" för ett annat kontos osända mätningar
  (`pistKoHTML`) och "Ditt id" till Inställningar, kortet "Det
  allmänheten ser" till Efter passet, och till panelen varningen när
  det publika nekas (lampa och ett meddelande per pass), påminnelsen om
  puckens batteri (rutan före start), "står som spårat för gästerna"
  (passets rad bland lamporna), "Barmarken är framräknad här" (lampan
  RTK-fix) och Avsluta passet för ett pausat pass (panelens meny; utan
  den krävdes pucken för att bli av med passet). Att ansluta bara
  pucken görs i Mätprov. Översikt har inte längre knapparna Pist,
  Mätprov och Medlemmar, och kartans förklaring ligger bakom "?".
  I liggande telefon ryms inte tre stycken i panelens ruta före start,
  så förklaringen till knappen göms där. Provat med prov (varje ny sak
  borttagen en i taget fäller minst ett) och mätt i 320–412 och
  liggande; inte i maskinen. Utlagt 12 december 18:22, kontrollerat
  utifrån. Inte sett: att maskinens telefon, som hade Pist som startvy,
  öppnar panelen.
- **Förarpanelen** är vyn `panel` (till 12 december ett prov bredvid
  gamla Pist): förslag 6
  ovanpå samma mätning (`pistStarta`, `pistStoppa`, kön och sändningarna
  är desamma, och ett prov kräver att panelens knappar skickar detsamma
  som mätmotorns egna funktioner).
  Den nås från rutan Pistmaskin. Uppdragsknapparna startar passet; stopp
  och byte kräver två tryck inom tre sekunder, och ett byte ger ett nytt
  pass med pucken kvar (`pistStoppa(true)`). Kartan hämtar `pist/yta` en
  gång när vyn öppnas, aldrig med en lyssnare, och passets egna rutor
  ligger ovanpå ur minnet (`fp.egna`, sparas och skickas aldrig). Mätaren
  visar bara det pucken mäter med RTK-fix. **Telefonens GPS är reserv**
  när pucken varit tyst i tio sekunder under ett pass: den ligger bara i
  `fp.tel`, läses bara av `fpLage` och får aldrig skrivas till `puck.gga`
  eller skickas. `puckTappad` letar vidare var 20:e sekund under ett pass.
  **Zoomknapparna räknas i brunnar** (Kristian,
  9 december: "1 prick ska ge motsvarande en brunn, 3 prickar tre
  brunnar"): "1" visar en brunn fram och "3" tre, räknat ur medianen av
  stegen mellan brunnarna längs varvet (`fpBrunnSteg`, 73 m, och
  `fpFram`), aldrig fasta meter. Medianen, eftersom spåret har långa
  sträckor utan brunnar. Utan läge visar kartan hela spåret vilket läge
  man än valt: då lyser "Hela" (`fpNivaVisad`), valet är inringat och ett
  tryck säger varför. En knapp får aldrig lysa som vald när kartan visar
  något annat. Utlagt 9 december 08:27, kontrollerat utifrån; Kristian
  provade i `?demo` på telefonen samma förmiddag. **Kartans håll följer
  maskinens front** (12 december, `fpHall`; utlagt 15:50, kontrollerat
  utifrån, inte provat i maskinen): en backning
  vänder inte kartan, en vändning gör det. Pucken sitter över höger band,
  och vändningar på stället känns igen på att pucken svänger ut åt
  vänster: flyttas pucken måste `FP_VAND_SIDLED_M` ses över. Se
  `docs/rtk-livematning.md`, "Kartans håll i förarpanelen". **Går
  enhetens klocka mer än en minut fel mäts och skickas inget** (16 december,
  `klockLage`: databasens `.info/serverTimeOffset` och GGA-radens
  GPS-tid; plattan i maskinen gick troligen 8½ minut före 15 december), och
  ligger pucken mer än tio sekunder efter är läget gammalt. Utlagt
  16 december runt 07:55 (Kristians ja), kontrollerat utifrån: samma fil
  som i repot på alla tre adresserna. Se
  `docs/rtk-livematning.md`, "Kvällspasset 15 december". Markera finns inte i
  panelen. Uppspelning av .pos i `?demo` är inte byggd. Provat med
  låtsaspuck och i telefonbredderna; inte med riktig puck, RTK-fix eller i
  maskinen. Se `docs/forslag-forarvy.md`, "Byggd som provvy i Snökoll".
- **Startmenyn och avdelningarna.** I telefonen öppnas appen i
  startmenyn (vyn `start`): kartan, raden "Läget nu", larmen, och rutorna
  Snösystem, Pistmaskin, Snöplanering, Bemanning, Admin och Min profil.
  Varje avdelning har sin rad längst ner, och Meny uppe till vänster
  leder hem. På bred skärm finns ingen startmeny: sidomenyn har
  avdelningarna som rubriker. Vyerna står i `VY` och avdelningarna i
  `AVD`. **Vem som ser vad avgörs i `farSe()`, och vem som får skriva i
  `farSkriva()`, och ingen annanstans** — lägg aldrig en rollfråga i
  `buildNav`, `vStart` eller en vy. Pistmaskin har Förarpanelen
  (`panel`), Efter passet (`efter`) och Inställningar (`pistinst`, med
  Mätprov under); mätmotorn går vilken vy man än står i (ett prov
  jämför sändningarna).
  Admin har Ansökningar (`ansok`), Åtkomst (`atkomst`), Medlemmar,
  Anslagstavlan (`anslag`), Pistmaskinen (`maskin`), Basstationen (`bas`)
  och Besök (`besok`). Snöplanering har
  Körfönster, Snödjup (`snodjup`) och 3D. Bemanning är en sida som säger
  att funktionen kommer. Startvyn per telefon: Startmenyn (förval),
  Kartan, Förarpanelen.
- **Bemanningen är ett förslag, inte en funktion** (12 december). I dag
  bokas passen för snöproduktionen i kommentarerna under ett inlägg i
  Facebook-gruppen, och en tumme upp från en admin betyder bekräftat.
  Förslag 8, `forslag/bemanning.html`, är en klickbar skiss i två delar
  (det en medlem eller volontär ser, och det admin ser; knappen överst
  växlar), i Snökolls utseende. Beskrivningen står i
  `docs/forslag-bemanning.md` och går att läsa i skissen bakom "Om
  förslaget": de två ändras tillsammans (ett prov jämför rubrikerna).
  **Beslutat av Kristian 12 december 2026: loggen är en per arbetsperiod,
  inte en per pass.** Det som inte är bestämt står i beskrivningen.
  **Alla namn i skissen är påhittade**: den första skissen hade riktiga
  personer ur gruppens schema, och sådana får aldrig läggas in (prov i
  `test/sw.test.mjs`). Sidan Bemanning i appen är oförändrad, och inget i
  reglerna eller funktionerna är byggt. Inlagt 13 december, provat i
  förhandsvisningen i telefonbredderna med båda rollerna. Utlagt på
  förhandslänken 13 december 07:22 (Kristians ja), kontrollerat utifrån:
  samma filer som i repot, och Snökoll orört. Inte sett i en riktig
  telefon.
- **Öppettider och stängningar är ett förslag, inte en funktion**
  (13 december). Kristian: spåret skulle stänga 20:00 och öppna på tisdag
  morgon för snöproduktion, och det behövs ett sätt att hantera avvikelser
  från de ordinarie tiderna (snöbrist, snöproduktion, evenemang, pistning).
  **Det som är utlagt har öppettiden som ett fast tal i Spårkartans kod**
  (`OPPET`, 06–22, i `publik/rakna.js`), som styr raden om läget, rutan
  Öppet, skidvädret och åkaren, och en stängning går där bara att skriva
  som ett meddelande på anslagstavlan. Förslag 9, `forslag/oppettider.html`, är en klickbar skiss
  i två delar (det en administratör gör på anslagstavlan, och raden en gäst
  ser överst på Spårkartan; knappen överst växlar, och skissens klocka går
  att flytta). Beskrivningen står i `docs/forslag-oppettider.md`, också vad
  som behöver ändras i de riktiga delarna om förslaget antas, och går att
  läsa i skissen bakom "Om förslaget": de två ändras tillsammans (ett prov
  jämför rubrikerna, och ett annat kör skissens räkning). **Beslutat av
  Kristian 13 december 2026:** en stängning gäller hela spåret eller delar
  av det, som ett val när den läggs in; vilka delar anges inte (den egna
  raden finns för det). Evenemang har båda fallen, och detsamma kan gälla
  snöproduktion. Pistning gäller alltid hela spåret och görs nästan alltid
  efter stängning. Är delar stängda står spåret som öppet ("Delvis öppet
  till 22"); bara en stängning av hela spåret ger "Stängt". Bara
  administratörer stänger spåret och ändrar de ordinarie tiderna. En notis
  går när stängningen börjar, inte när den läggs in (i förväg används ett
  vanligt meddelande på anslagstavlan), och när en pågående stängning
  förlängs eller spåret öppnas igen; raden på Spårkartan förvarnar ändå.
  "Säsongen är slut" är en egen anledning. En stängning utan öppningstid
  påminner administratörerna efter tre dygn och sedan var tredje, tills
  säsongen är slut. Stängningen står först när inget är spårat. Alla
  frågor skissen ställde är besvarade; besluten står med Kristians ord i
  beskrivningen. Inget i `app/`, `publik/`, reglerna eller funktionerna är
  ändrat. Provat 13 december i förhandsvisningen i telefonbredderna.
  Utlagt på förhandslänken 13 december 10:44 (Kristians ja) och på nytt
  efter varje senare beslut samma dag, kontrollerat utifrån: samma filer
  som i repot, och Snökoll orört. Inte sett i en riktig telefon.
  **Kristian godkände förslaget 13 december och bygget har börjat**, i
  etapper: (1) reglerna för `/publikt/oppet`, (2) räkningen i
  `functions/oppet.js`, (3) Snökoll och (4) Spårkartan. **Etapp 1–4 är
  utlagda sedan 13 december 13:27** (Kristians ja; reglerna 13:24,
  Snökoll 13:25, Spårkartan sist), kontrollerat utifrån: utan
  inloggning går `/publikt/oppet` att läsa men inte skriva och allt
  annat ger 401, bryggans hjärtslag gick framåt efteråt, de utlagda
  filerna är samma som i repot på alla fyra adresserna, och Spårkartan
  visade "Öppet till 22" utan fel i konsolen. Grenen `/publikt/oppet`
  var tom då. En stängning lades in på riktigt samma dag 13:29
  (snöproduktion, hela spåret, till onsdag 06:00), och Spårkartan visade
  den utifrån 13:45: "Stängt – öppnar onsdag 06", "Snöproduktion pågår."
  och rutan Öppet "Stängt". **Inte sett av mig: Snökoll inloggad, eller
  något på en telefon.** **Etapp 5, notiserna och påminnelsen, är utlagd
  sedan 13 december 13:49** (Kristians ja): se nedan. **Etapp 3 och 4
  hör ihop** (reglerna först, sedan
  appen, Spårkartan sist): appen säger "Gästerna ser det direkt", och
  det stämmer bara när Spårkartan läser stängningarna. I Snökoll står tre kort överst i Admin → Anslagstavlan
  (Spåret just nu, Stängningar, Ordinarie öppettider; `opKortHTML`), och
  rutan Stäng spåret (`opOppna`, `opBladHTML`, `opSpara`). Bara
  administratörer (`farStanga`); korten finns inte i Efter passet. Öppna
  nu sätter stängningens sluttid till nu (två tryck), bara en stängning
  som inte har börjat går att ta bort, och Ångra skriver tillbaka det
  som stod förut den närmaste minuten. Går den publika delen inte att
  läsa är läget okänt och inget går att ändra. Valet om notis ligger
  bakom `OP_NOTIS_PA` (`true` sedan etapp 5). Räkningen
  står i appen mellan `RAKNINGEN-BORJAR` och `RAKNINGEN-SLUTAR`,
  kopierad ur `functions/oppet.js`: ändra där och kopiera hit (ett prov
  jämför). `?demo=admin` har ett påhittat exempel (`opDemo`) som bara
  ändras på skärmen. Provat med prov (också appens skrivningar mot
  reglerna, och baklänges) och i förhandsvisningen i telefonbredderna i
  `?demo=admin`; inte inloggad och inte på en telefon. **Spårkartan**
  (etapp 4) läser `/publikt/oppet` och räknar med `publik/oppet.js`, en
  kopia till; det fasta talet `OPPET` är borta. Raden om läget står först
  på sidan, före meddelandena, och en stängning av hela spåret står före
  pistmaskinen och före "Inget är spårat just nu" (`lageText`). Går den
  publika delen inte att läsa står det "Okänt just nu", aldrig "Öppet"
  (`kand()` i `publik/sida.js`). Rutan Öppet, åkaren och skidvädret
  följer stängningarna av hela spåret; är bara delar stängda räknas
  spåret som öppet. Se `docs/publik-sida.md`, "Öppettider och
  stängningar". Provat med prov, baklänges och i telefonbredderna i
  `?demo`; inte med en riktig stängning och inte på en telefon. Ett prov
  i emulatorn tar appens stängning hela vägen: skriven som administratör,
  läst utan inloggning och räknad av Spårkartans kod till samma rubrik.
  Skissens text under "Om förslaget antas" säger sedan 13 december att
  allt är byggt och utlagt; den texten lades ut på förhandslänken
  13 december 15:05 (Kristians ja), kontrollerat utifrån: alla 15 filerna
  är samma som i repot, och Snökoll och Spårkartan är orörda.
  **Etapp 5: notisen till gästerna och påminnelsen** (utlagt
  13 december: funktionerna 13:48, sedan Snökoll och Spårkartan 13:49).
  Kontrollerat utifrån: de utlagda filerna är samma som i repot på alla
  fyra adresserna, service workern är version 9, och `oppetvakt` är
  skapad. Stängningen som låg inne sedan 13:29 var yngre än två timmar,
  så gästvaktens första körning skickade "Sparbanksspåret är stängt"
  till 11 telefoner 13:53, utan fel (loggen), och minnet sparades.
  Kristian fick notisen på sin telefon samma eftermiddag.
  **Inte sett:** en ändrad öppningstid eller en
  öppning i förtid på riktigt, påminnelsen (ingen stängning utan
  öppningstid finns, och `oppetvakt` hade inte gått sin första körning),
  och att service workern installeras från de riktiga adresserna:
  förhandsvisningens webbläsare vägrar hämta service workrar utifrån
  (också Spårkartans, som inte är ändrad i sak), men samma fil
  installeras och blir aktiv på `localhost:8000`. `gastvakt` (`functions/gast.js`, `bedomStang`) skickar en
  notis när en stängning BÖRJAR, aldrig när den läggs in, igen när
  öppningstiden ändras medan den pågår, och när spåret öppnas i förtid.
  En stängning som slutar när den skulle ger ingen notis. Minnet ligger
  i `/gastlage/stang`, och bara stängningar som pågår står där: en som
  tas bort eller flyttas före starten ger därför ingenting vid den gamla
  tiden. **En stängning som bara ligger utanför de ordinarie
  öppettiderna ger ingen notis** (`marks`; pistning 22–06 skulle annars
  plinga varje kväll), och inte heller en där valet är avbockat. Appen
  har samma fråga i `opMarks`, så att kvittensen bara lovar de notiser
  vakten skickar: ändras den ena ska den andra ändras (ett prov jämför).
  Notisen om nyspårat säger stängningen i stället för vädret när hela
  spåret är stängt nu eller kl 06 den morgon vädret gäller. Påminnelsen
  är en egen funktion, `oppetvakt` (`functions/paminn.js`, var 30:e
  minut): en stängning utan öppningstid ger administratörerna en notis
  efter tre dygn och sedan var tredje, bara 08–20 svensk tid, räknat
  från det senaste av början, senaste ändringen och förra påminnelsen.
  "Säsongen är slut" påminner aldrig och tystar allt annat. Minnet
  ligger i `/oppetlage`, som ingen regel öppnar. Notisen har `vy:
  "anslag"` och öppnar `./#anslag` (`app/sw.js`, version 9; en telefon
  med den äldre service workern öppnar larmen i stället). Ingen regel
  är ändrad. Provat med prov, baklänges och i emulatorn; **ingen notis
  hade gått ut på riktigt före utläggningen**. Utläggning: funktionerna först
  (`oppetvakt` är ny), sedan appen, och Spårkartan, där rutan Notiser nu
  säger att notiserna också gäller stängningar (`publik/notis.js`; den
  texten är inte sedd i förhandsvisningen, där notiser är avstängda).
  Spårkartans spärrlista tillåter inte att sidan visas i en ram (`child-src
  blob:`): mät den i telefonbredd med förhandsvisningens egen bredd
  (`resize_window`), inte i en `iframe`. Räkningen ska stå lika,
  tecken för tecken, där den används (appen, Spårkartan, funktionerna),
  och räknar alltid i svensk tid, aldrig med datorns egen klocka. Skissen
  i `forslag/` är facit: ett prov jämför den riktiga räkningen med
  skissens, stund för stund i tre veckor. Ändras räkningen ska skissen
  eller provet ändras med flit, inte tyst.
- **Roller och åtkomst per konto** (`docs/roller-och-atkomst.md`):
  `admin`, `medlem` och `volontar`. Volontären ser Snösystem och
  Snöplanering men ändrar ingenting och ser inte Admin. I Pistmaskin når
  volontären bara följ-vyn (`folj`, 26 december).
  Volontärer och medlemmar loggar in med Google, eller med e-post och
  lösenord, och står under `/atkomst/{uid}`; **administratörer loggar
  bara in med Google och står bara i `/members`**. Medlemslistan gäller
  först, och dess regler är oförändrade. Den som saknar åtkomst får sidan
  Sök behörighet (`/ansokan/{uid}`), och en administratör godkänner
  under Admin → Ansökningar. Mobilnummer (önskat sedan 14 december, för
  bemanningen, men inget krav; bara det egna; vilka fler som ska se
  numren är inte bestämt, se `docs/roller-och-atkomst.md`, "Mobilnumren")
  ligger under `/kontakt/{uid}`: numret läses bara av personen själv och
  administratörerna och får aldrig stå under `/publikt`, i en notistext,
  i en logg eller i `app/index.html`. Larmen är ett val per telefon
  (`larm` under `/notis`): saknas valet får medlemmar larmen och
  volontärer inte, så **appen får aldrig skriva `larm: false` som
  förval**. **E-post och lösenord** (Kristian, 13 december: "de som
  saknar google konto", främst på iPhone; Facebook och Apple valdes
  bort) ligger under Google-knappen på inloggningssidan (`epHTML`,
  `epSkicka`, `window.epostGor`): logga in, skapa konto, glömt
  lösenordet. Ett nytt konto får ett mejl med en länk, och sidan
  Bekräfta din e-postadress (`bekraftaHTML`, läget `bekrafta`) släpper
  ingen vidare förrän adressen är bekräftad: `borja()` stannar där innan
  något frågas i databasen, och intyget tvingas fram på nytt efter
  bekräftelsen (`getIdToken(true)`), eftersom reglerna läser
  `email_verified` ur det. **I reglerna är ett lösenordskonto med
  bekräftad adress en person, som bara kommer in via `/atkomst`, och ett
  utan bekräftad adress en fast enhet** (maskinen via `pist/konton`,
  basen via `bas/konton`; bryggan känns igen på sitt uid). Ett
  lösenordskonto kommer aldrig in via `/members`, vilken adress det än
  har. `functions/atkomst.js` (`harVag`) har samma fråga: ändras den
  ena ska den andra ändras. Lösenordet sparas aldrig i appens läge och
  ritas aldrig i sidan (`epSag` rör bara beskedet och knappen), och fel
  adress och fel lösenord ger samma besked. Inloggning med bara en länk
  i mejlet (passwordless) används inte: länken loggar in i Safari, medan
  appen på hemskärmen på en iPhone har eget minne och förblir utloggad.
  Byggt 13 december, provat med prov (också baklänges), i emulatorn och
  i telefonbredderna. **Utlagt 13 december kväll** (Kristians ja):
  reglerna runt 20:35, funktionerna 20:38 och appen 20:46. Kontrollerat
  utifrån: de utlagda reglerna är samma som filen i repot, utan
  inloggning ger allt utom `/publikt` 401, bryggan skrev vidare, `vakt`
  gick varje minut utan fel efteråt, de utlagda filerna (också
  `villkor.html` och `integritet.html`) är samma som i repot på
  `snow.pettersson.app` och `snoprognos.web.app`, och inloggningssidan
  visar knappen och formuläret. `snoprognos.firebaseapp.com` gick inte
  att nå från datorn den kvällen (Windows kunde inte kontrollera
  certifikatet mot spärrlistan), så den adressen är inte sedd. I
  Firebase-konsolen såg Kristian samma kväll att Enable create (sign-up)
  är ibockad, och bland kontona fanns tre med lösenord: bryggans, basens
  (`.invalid`-adress, kan aldrig bekräftas) och ett från 16 november som
  aldrig loggat in. **Provat på riktigt 14 december** (Kristian): skapa
  konto, mejlet, bekräftelsen, ansökan, godkännandet och inloggningen
  fungerar, och provkontot står i Åtkomst som medlem med vägen "E-post
  och lösenord". Det första mejlet hamnade i Gmails skräppost, så mejlen
  skickas sedan 14 december från `pettersson.app` med avsändarnamnet
  Snökoll (Firebase-konsolen → Authentication → Templates → Customize
  domain; raderna ligger hos Cloudflare). **Domänen har en enda SPF-rad
  som täcker både Cloudflare Email Routing och Firebase: lägg aldrig in
  en andra `v=spf1`-rad, lägg till i den som finns.** Ingen DMARC-rad
  finns. Inte sett: var ett mejl från den nya avsändaren hamnar hos en
  ny mottagare. Inte provat: Glömt lösenordet, iPhone, Messenger och att
  ta bort ett lösenordskonto. Se `docs/roller-och-atkomst.md`,
  "Avsändaren för mejlen".
  Facebook-knappen ligger kvar bakom `FACEBOOK_PA`, som är `false`:
  Metas krav för att öppna appen för alla (verifiering av klubben och
  granskning) var för tunga, se `docs/meta-app-facebook.md`. Meta-appen
  skapades 13 december och är opublicerad, Facebook är inte påslaget i
  Firebase, och provlänken `?prova=facebook` är borttagen. Kontot går bara
  att ta bort strax efter en inloggning; appen kontrollerar det innan
  något tas bort. Funktionerna `ansokanvakt` (notis till
  administratörerna, var femte minut) och `rensning` (den 1:a varje
  månad, tolv månader utan användning) ligger bredvid `vakt` och
  `gastvakt`. En notis med `vy: "admin"` öppnar `./#admin`
  (`app/sw.js`, version 8; version 9 lägger till `vy: "anslag"`, se
  öppettiderna). `?demo` visar exemplet som en vald roll
  (Min profil, eller `?demo=volontar`, `?demo=admin`, `?demo=sok`).
  Provat med prov, i emulatorn och i telefonbredderna, och efter
  utläggningen 9 december av Kristian (ansökan, notisen, godkännandet);
  se punkten om utläggningen ovan för det som inte är provat.
- **Bakåt** (utlagt 9 december 07:33, kontrollerat utifrån: samma fil
  som i repot på båda adresserna). Androids bakåtknapp stängde appen, och det gick inte att
  backa ur förarpanelen (Kristian, 9 december). Nu har varje steg en post
  i webbläsarens historik (`bakNav`, `bakPop`): startmenyn ligger
  underst, en vy i en avdelning ovanpå, och flikarna inom avdelningen
  byter ut den posten, så att bakåt leder till startmenyn och inte genom
  varje flik. En vy i en annan avdelning och en enhet läggs ovanpå: bakåt
  leder dit man kom ifrån. Meny hoppar ner till botten. Ett öppet ark
  (historikrutan, en förklaring, panelens ark) har en egen post, så bakåt
  stänger arket. Öppnas appen direkt i en vy (startvyn per telefon, en
  notis) läggs startmenyn under vid första trycket. För iPhone, som
  saknar knappen: en pil "Bakåt" bredvid Meny när bakåt leder någon
  annanstans än till startmenyn, och en rund knapp under klockan i
  förarpanelen (`tillbaka()`). Kristian provade på sin telefon samma
  morgon: bakåtknappen fungerar. Inte provat på en iPhone, där det är
  svepet från kanten och de synliga knapparna som gäller.
- **Den publika delen, `/publikt`, är utlagd sedan 1 december 17:40**
  (reglerna först, sedan appen), kontrollerat utifrån: utan inloggning går
  `/publikt` att läsa men inte skriva, allt annat ger 401, sidan är samma
  fil som i repot och bryggan skrev vidare. Kristian provade samma kväll:
  snötemperaturen sparades och syntes i båda korten. Maskinens sträcka och
  tiderna för spårning är inte provade på riktigt (det kräver ett pass vid
  spåret).
  Kristians beslut samma dag: pistmaskinen får visas för allmänheten (den
  som inte vill synas startar inte passet), och snötemperaturen rapporteras
  från förarvyn. Det är det enda i databasen som går att läsa utan
  inloggning, och där står bara fyra saker: `maskin/{maskin}` = sträckans
  nummer (tio meter) och uppdraget medan ett pass går, **aldrig ett läge**;
  `strack/{nr}` = när sträckan senast spårades och pistades (bara uppdragen
  Spåra och Pista, och bara inom tio meter från spårlinjen, `PUB_SPAR_M`);
  `snotemp/{brunn}` = grader och tid, utan vem som mätte;
  `anslag/{id}` = anslagstavlans meddelanden med start- och sluttid, som
  bara administratörer skriver (rutan Anslagstavlan i vyn Pist; text från
  användare visas alltid som text; utlagt 1 december 22:04; Kristian satte
  upp de två första meddelandena samma kväll).
  **Dela till Facebook** (11 december, Kristian valde delningsrutan före
  att publicera via Metas API; utlagt 11 december 15:27, kontrollerat
  utifrån, provat på telefon samma dag): administratörer, och bara de,
  har knappen Dela vid ett meddelande. Snökoll publicerar ingenting själv:
  texten med länken `https://skidspar.pettersson.app/?fb` kopieras (Facebook
  tar inte emot förifylld text), och bilden går genom telefonens
  delningsruta. Bilden ritas om till högst 2048 punkter, och
  `jpegMetadata` vägrar allt som fortfarande bär Exif, XMP eller IPTC
  (platsen). Den sparas ingenstans, och Spårkartan visar ingen bild: Kristian
  vill inte ha det än, det blir mer att skrolla (11 december). Besöksräkningen
  läser `?fb` (11 december): spårkartan skickar ordet med första besöket
  och tar bort det ur adressen, funktionen räknar det som källan `fb`
  (`MARKEN` i `functions/besok.js`), och vyn Besök visar det som Klubbens
  länk på Facebook. Ordet står på tre ställen som måste vara lika:
  `DELA_LANK`, `BES_LANK` och `MARKEN`. Appen och spårkartan med detta är
  utlagda, kontrollerat utifrån 12 december (samma filer som i repot).
  Funktionen `besok` med detta är också utlagd: Kristian öppnade länken i
  telefonen 12 december, och besöket kom under Klubbens länk på Facebook.
  Direkt publicering kräver en egen Meta-app för sidan (den går inte att
  kombinera med inloggningens) och är bara utredd.
  En spårning kan också skrivas in för hand (rutan "Skriv in en
  spårning" i vyn Pist: hela varvet eller från brunn till brunn, åt båda
  hållen; `handSegment`, `sparHandSpara`; utlagt 1 december 22:26, inte
  provat inloggad). Sedan 5 december också "Samma som sist" (sträckorna i
  den senaste omgången som står som spårad, `pubSenast`), och tiden står
  på nu men går att ändra; utlagt 5 december 09:26, kontrollerat
  utifrån, inte provat inloggad. Förarvyn skriver
  det (`pubMaskinSand`, `pubMarkera`, `snotempSpara`) och visar det i
  kortet "Det allmänheten ser". **Inget av det publika läggs i kön med
  mätningarna**: säger databasen nej till det publika får mätningen aldrig
  stanna. Maskinens ställe köas aldrig; sträckornas tider väntar i minnet
  och bär mätningens tid. Lägg aldrig något från styrsystemet, ett namn
  eller ett läge under `/publikt`.
  Se `docs/rtk-datamodell.md`, "Den publika delen".
- **Den publika sidan för gästerna är utlagd sedan 1 december 20:07**, på
  en egen webbplats i samma Firebase-projekt (`skidspar-lidkoping`,
  https://skidspar-lidkoping.web.app), kontrollerad utifrån; Snökoll var
  orörd efteråt. Adressen **https://skidspar.pettersson.app** kopplade
  Kristian samma kväll, och den fungerar sedan 21:40 (kontrollerad
  utifrån). Så här är den gjord:
  `publik/`, gjord ur förslag 5 (spårkartan). Karta, höjdprofil, var
  pistmaskinen är, vad som är spårat (blått på kartan, mot hela
  anläggningen i grått; bara den senaste omgången står som spårad, i
  högst sju dygn (Kristian, 16 december; utlagt samma morgon, och sidan
  sa då "0,5 av 2,3 km är spårat" som "Senast spårat"); är inget spårat står
  det "Inget är spårat just nu" och inte "Öppettid"), väder och
  snötemperatur. Pistningen redovisas inte för gästerna (Kristian,
  1 december). Den
  läser `/publikt` med en öppen läsning utan inloggning och skriver
  ingenting. Går databasen inte att läsa står det "Okänt", aldrig "Inget
  registrerat". `?demo` visar påhittade värden, märkta. Sökmotorer får
  hitta sidan (Kristian, 2 december: inget `noindex`; utlagt 06:20,
  kontrollerat utifrån), men `publik/robots.txt` håller `?demo` utanför.
  Säkerhetsgenomgången samma dag, och det som är kvar att skärpa, står i
  `docs/publik-sida.md`. Den ska ligga på en
  **egen webbplats i Firebase, skild från Snökoll**, med en egen underadress
  till pettersson.app tills klubbens webb tar över. **Lägg aldrig ut den
  utan "site" i `firebase.publik.json`: då skrivs Snökoll över.** Där står
  `skidspar-lidkoping`, och ett prov vakar över raden. Adressen blir
  **https://skidspar.pettersson.app** (Kristian, 1 december; namnet säger
  inte vilket spår, så fler skidspår ryms där om klubben vill). Stegen och det som är
  kvar att bestämma står i `docs/publik-sida.md`.
  **Notiser till gästerna** (5 december,
  `docs/publik-sida.md`, "Notiser"): en när en omgång spårning är klar
  (inte pistning), med vädret kl 06 nästa morgon, och en när ett
  meddelande börjar visas på anslagstavlan, en gång. Telefonen loggar in
  anonymt och sparar bara sin notisadress under `/publikNotis/{uid}`;
  molnfunktionen `gastvakt` (`functions/gast.js`, var femte minut, skild
  från larmvakten) skickar med Web Push. Den hemliga nyckeln
  (`GAST_VAPID_PRIVAT`) finns bara som hemlighet i Firebase. Före
  utläggningen: anonym inloggning på, skidspar-adresserna i API-nyckelns
  webbplatslista, hemligheten satt; sedan reglerna, funktionerna och sidan.
  Hemligheten, reglerna och `gastvakt` lades ut 5 december 09:53 (efter
  Kristians ja), kontrollerat utifrån: adresserna och `/gastlage` ger 401
  utan inloggning, bryggan skrev vidare, och vaktens första körning gick
  utan fel. Kristian lade till skidspar-adresserna i API-nyckeln och slog
  på Anonymous, och den publika sidan med rutan lades ut 14:20,
  kontrollerad utifrån (samma filer som i repot på båda adresserna,
  spärrlistan i svaret, inga fel i konsolen, Snökoll orörd). Kristian slog
  på notiserna samma eftermiddag på en Android och en iPhone, och båda
  adresserna sparades. Ingen notis har gått ut från vakten än.
- **Prognosloggen** (14 december, `docs/prognoslogg.md`): jämförelsen av
  våttemperaturen samma dag (`snowgun-forecast/matdata/vattemp-jamforelse/rapport.md`,
  inte i git) visade att Snöprognos i median bara är 0,16 °C för varm vid
  spåret men 1–2 grader fel vissa timmar, mest för att spåret är kallare än
  stan. **Kristian avböjde att rätta prognosen mot kanonernas nuläge och att
  visa "osäkert" vid startgränsen**; i stället sparas yr, SMHI och
  Open-Meteo några veckor. Molnfunktionen `prognoslogg`
  (`functions/prognoslogg.js`) går tjugo över varje timme och sparar de
  första 48 timmarna (luft, fukt, tryck och när prognosen gjordes) under
  `/prognosLogg/{källa}/{timme}`, som ingen regel öppnar. yr:s anrop bär
  avsändaren `Snokoll https://snow.pettersson.app`, de andra inget. Runt
  10 MB per säsong. Provad med prov (också baklänges) och mot riktiga svar
  från yr och SMHI. **Utlagd 14 december 21:39** (Kristian, `firebase
  deploy --only functions`; regeln för grenen följer med nästa utläggning
  av reglerna, den ändrar inget i sak). Kontrollerat: första körningen
  22:20 sparade alla tre (48 timmar var, runt 840 byte per rad, inga fel i
  `senast` eller i loggen), och larmvakten gick varje minut efter
  utläggningen. Open-Meteos rad var då gjord 16:00 svensk tid: körningen
  kl. 18 UTC kom aldrig in den kvällen.
- **Plattan i maskinen** (16 december, `docs/rtk-datamodell.md`,
  "Plattan i maskinen"): den lånade Zebra ET80 i pistmaskinen skriver
  var den är till `/pist/enheter/{maskin}`, direkt och sedan högst var
  femte minut medan appen är igång och har nät (`enhSkicka`). Bara en
  enhet som markerats som maskinens platta under Pistmaskin →
  Inställningar (`snokollPlatta` i telefonens minne) skickar, aldrig en
  medlems egen telefon för att kontot får mäta. Platsen från pucken när
  den har ett läge, annars från `navigator.geolocation`, och då bara med
  lov som redan getts: appen frågar aldrig av sig själv, så att föraren
  aldrig får en ruta. ET80 har troligen ingen GPS, så Windows plats är en
  gissning ur wifi och IP. Batteriet följer med. Bara administratörer
  läser (Admin → Pistmaskinen och en lila prick på kartan). Reglerna
  kräver **inte** att maskinen är aktiv: försvinner plattan stängs
  maskinen av och plattan syns ändå; tas kontot bort slutar den. `pt`
  (platsens tid) får vara högst en kvart gammal, så att en skrivning som
  Firebase köat utan nät inte ser färsk ut. Integritetssidan säger det
  sedan samma dag. **Inget larm är byggt**: gränserna (avstånd, tystnad)
  väntar på Kristians beslut. Provat med prov (också baklänges) och i
  emulatorn; inte på plattan. Utlagt 17 december 22:06 (regler och app).
- **Batteriet i plattan** (16 december, `docs/rtk-livematning.md`,
  "Batteriet i plattan"): plattan laddas bara inomhus och ska klara ett
  till fyra pass. Appen räknar själv förbrukningen i %/h (`battMat`, minst
  20 minuter och 3 %, börjar om vid laddning, dold sida och viloläge) i
  stället för att lita på `dischargingTime`, och antar 25 %/h
  (`BATT_ANTAG`) tills en egen mätning finns. Under två timmar kvar
  (`BATT_VARNA_H`), på batteri och utan pass, säger panelen att plattan ska
  in och laddas; det stoppar ingenting. Batterirutan överst i menyn visar
  tid kvar och ungefär hur många pass. Skärmlåset hålls bara under pass
  eller vid laddning (`vakenBehov`), så att plattan somnar efter passet;
  efter viloläge letar panelen efter pucken igen (`fpVaknade`). 25 %/h och
  två timmar är förslag till Kristian. Provat med prov (också baklänges)
  och i telefonbredd; inte på plattan. Utlagt 17 december 22:06.
- **Pucken och helskärm på plattan** (17 december, `docs/rtk-livematning.md`,
  "Pucken och helskärm på plattan"): väljaren kom förut för att appen bara
  gjorde ett tyst försök när panelen öppnades, och ett tryck inom 20 s
  eller efter ett misslyckat försök gick rakt till `requestDevice`. Nu
  letar panelen var 20:e sekund (`fpTick` → `puckTyst`), och ett tryck i
  panelen (`puckAnslut('panel')`) visar aldrig väljaren för en puck som
  enheten känner (`puckKand`): då står det att pucken inte hittas
  (`puckBortaText`, i rådet efter 25 s). Väljaren bara första gången och
  med Välj puck i menyn. `watchAdvertisements` används där den finns.
  Helskärm tas vid första trycket i panelen och igen efter Esc, bara på
  maskinens platta eller med startvyn Förarpanelen (`helVill`, `helTa`);
  knappen i menyn tar den ur för gott (`helAv`). Provat med prov (också
  baklänges); inte på plattan. Utlagt 17 december 22:06.
- **Nytt flöde i förarpanelen, omgång 1** (byggt och utlagt
  26 december 13:51, reglerna först; `docs/rtk-livematning.md`, "Nytt flöde, omgång 1"). Pucken
  sitter sedan 23 december 0,76 m till **vänster** om maskinens mitt, inte
  över höger band. Platsen är en inställning (`sida`, `fras` under
  `/pist/maskiner`) som sparas i varje pass; saknas den gäller den gamla
  (`PUCK_GAMMAL`). Reglerna läggs ut före appen. **Det frostade bandet på
  kartan är fräst yta, inte mätt**: det räknas ur fronten (`frasLage`), sparas
  aldrig och får aldrig ge ett djup. Pucken behålls efter Stoppa och kopplas
  från när plattan ska vila (`vilaTick`). Kör någon utan att välja uppdrag
  sparas det **bara i enheten** (`spel`): **inget av det får nå databasen
  förrän någon svarat vad det var**. Utläggningen är kontrollerad
  utifrån (samma filer som i repot på alla tre adresserna). Inte provat med
  den riktiga pucken. Den nya platsen gäller först när en administratör
  ställt in den under Admin → Pistmaskinen.
- **Nytt flöde i förarpanelen, omgång 2** (byggt och utlagt
  26 december 14:27, reglerna först; `docs/rtk-livematning.md`, "Nytt flöde, omgång 2"): parkeras
  maskinen vid garaget eller i skogen mitt emot frågar panelen "Var det
  sista en spårning på X km?". **Det gästerna ser ändras aldrig utan ett
  ja.** Loggen över sträckorna (`varv`) lämnar aldrig enheten. Frågan ligger
  under `pist/fraga/{maskin}`, så att någon annan kan svara, men aldrig det
  som körts utan uppdrag. Den skickas utanför mätkön.
  Provat mot fem riktiga pass, inte i maskinen.
- **Nytt flöde i förarpanelen, omgång 3** (byggt och utlagt
  26 december 14:59, reglerna först;
  `docs/rtk-livematning.md`, "Nytt flöde, omgång 3"): alla roller får en
  notis när spårningen börjar (`functions/pistvakt.js`, valet `pist`, på som
  förval), och följer maskinen i vyn `folj`. Högst en notis per spårning,
  **aldrig 22:30–06:00 och aldrig i efterhand**; spärren ligger på servern.
  **Följ-vyn skriver ingenting och rör aldrig pucken**, och säger aldrig vem
  som kör. Förarens `fp` och följarens hålls isär (`fpTillstand`): lägg inget
  i `fp`-koden som förutsätter ett eget pass utan att fråga `fp.folj`.
  Fronten skickas som `kurs` i `pist/nu`. Ingen riktig notis har gått ut.
  Vägarna dit utan notisen: raden på startsidan medan maskinen kör
  (`maskinGar`, på bred skärm namnet i sidomenyn) och Pistmaskin. **Ett läge
  kan ligga kvar i `pist/nu` i dagar** när ett pass inte avslutats rent:
  fråga alltid efter åldern, aldrig bara om läget finns.
- **Inte gjort:** svar från leverantören och läs-only-kontot; faktorn för
  FT01; prova en omstart av styrdatorn; backup av styrdatorn.

## Adresser, och var en ny måste läggas in

- `https://snow.pettersson.app` — den adress folk ska använda. Domänen ligger
  hos Cloudflare: CNAME `snow` → `snoprognos.web.app`, **grått moln**.
- `https://snoprognos.firebaseapp.com` — fungerar fortfarande, och **bryggan
  använder den som `referer`** för att få logga in. Ta aldrig bort den ur
  API-nyckelns lista.
- `https://snoprognos.web.app` — visar sidan men inloggningen fungerar inte
  där (står inte i API-nyckelns lista). Använd den inte.
- `http://localhost:8000` — lokalt prov. Måste vara just port 8000.
- `https://skidspar.pettersson.app` — den publika sidan för gästerna
  (`publik/`), webbplatsen `skidspar-lidkoping` (också
  https://skidspar-lidkoping.web.app). Den loggar inte in, så den behöver bara
  Firebase Hosting och en CNAME hos Cloudflare, inte de fyra ställena nedan.

En ny adress måste in på fyra ställen, annars fungerar inte inloggningen:
Firebase Hosting, Authentication → Authorized domains, API-nyckelns
webbplatslista och OAuth-klientens adresser i Google Cloud. Stegen står i
`docs/anvandarhantering.md`. Appen väljer inloggningsadress efter var den
öppnas (`AUTH_HOST` i `app/index.html`); en ny domän måste läggas till där
också.

## Hårda regler — får aldrig glömmas

Fullständig motivering i [`docs/arkitektur-och-risker.md`](docs/arkitektur-och-risker.md).
I korthet:

1. **Skriv ALDRIG till SQL.** Läs-only-konto (`db_datareader`), aldrig `sa`.
   (Avsteg sedan 16 november: bryggan går med `GSS_Login`, som kan skriva,
   tills läs-only-kontot finns. Skyddet är då att all SQL går genom
   `Read-Sql`, som bara släpper igenom en ensam `SELECT`.)
2. **Läs med `WITH (NOLOCK)`** — våra läsningar får aldrig blockera
   styrprogrammet.
3. **Bara små nulägestabeller.** Tung analys sker mot en återställd kopia av
   backupen, aldrig skarpa databasen.
4. **Bryggan lätt och utåtgående.** Kör på PC:n, öppna aldrig en port in.
   SQL Server Express tog slut på minne en kväll (24 dec 2022) — läs lite.
5. **Lösenord/nycklar aldrig i git.** Se `SECRETS.md` (gitignore-ad).
6. **Firebase-regler låsta:** bara bryggan skriver driftdata, bara inloggade
   medlemmar läser. Bryggan får fylla på historiken men inte ta bort den. Undantaget är `/damm`, där medlemmar skriver sina egna
   avläsningar av vattenmätaren och måttbandet (Kristian, 25 november), och
   `/pist/kontroll`, där de skriver sina egna kontrollpunkter med pucken
   (28 november). Resten av `/pist` skrivs bara av maskinens eget konto,
   som får fylla på men inte ta bort (`docs/rtk-datamodell.md`), och av
   administratörer som lägger upp maskinen.
   **`/publikt` är det enda som går att läsa utan inloggning** (Kristian,
   1 december): vilken sträcka pistmaskinen är på, när sträckorna spårades
   och pistades, och snötemperaturen. Bara konton som får mäta skriver där.
   **`/publikNotis/{uid}`** (5 december): en anonymt inloggad telefon
   skriver och tar bort bara sin egen notisadress, hos en av fyra kända
   notistjänster. Ingen kan läsa adresserna utom molnfunktionen, och
   anonyma konton når inget annat än det öppna `/publikt`.
   `/atkomst`, `/ansokan` och `/kontakt` (8 december): administratörer
   skriver `/atkomst`; var och en skriver bara sin egen ansökan och sitt
   eget nummer och kan ta bort sin egen rad. En volontär skriver ingenting
   annat. `/publikt` är fortfarande det enda som går att läsa utan
   inloggning, och ett prov går igenom regelfilen och kräver det.
   `/bas` (10 december): administratörer skriver basens uppställningar,
   inmatningen och kalibreringen; basens eget lösenordskonto läser bara
   sin station och skriver bara sitt läge och nya förslag. Medlemmar läser
   allt utom `bas/konton`.
   `/pist/enheter` (16 december): plattan i maskinen skriver var den
   senast var, som ett konto som får mäta, bara åt sin maskin; bara
   administratörer läser. Inget namn, ingen historik.
   `/publikt/oppet` (13 december, utlagt samma dag): de ordinarie
   öppettiderna och stängningarna av spåret. Bara administratörer skriver,
   inte de som får mäta, och aldrig vem som stängde.
   Inget i Firebase kan styra anläggningen.
7. **Tidsstämpel på allt** — appen varnar för gammal data, visar aldrig stale
   som live.
8. **Bryggan auto-startar** vid omboot. **Budgetlarm** i Google Cloud, skriv
   bara vid ändring.
9. **Sikta på 69 m³/h, aldrig 70.** 70 är pumparnas absoluta max — över det
   börjar de slå av och på. Förslag och varningar räknar mot `PUMP_TARGET`
   (69); `PUMP_MAX` (70) visas bara som gränsen. Vattenflöden anges i m³/h.

## Mönster efter kodgranskningen 28 november

Gäller allt nytt, också RTK-stationen och snödjupet från maskinerna.

- **Data i en `onclick` går genom `jsArg()`, aldrig `'${esc(x)}'`.**
  Webbläsaren gör om `&#39;` till `'` innan koden i attributet tolkas, så
  `esc()` skyddar inte där. En medlem kunde köra kod hos en administratör
  via en nyckel i dammloggen (S2). Ett prov vakar över mönstret.
- **Nycklar som användare skapar kontrolleras i reglerna**
  (`$id.matches(/^[A-Za-z0-9_-]{1,40}$/)`), och appen släpper bara igenom
  sådana (`DAMM_ID`).
- **Konton som bara ska fylla på får inte ta bort.** Bryggans konto får
  lägga till historikpunkter och skriva om den senaste kvarten, men inte ta
  bort eller skriva över äldre (`/hist/$slot`, `newData.exists()`), och inte
  ta bort timvatten. Samma mönster för maskinernas grenar: ett konto per
  maskin, bara sin egen gren, bara nya rader.
- **Medlemmar i medlemslistan loggar in med Google**
  (`sign_in_provider` i reglerna). Bryggans konto känns igen på sitt
  uid, inte som medlem. Ett lösenordskonto är en person först när
  adressen är bekräftad (`email_verified`), och får då bara det
  `/atkomst` ger; utan bekräftad adress är det en fast enhet.
- **Inga inbyggda frågerutor** (`alert`, `confirm`, `prompt`): de visas
  inte i installerade appar. Använd två tryck (`tvaTryck`, `memAsk`).
- **`?demo` rör aldrig riktig data** och säger EXEMPELDATA.
- **Nya vyer och rutor mäts i telefonbredd innan de läggs ut.** 1 december
  lades tre rutor i Pist-vyn ut osedda i telefonbredd, och ett långt
  meddelande på anslagstavlan gjorde vyn 1 180 punkter bred i Kristians
  mobil (rättat och utlagt samma kväll, 22:50). `.mt-tab td:first-child`
  bryter inte rad: en lista med löpande text i första kolumnen ska ha
  klassen `fri` (`mt-tab fri`). Mät i en `iframe` med fast bredd (320,
  360, 375, 412) på den lokala sidan och jämför `scrollWidth` med
  `innerWidth`; förhandsvisningens telefonläge gäller inte när rutan är
  gömd. Prova med långa texter och ord utan mellanslag. Kristian såg efter
  rättningen att Pist-vyn ser bra ut i mobilen igen.
- **Förklaringar läggs bakom ett frågetecken**, inte som text i vyn
  (Kristian, 8 december): texten i `HJALP`, knappen med
  `hjalpKnapp('id')`, rutan öppnas av `hjalp(id)`.
- **Ett nytt läsvillkor får aldrig byta ut det gamla.** Medlemsvillkoret
  via `/members` står ordagrant i varje regel, med tillägget bredvid.
- **Nya regler och prov provas baklänges**: försämra regeln eller koden
  med flit och se att ett prov fälls.
- **Det appen skriver provas mot de riktiga reglerna**: provet "det appen
  själv skriver" i `test/regler.test.mjs` tar appens egna skrivningar för
  rollerna. Ändras ett fält i appen eller i reglerna ska det gå igenom.
- **Rutnät i telefonbredd ska ha `minmax(0,1fr)`, inte `1fr`.** En
  `1fr`-kolumn växer efter sitt bredaste innehåll: Översikt blev 330
  punkter i 320 (9 december). Och en telefonregel som står före
  grundregeln i stilbladet gäller aldrig; skriv den med `#main` framför.
- **En vy som täcker hela skärmen har egna stilnamn** (`.fp-…`), och
  kartbibliotekets klass `.maplibregl-map` sätter `position:relative`:
  en kartruta som ska fylla sin förälder behöver två klasser i sin regel
  (`.fp .fp-karta`), annars blir kartan noll hög.
- **I förhandsvisningen** når man appen i `?demo` med `showApp()` i
  konsolen. Appens variabler (`pist`, `fp`, `puck`, `roll`) är `let` och
  syns inte som `window.pist` i en iframe: använd `eval` där. Stäng av
  övergångarna när höjder mäts.
- **En knapp med två tryck får inte vara laddad utan namn**: `admKnapp`
  med tom tagg ritades som "tryck igen" för alla rader (9 december).
- **Vybyten går genom `go()`, och ark anmäler sig till historiken.** Ett
  nytt ark eller en ny ruta ovanpå vyn anropar `arkIn()` när det öppnas
  och `arkUt()` när det stängs, och läggs in i `arkOppet` och
  `arkStangAlla`: annars lämnar bakåt vyn i stället för att stänga
  arket. Sätts `current` utan `go()` ska `bakNav` anropas först.
- **En post i historiken läggs bara efter ett tryck, och aldrig i
  `popstate`.** Chrome hoppar över poster som sidan lagt dit innan någon
  rört den, och poster som läggs dit i svaret på ett bakåttryck. Före
  första trycket (`bak.rort`) byts posten därför bara ut, och ett hopp
  bakåt följs av `replaceState`, inte `pushState`. Ett prov räknar
  ställena där en ny post läggs.
- `npm test` i `functions/` kör elva filer, också `index.test.js`, som
  provar kopplingen med en låtsas-Firebase.
- **Prov före varje incheckning**, från repots rot:

      node --test test/app.test.mjs test/sw.test.mjs test/sparkarta.test.mjs test/notis.test.mjs test/vader.test.mjs test/oppet.test.mjs test/info.test.mjs
      firebase emulators:exec --only database --project demo-snokoll "node --test test/regler.test.mjs"
      cd functions; npm test
      powershell -ExecutionPolicy Bypass -File bridge\brygga.ps1 -Sjalvtest

  `test/app-ram.mjs` laddar appens skript i Node med en låtsaswebbläsare
  och ställbar klocka. Regelproven kräver Java (emulatorn) men inga
  npm-paket. Skriv ett prov för varje rättat fel, och kontrollera att det
  fälls mot koden före rättningen.
- **Radslut:** git gör om filerna till CRLF i arbetskopian. Skript som
  ändrar filer måste tåla både LF och CRLF, och `brygga.ps1` ska behålla
  sin BOM.

## Idéer under utredning

Se [`docs/ideer-och-roadmap.md`](docs/ideer-och-roadmap.md). Viktigast att minnas:

- **Vattenfördelnings-rådgivare:** föreslå inställningar per enhet utifrån
  våttemperatur + pumptak, så förbrukningen tajmas. Alltid bara *förslag* —
  människan ställer in i styrsystemet (läs-only-regeln).
- **"Stanna/pulsa vid överskriden förbrukning" bygger vi INTE in.** Det är en
  åtgärd på anläggningen (skrivaccess, säkerhetskritiskt), skilt från
  övervakningen. Styrsystemet stryper troligen redan själv — vi *visar* det.
  Egna larm får notifiera, aldrig styra.
- **Statusrader (fläkt startar→förvärmer→drift) hanteras som tillstånd**, inte
  en ström vi sparar rad för rad. Skriv till Firebase bara vid förändring.

## Vad vi vet hittills

Se [`docs/granskning-gssystem.md`](docs/granskning-gssystem.md) för helheten.
I korthet:

- GSSystem är ett VB6-program (v7.2.14, site `LIDKOPING2`) som pratar **Modbus**
  över seriell COM-port mot kanoner/lansar och lagrar allt i en lokal
  **Microsoft SQL Server (SQLEXPRESS)** på kontrollrums-PC:n.
- Databaserna är **29** (sonden 15 november): `Live_Snowstar` (nuläge,
  numrerade kolumner), `Live_event_SQL` (larm och händelser),
  `Live_Language` (texter), `Live_stat_SQL` och `Live_stat_SQL_rapport`
  (summor och dygnsrapporter) och 24 halvmånadsdatabaser med statistik.
  Vilken kolumn som är vad står i `docs/kolumnmappning.md`.
- **Pumparna sitter i serie:** P1 (`dep11`) är matarpumpen, P2 (`dep12`)
  högtryckspumpen. Deras volymer är samma vatten och får inte läggas ihop.
  Dammens nivå mäts inte, men styrsystemet har en ingång för den (kolumn
  126 i `Water departure_Com`, "niveau lac/bac"), som står på 0,1 utan givare.
- Anslutningssträngar och SQL-frågor ligger i **klartext** i programfilerna —
  ingen dekompilering behövdes.
- `*_Main`-tabellerna har `DateUpd` och skrivs var 20:e sekund. Aktiva larm
  finns färdiga i `defaut_actif`.
- Loggarna ligger i `C:\GSSystem\BdD\` (`erreurs.log`, `GSS_Stat_report.log`)
  och `C:\GSSystem\concept\` (`*.rap`), på franska.

## Planen, och hur långt den kommit

Se [`docs/plan-brygga-firebase.md`](docs/plan-brygga-firebase.md) och
[`docs/anvandarhantering.md`](docs/anvandarhantering.md). Stegen 1–3 och 5 är
gjorda; av steg 4 finns bryggan men inte läs-only-kontot:

1. Sonden (`probe/db-sond.ps1`) körs en gång på styrdatorn. *Gjort 15 nov.*
2. Kolumnerna mappas hemma mot rapporten och foton av skärmen. *Det som går
   att se när anläggningen står still är gjort.*
3. Realtime Database, regler, medlemslista och bryggkonto i Firebase. *Gjort.*
4. Läs-only SQL-konto och bryggan (PowerShell, schemalagd uppgift) på
   styrdatorn. *Bryggan går, med `GSS_Login` som avsteg.*
5. Appen byter simuleringen mot riktiga värden och läggs på Firebase Hosting.
   *Gjort.*

## Publicering

Från repots rot, med Firebase-verktyget inloggat. Kör proven först (se
"Mönster efter kodgranskningen"):

    firebase deploy --only hosting      (appen, mappen app/)
    firebase deploy --only database     (reglerna)
    firebase deploy --only functions    (pushlarmen)

Den publika sidan läggs ut för sig, på sin egen webbplats
(`skidspar-lidkoping`, som står under "site" i `firebase.publik.json`; se
`docs/publik-sida.md`):

    firebase deploy --only hosting --config firebase.publik.json

De tre är oberoende av varandra och av bryggans version: reglerna från 28
november fungerar med bryggan 12 och 13, och appen med båda. Prova
inloggningen efter en utläggning av appen (`firebase.json` sätter
säkerhetshuvuden sedan 28 november), och att bryggan fortfarande hörs efter
en utläggning av reglerna.

`firebase.json` ligger i roten, eftersom verktyget inte får peka på en mapp
utanför sin egen. Ändra reglerna i filen och lägg ut dem därifrån, aldrig i
konsolen — nästa utläggning skriver annars över det.

Inget versionsnummer behöver höjas för en ny utgåva av appen: den frågar
servern om sidan ändrats när den kommer fram på skärmen. `VERSION` i
`app/sw.js` höjs bara när `sw.js` eller ikonerna ändras. **Byts en ikon måste
filen byta namn** — under samma namn kommer den gamla bilden tillbaka.

**Startsidan `/` måste ha `no-cache`** i `firebase.json`, inte bara
`**/*.html`. Den installerade appen startar på `./`, som Hosting annars
ger en timmes cache. 26 november startade appen på gammal kod efter en
utläggning (larmkortet saknades) och visade den nya först när man drog
ner sidan. Uppdateringskollen räddar inte det: dess första fråga sparar
bara serverns nuvarande etag och jämför först nästa gång.

Prova lokalt på `http://localhost:8000` (porten står i API-nyckelns lista).
Ingen kan logga in åt användaren i förhandsvisningen; vyerna provas genom
att mata in data med `applyLive(...)` i konsolen. `?demo` i adressen visar
de gamla exempelsiffrorna.

**Kristian provar i `?demo` på telefonen** när puck eller GPS saknas
(9 december): `https://snow.pettersson.app/?demo` i Chrome, inloggad som
vanligt. Den installerade appen startar alltid utan `?demo`. I
förarpanelen startar ett tryck på ett uppdrag en låtsaspuck, som efter
några sekunder har RTK-fix och rullar längs spåret; ingenting sparas eller
skickas. Ge honom den vägen när något nytt i Pist eller panelen ska
provas utan maskinen. Det säger inget om den riktiga pucken.

**Utläggningen tar filerna ur mappen på datorn, inte från GitHub.**
Ordningen mellan `git push` och `firebase deploy` spelar därför ingen
roll, men mappen (`C:\src\snowgun-controlsystem`) måste stå på rätt
incheckning och terminalen i rätt mapp. Kristians terminal har stått i en
annan mapp, och 9 december klistrade han in utläggningen före pusharna;
det gick rätt eftersom `main` redan var framflyttad. Kontrollera efteråt
utifrån att den utlagda filen är samma som i repot
(`sha256sum < app/index.html` mot `curl` på
`https://snoprognos.firebaseapp.com/index.html`; raden "Hosting URL" i
terminalen kan vara från en äldre körning). Ge kommandona ett i taget,
med mappen utskriven (`git -C C:\src\snowgun-controlsystem push origin
main`).

## Filer

- `app/index.html` — appen, en fil, ingen bygg. Skriv aldrig över den i sin
  helhet när en riktad ändring räcker. Riktiga mätvärden får aldrig stå i
  filen: den går att läsa utan inloggning.
  En ny vy behöver en rad i `VY`, en plats i `AVD` och en gren i
  `render()`. Stilar för annat än förarpanelen och hjälprutan läggs före
  `.hj-knapp`.
- `app/integritet.html` — Snökolls text om personuppgifter, öppen och
  utan skript. Adresserna `https://snow.pettersson.app/integritet.html`
  och `…/integritet.html#radera` står hos Meta (Facebook-inloggningen):
  byter filen namn eller ankaret id måste det ändras hos Meta samma dag.
  **Texten får bara säga det som faktiskt görs:** ändras vad som sparas
  om en person, vilka som ser det eller hur länge (reglerna, rensningen i
  `functions/`, Min profil), ändras texten och datumet i samma utgåva.
  Inga namn på personer i filen. `sw.js` sparar den under sitt eget namn,
  aldrig som appens startsida (prov i `test/sw.test.mjs`).
- `app/villkor.html` — Snökolls användarvillkor (13 december), öppen och
  utan skript som integritetssidan, och länkad från den och från
  inloggningssidan. Adressen `https://snow.pettersson.app/villkor.html`
  står hos Meta (fältet för användarvillkor): byter filen namn måste
  det ändras där samma dag. Texten talar för klubben och säger bara det
  som gäller; det om personuppgifter står i `integritet.html`. Inga namn
  på personer i filen.
- `app/sw.js`, `app/manifest.json`, `app/kanon-*.png` — det som gör appen
  installerbar. `sw.js` sparar aldrig mätvärden och rör inte sidorna under
  `/__/` (Firebases inloggning).
- `app/barmark.json` — den inmätta barmarken för Sparbanksspåret (rutor på
  en meter, höjder mot Swepos). Öppen fil, inga driftdata. Hämtas med nätet
  först och sparas av `sw.js` bara för att djupet ska gå att räkna utan nät
  vid spåret. Nya pass räknas fram i Snöprognos verktyg tills de flyttats.
- `forslag/` — klickbara förslag med påhittad data: `pist.html` (förslag 1),
  `pist-mobil.html` (förslag 2, med uppdrag och pass), `planering.html`
  (förslag 3, när ska vi schakta, pista och spåra, efter SLF:s handbok),
  `pist-panel.html` (förslag 6, 8 december: förarvyn som en enda skärm,
  med snödjupet per kvadratmeter på kartan; tänkt att byggas in som vyn
  Pist), `kanon-plan.html` (förslag 7, 8 december: var fläktarna ska stå
  och sikta vid svackorna i snödjupet, med högen vid brunn 5 som mall för
  hur snön landar), `bemanning.html` (förslag 8, 12 december: passen för
  snöproduktionen, för medlem och admin; beskrivningen i
  `docs/forslag-bemanning.md`), `oppettider.html` (förslag 9, 13 december:
  ordinarie öppettider och stängningar, för administratör och gäst;
  beskrivningen i `docs/forslag-oppettider.md`), och startsidan
  `forslag.html`. Förslag 5 (spårkartan för gästerna) har
  blivit den publika sidan i `publik/` och ligger inte kvar här. **Ligger inte under `app/` och läggs aldrig på
  snow.pettersson.app** (Kristian, 28 november): bara på förhandslänken, med
  `firebase hosting:channel:deploy forslag --expires 30d --config
  firebase.forslag.json` (`docs/forslag-forarvy.md`). Skriver inget till
  Firebase. Nya förslag läggs här, aldrig i `app/`. Förslag 6 är byggt
  som vyn `panel` (utlagd 9 december); prototypen ligger kvar som
  förlaga.
- `publik/` — den publika sidan för gästerna (`index.html`, `rakna.js`,
  `sida.js`, `oppet.js` (räkningen för öppettider, en kopia av
  `functions/oppet.js`), `robots.txt`, och `manifest.json` med ikonerna `skidakare-*.png` som gör
  att den går att lägga på hemskärmen). `notis.js` och `sw.js` är
  gästernas notiser; `sw.js` tar bara emot notiser och sparar ingenting
  (ingen `fetch`-hanterare, med flit, och ett prov vakar).
  Kartbiblioteket (`maplibre-gl-4.7.1.min.*`) ligger där sedan 2 december,
  byte för byte som cdnjs lämnar ut det: git får inte göra om radsluten
  (`.gitattributes`), och sidan får bara köra egna skript. Spärrlistan (CSP)
  står både i sidan och i `firebase.publik.json`; ändra alltid båda.
  `vader.js` och `prognos.js` är **skidvädret, utlagt 9 december**: rutan
  Väder nu blir en knapp som fäller ut 48 timmars prognos under rutorna
  (Kristians beslut: under rutorna, inte över kartan; 48 timmar). Samma hämtning som
  rutan (`VADER_URL`), inget sparas. Tider alltid som `timeformat=unixtime`;
  nederbörd, byar och sol gäller timmen *före* klockslaget och flyttas en
  rad; dimma läses ur sikten, för MET Nordic ger ingen dimkod. Månen
  räknas i sidan. Mer i `docs/publik-sida.md`, prov i `test/vader.test.mjs`.
  Utlagt 2 december 06:39, kontrollerat utifrån och i en webbläsare. Läggs ut med `firebase.publik.json` på en egen webbplats,
  aldrig under `app/`. Inga driftdata, ingen inloggning, och inget skript i
  själva sidan (sidans CSP tillåter det inte). Se `docs/publik-sida.md`.
- `info/` — infosidorna: inbjudan, pistförarguiden och Om appen (svenska och
  engelska), utan skript och med gemensamt utseende i `info.css`. Egen
  webbplats, `snokoll-lidkoping` (`firebase.info.json`, `site` får aldrig
  tas bort), adressen https://snokoll.pettersson.app. Utlagda 26 december
  utom guiden, som är avstämd mot det nya pistflödets omgång 1, 2 och 3 men har
  luckor kvar att fylla i. Ändras texterna i förarpanelen ändras guiden.
  Om-sidan skickas till leverantörer: skriv aldrig där hur driftdatan
  hämtas. Se `docs/infosidor.md`, prov i `test/info.test.mjs`.
- `bridge/` — bryggan och autostarten. Samma krav på UTF-8 med BOM som
  sonden. `brygga-config.json` och de krypterade lösenorden följer inte med
  till git. `-Sjalvtest` och `-ProvaMoln` ska gå igenom efter varje ändring.
- `firebase/database.rules.json` — reglerna.
- `probe/` — sonden och skriptet för läs-only-kontot. `db-sond.ps1` **måste
  sparas som UTF-8 med BOM** och får inte innehålla typografiska tankstreck
  eller citattecken — Windows PowerShell 5.1 läser annars filen fel och
  skriptet går inte att köra. Kontrollera efter varje ändring.
- `docs/` — granskningen, arkitekturen, planen, användarhanteringen, idéerna.
- `docs/plan-utbyggnad.md` — planen för utbyggnaden och kontraktet mellan
  regler, funktioner och app. `docs/roller-och-atkomst.md` — rollerna,
  ansökan, borttagning, numren, rensningen, skärmarna i appen och
  ordningen för utläggningen. `docs/meta-app-facebook.md` — hur
  Meta-appen skapas och sköts; namnen på dem som administrerar den står
  bara där.
- `test/` — prov av appen (`app.test.mjs`, `app-ram.mjs`), service workern
  och inställningarna (`sw.test.mjs`) och reglerna mot emulatorn
  (`regler.test.mjs`). `sparkarta-data.mjs` räknar den publika sidans
  höjdprofil ur barmarken (in i `publik/rakna.js`), och
  `sparkarta.test.mjs` provar sidans räkning och fälls om sidan och barmarken går
  isär. `delningsbild.mjs` och `ikoner.mjs` ritar den publika sidans
  länkbild och ikoner. `app-ram.mjs` tar `hash` (adressens ankare),
  `byt` (byt en rad i appens kod före laddningen, för att prova en
  konstant som `FACEBOOK_PA`), `bredd` (fönstrets bredd) och `historik`
  (det som står i historikens post efter en omladdning). `app.hist` är
  låtsashistoriken: `vyer()`, `bakat()` (telefonens bakåtknapp) och
  `sen(true)` med `fram()` för förflyttningar som kommer fram senare,
  som i en riktig webbläsare. Ligger utanför `app/` och läggs aldrig ut.
- `functions/vakt.js` — vaktens ordning (läs, bedöm, spara, skicka) utan
  Firebase; `functions/index.js` är bara kopplingen till Firebase.
  `functions/gast.js` är samma sak för gästernas notiser (`gastvakt`).
- `functions/oppet.js` — räkningen för öppettider och stängningar (det
  som står överst på Spårkartan), utan Firebase; prov i
  `test/oppet.test.mjs`. Originalet: appen och Spårkartan
  (`publik/oppet.js`) har var sin kopia, och ett prov håller dem lika.
  `gast.js` och `paminn.js` använder den.
- `functions/pistvakt.js` — notisen när spårningen börjar (`pistvakt`,
  varje minut), utan Firebase, med prov.
- `functions/paminn.js` — påminnelsen till administratörerna om en
  stängning utan öppningstid (`oppetvakt`), utan Firebase, med prov.
- `functions/prognoslogg.js` — prognosloggen (`prognoslogg`): yr, SMHI och
  Open-Meteo en gång i timmen under `/prognosLogg`, utan Firebase och nät,
  med prov. Se `docs/prognoslogg.md`.
- `functions/atkomst.js` — roller och vilka telefoner som får larmen;
  `functions/ansokan.js` — notisen om en ansökan;
  `functions/rensning.js` — rensningen. Utan Firebase, med prov, som
  `vakt.js` och `gast.js`.

## Relation till forecast-repot

Firebase-projektet (`snoprognos`) delas med prognosappen i `snowgun-forecast`,
men driftappen och bryggan bor här. De två apparna har var sin medlemslista
med flit.
