# Förarvyn för pistmaskinerna

26 november 2026. **Klickbar prototyp, inte utlagd.** Sidan är
`forslag/pist.html` och nås på `/pist.html`, skild från resten av Snökoll så att
plattan i hytten kan starta rakt dit. All data i den är påhittad utom spåret,
brunnarna och flygbilden. Den skriver ingenting till Firebase och loggar inte
in.

## Bakgrund

Snögruppen får en egen RTK-bas vid Sparbanksspåret, som skickar till onocoy.
Med Loop Back får upp till tre egna mottagare korrektioner gratis. En
mottagare på pistmaskinens hyttak mäter snöytan varje gång maskinen kör, och
snödjupet är snöytan minus den inmätta barmarken. Föraren ser det på en
Android-platta i hytten (iPhone saknar Web Bluetooth).

Beslutat i snöprognossessionen: förarvyn byggs i Snökoll, som redan har
inloggning, medlemslistan och driften från styrsystemet. Snöprognos förblir
publik och en fil utan inloggning; barmarken och spåret läses därifrån.

## Vad prototypen visar

1. **Vyn framåt.** Flygbilden från Esri, vriden efter kursen och lutad som en
   bilnavigator. Spåret är färgat efter snödjupet: rött–gult under 20 cm,
   turkos–blått 20–50 cm, lila över 50 cm (överskott). Ett kort överst säger
   vad som väntar de närmaste 100 m ("Tunt om 35 m, ner till 14 cm"), med en
   liten profil och en varning för slang över spåret. Under maskinen står
   djupet där den står.
2. **Varvet som ett band.** Hela varvet, 2,3 km, utrullat rakt i
   körriktningen (motsols från brunn 14). Djupet som en yta, brunnarna (de
   flesta två gånger, gatan söderut körs åt båda hållen), kanonerna och
   lansarna med sitt läge, fanorna där slangen går över, markeringarna, när
   varje sträcka preparerades, och båda maskinerna.
3. **Driften.** Våttemperatur, luft, fukt och kanonernas givare, vinden ur
   prognosen (stationens vindmätare är inte att lita på), och enheterna i den
   ordning maskinen kommer till dem. Samma tolkning som Snökoll gör av `/live`.
4. **Preparerat.** Det maskinen kört över får klockslaget ("Preparerat
   05:40") och bleknar under ett halvt dygn. Efter ett dygn räknas det som
   opreparerat. Ingen knapp.
5. **Ett tryck på platsen.** Klassiskt spår draget, skejt, tunt, sten/is och
   hinder. Markeringen hamnar där maskinen står, kan ångras i sex sekunder
   och tas bort genom att trycka på den. Den syns för den andra maskinen; i
   prototypen bara mellan flikar i samma webbläsare (`?maskin=2`).

Dessutom: hela varvet uppifrån, nattläge, helskärm, skärmen hålls tänd, och
en egen `pist-manifest.json` så att förarvyn kan installeras som en egen app
("Snökoll Pist") som startar i helskärm.

## Förslag 2, för mobilen (27 november)

`forslag/pist-mobil.html`, efter Kristians synpunkter på förslag 1. Förslag 1
(`pist.html`) ligger kvar som det var, så att förarna kan jämföra.

- **En maskin**, den röda PistenBully 100 (ritad, utan märkets logga).
- **Överst, kompakt:** djupet under maskinen ihop med de närmaste 100
  metrarna. När djupet under maskinen är fel fylls rutan med färgen och en
  ram lyser runt hela skärmen — tunt pulserar, överskott står stilla. När
  det är bra är rutan mörk: det är förändringen som ska synas i ögonvrån.
- **Inget om kanonerna.** Brunnarna med nummer är kvar, för att hitta i
  mörkret.
- **Tre zoomlägen:** hela spåret (norr uppåt), 3 brunnar och 1 brunn.
  Provat i telefonstorlek längs hela varvet åt båda hållen: i "1 brunn"
  finns alltid minst en brunn i bild (i snitt två), i "3 brunnar" i snitt
  tre. Det krävde att kartan lutar 40 grader; brantare, som en bilnavigator,
  försvann brunnarna i vändslingorna.
- **Kartans riktning.** Mottagaren vet åt vilket håll maskinen rör sig, inte
  vart den pekar, så en backning ser ut som en vändning. Kartan vrids därför
  efter spåret, åt det håll maskinen kört, och byter håll först efter 25 m
  åt andra hållet. Ett tryck på kompassen vänder den direkt. Utanför spåret
  ska den visa norr uppåt (inte byggt, maskinen är alltid på spåret i provet).
- **En markeringsknapp.** Markeringen läggs direkt där maskinen står. Sedan
  öppnas ett ark för en kommentar, som stängs av sig självt efter 20 sekunder
  om ingen rör det. Kommentaren kan talas in (Chromes taligenkänning, som
  skickar ljudet till Google precis som tangentbordets mikrofon), skrivas
  eller väljas bland några snabbord. Listan över markeringar i menyn går att
  kommentera i efterhand.
- **Vädret** som en rad överst: luft, fukt och våttemperatur.
- **Uppdrag** (Kristians idé): Schakta, Pista, Spåra eller Transport, valt
  med ett tryck och kvar tills det byts (efter tolv timmar frågar sidan
  igen). Det maskinen kör över stämplas med uppdraget och klockslaget, så att
  bandet och kartan visar vad som gjordes senast: grönt spårat (med två
  spårfåror på kartan), ljusblått pistat, gult schaktat. Transport stämplar
  ingenting. När uppdraget byts sparas passet och sidan frågar "Hur blev
  det?" (bra, blött, isigt, klumpigt). Passen finns i menyn.

## Förslag 3, planering (27 november)

`forslag/planering.html`: när ska vi schakta, pista och spåra? Byggd på SLF:s
handbok *Slope Preparation and Grooming* (Davos 2019); sidnumren står vid
varje tumregel i sidan. Allt väder och all snötillverkning är påhittat.

- **Nästa natt överst:** ett råd med skäl, till exempel "Kör i kväll 21–23 —
  klarnar i natt 03, vila 9 h till 08". Reglerna vägs i ordning: mildväder
  som inte fryser (vänta), snöfall (kör när det slutat, var 20:e cm), blöt
  snö som börjar frysa (kör då), annars direkt efter stängning och före det
  klarnar. Minst 8 timmars vila före öppning.
- **Tidslinje för 48 timmar:** moln, råden, luft och våttemperatur,
  nederbörd och när spåret är stängt.
- **Klar att schakta? per brunn:** köldgradtimmar sedan kanonen stannade mot
  ett krav som växer med hur blöt snön blev (våttemperaturen) och hur stor
  högen är. Första gissning: 60 °C·h för en vanlig hög, dubbelt för blöt snö,
  1,6 gånger för en stor hög. En sticktermometer går före modellen (under
  −1 °C är klart). Har högen schaktats ut visas förarens svar bredvid
  modellens, och det är sådana svar som ska rätta gränserna.
- **Tio dygn:** ett kort råd per dag (mildväder, regn, snöfall, stabilt) och
  hur många timmar kanonerna kan gå.
- **Senast gjort:** ur förarvyns pass, i samma webbläsare.

Riktigt ska prognosen hämtas från Open-Meteo som i Snöprognos, men med
`cloud_cover`, `shortwave_radiation`, `precipitation` och `snowfall`, som
prognosappen inte hämtar i dag. Snötillverkningen per brunn kommer från
bryggan (`/vattenTimme`, våttemperaturen i `/hist`), passen och svaren från
förarvyn. Tiderna då spåret är öppet (08–21) är påhittade.

## Förslag 5, spårkartan för gästerna (1 december)

**Förslaget har blivit den publika sidan** (samma kväll): filen är flyttad
till `publik/` och läser den publika delen av databasen i stället för
påhittade värden. Se `docs/publik-sida.md`. Det som står nedan beskriver
förslaget som det såg ut, och gäller fortfarande för kartan och profilen.
Flygbilden och `?placera` är borttagna, och "Prova lägena" finns kvar bakom
`?demo`. På förhandslänken ligger förslaget kvar som det var tills
förslagen läggs ut nästa gång.

Var `forslag/sparkarta.html`. Kristian visade Täby IS spårsida som förebild
1 december och räknade upp vad vår karta behöver: höjdprofilen under
kartan, start och mål vid brunn 6, toalett och värmestuga i samma byggnad
som pistmaskingaraget, parkering på stora ytan vid garaget, genvägen i norra
vändslingan (för den som vill slippa backen ned och upp), och landsvägen,
Råda Vy och Rådåsgården (LVSK:s klubbstuga med dusch, omklädningsrum och
bastu) för att känna igen sig. Spåret är öppet 06–22.

- **Kartan** (MapLibre, kartunderlag från OpenFreeMap, som bygger på
  OpenStreetMap): spåret med åkriktning, platserna som märken med en
  förklaring under, och en knapp för flygbilden. Två val: hela varvet, eller
  varvet med genvägen.
- **Höjdprofilen** är riktig. Den räknas ur `app/barmark.json` av
  `test/sparkarta-data.mjs`, var tionde meter längs spårlinjen, och ligger
  inskriven i sidan. Ett prov fälls om sidan och barmarken går isär; kör då
  `node test/sparkarta-data.mjs --skriv`. Höjderna visas som ungefärliga
  meter över havet: barmarkens ellipsoidhöjd minus 33,28 m (geoiden enligt
  EGM2008 vid spåret; Sveriges egen modell skiljer några decimeter).
  Varvet är 2,3 km med 20 m stigning, lägst 78 och högst 97 m över havet.
  Backarna (minst 2 % lutning och tre meters höjdskillnad) färgas, med den
  brantaste biten om 50 meter i procent: ned i norra slingan är 8 %, upp
  ur den 7 %.
- **Genvägen i profilen** (Kristian, 1 december): på hela varvet går en
  streckad linje över dalen där genvägen går. Sträckorna efter dalen
  stämmer inte för den som genar, så profilen byts med varvet: ett tryck
  på linjen, på knappen i texten ovanför profilen eller på "Med genvägen"
  över kartan visar varvet med genvägen, med egna sträckor och ett märke
  där genvägen går.
- **Fyra rutor över kartan** (Kristian, 1 december): senast spårat, senast
  pistat, väder nu och snötemperatur.
  - *Spårat och pistat* är påhittade i förslaget. På riktigt kommer de ur
    förarvyns pass (uppdragen Spåra och Pista), som beslutet 28 november om
    `/publikt` redan täcker. Tiden står med dag ("I dag 06.40"). Efter två
    dygn säger rutan att det kan ha gjorts senare utan att det skrivits in,
    och efter en vecka visas ingen tid.
  - *Vädret* är riktigt redan i förslaget: prognosen från Open-Meteo för
    spårets mittpunkt, samma punkt som Körfönster. Rutan säger att det är
    en prognos och från vilket klockslag. Är den äldre än två timmar, eller
    går den inte att hämta, står det "Okänt".
  - *Snötemperaturen* är påhittad. Tanken är att förarna rapporterar en
    mätning vid en eller flera brunnar, och att sidan visar en: den senast
    mätta, med brunn och tid, och bara om den är från senaste dygnet. En
    mätning över +1 °C räknas som skrivfel och visas inte.
- **Pistmaskinen** är påhittad. När den är ute visas var på spåret den är,
  och rubriken säger det. Ett läge äldre än en minut heter "sågs senast",
  och efter en halvtimme visas det inte alls.
- **Åkaren** är en illustration som följer varvet på kartan och i profilen
  när spåret är öppet och maskinen står. Sidan säger att det är en
  illustration. Den visas inte för den som bett telefonen om mindre rörelse.
- **Öppettiden** räknas i svensk tid. Rubriken säger "Öppettid nu", inte att
  spåret är åkbart: om det finns snö och är spårat hör till förslag 4.
- **"Prova lägena"** längst ner finns bara i förslaget och visar sidan när
  maskinen kör, när kontakten tappats och på natten.

**Utlagt på förhandslänken 1 december 14:38**, efter Kristians ja:
https://snoprognos--forslag-j8293s4x.web.app/sparkarta.html (gäller till
31 december; samma kommando igen förlänger). Kontrollerat utifrån: sidan
och startsidan är samma filer som i repot, kartan och profilen visas, och
snow.pettersson.app är orörd (ingen `sparkarta.html` där). Utlagt igen
14:43 med de utpekade lägena och 15:38 med genvägen i profilen och de fyra
rutorna, kontrollerat på samma sätt varje gång.

**Utpekat av Kristian 1 december** (kartlänkar): pistmaskingaraget med
värmestuga och toalett ligger intill spåret strax norr om brunn 6, och
Rådåsgården ligger söder om spåret, cirka 250 m söder om brunn 1. Min
första gissning för Rådåsgården, byggnaden 560 m väster om spåret, var fel.

**Bekräftat av Kristian 1 december:** parkeringen (grusplanen väster om
garaget, ur flygbilden), genvägen (rakt över halsen på norra slingan, där
barmarken har mätt mark mellan benen), Råda Vy (utsiktsplatsen i
OpenStreetMap, sydost om brunn 1) och åkriktningen (varvet börjar söderut
från brunn 6, som spårlinjens ordning). Inget läge är en gissning längre.
En plats som läggs till på en gissning märks `osaker:true` i sidan och får
streckad kant. Med `?placera` i adressen går märkena att dra, och lägena
att kopiera.

**Bestämt av Kristian 1 december:**

- **Pistmaskinen får visas för allmänheten.** Det ändrar beslutet
  28 november för `/publikt`, som var "ingen maskin i realtid". Den som
  inte vill synas startar inte GPS:en. Förslaget visar bara var på spåret
  maskinen är, per tio meter, utan namn, och aldrig utanför spåret. Ungefär
  `/publikt/maskin = {seg, t, uppdrag}`. Byggt 1 december i förarvyn och
  reglerna (`docs/rtk-datamodell.md`, "Den publika delen"), utlagt 17:40.
  Spårkartan läser det inte än. Följden av valet: den som kör utan GPS lämnar inte heller någon
  tid för "senast spårat" eller något snödjup, eftersom allt det kommer ur
  samma pass.
- **Snötemperaturen rapporteras från pistmaskinförarnas vyer.** Byggt
  1 december: ett kort i förarvyn (grader och brunn), sparat i
  `/publikt/snotemp`. Utlagt 17:40. Sidan visar en mätning, den senast
  mätta; om det i stället ska vara den kallaste eller en viss brunn är
  inte bestämt.

**Att bestämma (Kristian):**

- **Adressen till den publika sidan.** Den får en egen webbplats och en
  underadress till pettersson.app tills klubbens webb tar över (Kristian,
  1 december). Se `docs/publik-sida.md`.
- **Vädret.** Sidan visar prognosen, inte kanonernas givare, eftersom den
  publika delen inte ska innehålla något från styrsystemet. Snökoll självt
  litar mer på givarna än på prognosen.
- **Kartunderlaget.** OpenFreeMap är fritt att använda. Om Esris flygbild
  får ligga på en publik sida är inte kontrollerat.
- **Hur sidan hör ihop med förslag 4** (spårläget med 3D-bilden), som
  ligger kvar på grenen `claude/lucid-wu-02ffe1`.

## Dela förslagen med förarna

`forslag/forslag.html` är startsidan, med en knapp per förslag. Förslagen
ligger i en egen mapp, `forslag/`, och **inte under `app/`** (sedan 28
november, efter kodgranskningen). Under `app/` hamnade de på
snow.pettersson.app, där de delade inloggning, lagring och service worker
med den riktiga appen och gick att installera som "Snökoll Pist". De delas
med en **förhandslänk i Firebase Hosting**: en egen adress som inte rör
snow.pettersson.app och slutar gälla av sig själv. Från repots rot:

    firebase hosting:channel:deploy forslag --expires 30d --config firebase.forslag.json

`--config firebase.forslag.json` är det som gör att mappen `forslag/` läggs
ut och inte appen. Glöms den läggs hela Snökoll på förhandslänken i stället.
Adressen blir ungefär `https://snoprognos--forslag-xxxxxxxx.web.app`, och
länken till förarna är den med `/forslag.html` på slutet. Samma kommando
igen lägger ut ändringar på samma adress. Förslagen loggar inte in och läser
ingenting ur Firebase.

Kommandot med `--config` är inte provat än (28 november). Nya förslag läggs
i `forslag/`, aldrig i `app/`. Märket "Prototyp · påhittad data" ska synas
på alla skärmstorlekar.

Inte som en artifact på claude.ai: där får sidan troligen inte hämta
flygbilden från Esri, förarna skulle behöva konto för att kommentera, och
hemskärm, tänd skärm och Bluetooth till mottagaren går inte inuti claude.ai.
Synpunkterna tas i gruppen där förarna redan pratar; varje förslag har ett
nummer och ett datum att hänvisa till.

## Val som återstår

- **MapLibre GL** i stället för Leaflet, eftersom bara den kan luta och vrida
  kartan. Den hämtas från cdnjs som Chart.js och Leaflet och sparas av
  service workern efter första gången.
- **Färgskalan och gränserna 20 och 50 cm** för tunt och överskott. Kristian
  återkommer; i sidorna står de på ett ställe (`SKALA`, `TUNT`, `OVERSKOTT`).
- **Markeringarna:** vilka typer, och hur länge de ska synas (nu ett och ett
  halvt dygn).
- **Slangen över spåret** finns inte i styrsystemet. Antingen markerar
  snögruppen den i Snökoll när slangen dras, eller så räknas den som en
  vanlig markering.
- Om förarvyn ska ha en egen medlemslista (förarna) eller använda Snökolls.

## Inkopplingen (inte gjord)

1. **Positionen.** Mottagaren skickar NMEA över Bluetooth LE med Nordic UART,
   som pucken i Snöprognos (tjänst `6e400001-b5a3-f393-e0a9-e50e24dcca9e`).
   Korrektionerna går från basen via onocoy direkt till mottagaren; nyckeln
   hör hemma i mottagaren, aldrig i koden.
2. **Snödjupet.** Snöytan = antennens höjd minus antennhöjden, rättad för
   lutningen. Antennen sitter ungefär 3 m upp: en grads lutning flyttar den
   5 cm i sidled, och i en backe blir det ett höjdfel. Barmarken slås upp i
   `barmark.json` (en meters rutor, origo vid brunn 7, samma formler som i
   Snöprognos). Basen måste först knytas till Swepos-stationen LIDK, som
   barmarken bygger på — det görs i snöprognossessionen.
3. **Delningen.** `/pist/maskiner/{maskin}` (läge, kurs, fix, tid, högst en
   gång i sekunden), djupet per ruta när det ändrats, och
   `/pist/markeringar/{id}`. Kräver nya regler i
   `firebase/database.rules.json`: bara medlemmar, var och en skriver sitt.
4. **Driften.** `/live`, som Snökoll redan lyssnar på, med samma inloggning.

## Prova senare, på riktigt

- Maskinens lutning och antennhöjden, mot bar mark intill snön.
- Plattan i mörker: ljusstyrka, nattläget, och om knapparna går att träffa
  med handskar när maskinen skakar.
