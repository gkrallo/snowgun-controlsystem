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
  försvann brunnarna i vändslingorna. (I den byggda panelen räknas lägena
  sedan 9 december i brunnar, se "Zoomknapparna räknas i brunnar" under
  förslag 6.)
- **Kartans riktning.** Mottagaren vet åt vilket håll maskinen rör sig, inte
  vart den pekar, så en backning ser ut som en vändning. Kartan vrids därför
  efter spåret, åt det håll maskinen kört, och byter håll först efter 25 m
  åt andra hållet. (I den byggda panelen följer kartan sedan 12 december
  maskinens front, se `docs/rtk-livematning.md`, "Kartans håll i
  förarpanelen".) Ett tryck på kompassen vänder den direkt. Utanför spåret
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

## Förslag 6, förarpanelen (8 december)

`forslag/pist-panel.html`. Kristian, 8 december: vyn Pist i Snökoll duger
för att samla data, men den är kort som staplas på varandra, och det behövs
bättre orientering, till exempel när man schaktar för att jämna ut ställen
med för lite snö. Basstationen antas vara på plats, så att höjden är känd
medan maskinen kör. Han vill ha en enhetlig panel på en mobilskärm, med
förslag 2 som grund men utan text som ändå inte hinner läsas, och med:
djupet under maskinen, kartan med brunnar och snödjup, uppdragen som
knappar, de närmaste 100 metrarna (får strykas om platsen inte räcker),
zoomlägena hela, 3 brunnar och 1 brunn, och klockan och vädret med
temperaturen just nu först.

**Så ser den ut.** Kartan fyller skärmen. Överst klockan, en lampa och
temperaturen. Till höger kompassen, zoomlägena, menyn och markera. Längst
ner en panel med mätaren (djupet under maskinen), profilen över de
närmaste 100 metrarna och de fyra uppdragen. Liggande blir panelen en
spalt till vänster, och på en platta blir spalten bredare och allt större.
Inget går att rulla.

Val som gjorts i förslaget, för att prata om:
- **Kartan visar snödjupet per kvadratmeter**, som 3D-vyn i Snökoll, och
  inte per tio meter som kartan där. Det är det som ska hjälpa när man
  schaktar: det syns var i bredden det är tunt, och vallarna längs
  kanterna. Längst ut (Hela) blir rutorna en linje. Grått är inte mätt, och
  rutorna under maskinen fylls i medan den kör med RTK-fix.
- **Färgerna betyder bara snödjup**, i Snökolls steg (`DJUP_STEG`, mål
  70 cm). Uppdragen har därför ingen egen färg; i förslag 2 var Schakta
  gult och Spåra grönt, samma som djupets Okej och Perfekt.
- **Mätaren** är en båge från 0 till 130 cm med ett streck vid 70, siffran i
  mitten och stegets ord under. Ramen runt skärmen lyser bara när det är
  för lite (rött), och blinkar under 20 cm. Förslag 2 lyste också vid
  överskott, men när man schaktar är överskottet det man letar efter, inte
  ett larm.
- **Profilen** visar 100 m framåt, och **50 m bakåt och 50 framåt när
  uppdraget är Schakta**, eftersom man kör fram och tillbaka. Linjer vid 40
  och 70 cm. Raden ovanför ("För lite om 40 m · 14 cm", som remsan i
  Snökoll) syns bara när det finns något att säga.
- **Uppdragen är knapparna.** Utan pass startar ett tryck passet. Att byta
  eller stoppa kräver två tryck inom tre sekunder, som när något tas bort i
  Snökoll, så att en stöt i hytten inte avslutar passet. "Hur blev det?"
  kommer efteråt och går undan av sig själv efter 20 sekunder. I Snökoll
  väljs uppdraget före start och ligger fast; här ersätter knapparna både
  valet och knappen Starta.
- **Lampan** är en: "RTK-fix" när allt fungerar, annars det som är fel
  ("RTK float", "GPS utan RTK", "Ingen position", "Inget nät · 3 väntar").
  Ett tryck visar pucken, RTK, nätet och telefonens batteri, som de tre
  lamporna i Snökoll.
- **Temperaturen** är luften just nu ur kanonernas givare (som översikten i
  Snökoll), med en pil för om den sjunker. Ett tryck visar
  våttemperaturen, snötemperaturen (och knappen för att rapportera den),
  väderstationen vid brunn 7 med anmärkningen att den visar för varmt, och
  natten.
- **Borta från huvudskärmen jämfört med förslag 2:** bandet över hela
  varvet (läget Hela visar varvet), skyltarna "Pistat 04:10" och
  manchesterns ränder. Det som körts i passet syns som en ljus linje, som
  i Snökoll. Markeringarna, passen och snötemperaturen ligger i menyn, och
  det som finns i Snökoll i dag (skriv in en spårning, anslagstavlan,
  efterberäkningen) ligger kvar där.

**I provet flyttar bladet snö** när uppdraget är Schakta: rutor över 70 cm
jämnas ut mot 70 och snön läggs där det är under 70 framför maskinen. Det
är påhittat och bara till för att visa hur kartan och mätaren ändras medan
man schaktar. Riktigt är det pucken som mäter ytan efter bladet.

Påhittat: snödjupet, maskinens läge och fart, vädret, lamporna och
schaktningen. Riktigt: spåret, brunnarna, flygbilden och djupets steg och
färger. Markeringarna och passen sparas under samma namn som i förslag 2
(`snokollPist2Markeringar`, `snokollPist2Pass`), så att de syns i båda.

**Inkopplingen** (inte gjord): panelen byggs in som vyn Pist i
`app/index.html`, med pucken, kön och reglerna som redan finns. Djupet ur
`pistDjup()`, profilen ur passets mätningar och `pist/strack`, kartans
rutor ur `pist/yta` minus barmarken, hämtat en gång när vyn öppnas (aldrig
med en lyssnare, cirka 0,7 MB) och med passets mätningar ovanpå, gamla
rutor nedtonade som i 3D-vyn. Temperaturen ur `/live`.

### Tipset när man schaktar (8 december, senare)

Kristian, samma dag: bygg in tips som "ta med snö" och "släpp snö" när det
är en svacka framför. Men det kan vara bättre att ta snön till svackan
från andra hållet, och man vänder inte mitt på spåret, bara i ändarna,
eftersom larvfötterna lätt gräver ner sig. Då blir tipset "fyll svackan
från andra hållet". Finns inga gröna eller blå områden nära får man ta
från gult till rött. Han skickade också en tumregel för bladet: 0–25 m är
bäst, och längre än 40–50 m tappas för mycket snö åt sidorna (och man nöter
snön under maskinen när man backar för att ta omtag).

Så fungerar tipset i förslaget (`schaktTips`, bara när uppdraget är
Schakta):
- **Svackan** är den första sträckan inom 50 m framåt där djupet är under
  40 cm, minst tre meter. Högst 40 m av den fylls åt gången; en längre
  svacka, som vändslingan, får nya tips bit för bit.
- **Behovet** är snön som lyfter svackan till 40 cm, ur det röda. Föraren
  ser i profilen när det blir gult eller grönt.
- **Snö att ta** är det som ligger över 70 cm, högst 50 m före svackan (det
  bladet kan skjuta dit nu) eller efter den (från andra hållet), aldrig
  inne i svackan. Närmast först. Det räcker om det täcker fyra femtedelar
  av behovet.
- **Ordningen:** härifrån, sedan från andra hållet, sedan från båda hållen.
  Räcker inte grönt och blått: samma räkning med det som ligger över
  40 cm, alltså också gult. Annars "För lite snö inom 50 m".
- **Andra hållet.** Man vänder i ändarna, och där går varvet runt, så
  "andra hållet" är när maskinen kommer tillbaka. I gatan, där spåret går
  åt båda hållen, står det därför "Fyll den på vägen tillbaka"; i
  slingorna "från andra hållet". Raderna är korta ("Fyll svackan
  härifrån", "Ta från gult härifrån", "För lite snö inom 50 m") för att
  läsas med en blick och få plats när telefonen ligger.
- **Det syns** som raden ovanför profilen (i stället för "För lite om
  … m"), en båge i profilen från "ta" till "släpp", Kristians ord, och en
  vit pil längs spåret på kartan. Bågen och pilen är streckade när det är
  från andra hållet. Raden är vit och lugn: det är ett råd, inte ett larm,
  och det röda syns redan. Siffrorna 70 och 40 i profilen står nu i en
  egen marginal till höger, så att bågen inte hamnar över dem.
- **Kartan vänder först efter 60 m** när uppdraget är Schakta (annars
  25 m). Mottagaren kan inte skilja en backning från en vändning, och
  eftersom man bara vänder i ändarna är en lång körning bakåt mitt på
  spåret ett omtag. Med 25 m vände både kartan och tipset mitt i omtaget.
  (Ersatt 12 december: kartan följer maskinens front, och backningar
  känns igen i rörelsen. 9 december vände den 7 gånger i stället för 33.
  Se `docs/rtk-livematning.md`, "Kartans håll i förarpanelen".)

Gissningar att ställa in efter hur det blir: hur mycket som kommer fram
(10 % tappas upp till 25 m, upp mot 35 % vid 50 m), gränsen fyra
femtedelar, och att behovet räknas mot 40 cm. Tipset räknar bara på det
som är mätt och vet inte hur mycket som redan ligger på bladet.

I provet hoppar knappen **Svacka** (under Prov) till fem svackor i den
påhittade snön, en sorts tips i taget, och startar Schakta: snön efter
svackan vid brunn 6, samma svacka på vägen tillbaka (där samma snö ligger
före den), lite snö på båda sidor vid brunn 4, bara gult vid vändslingan
och en lång svacka utan snö vid brunn 18. Låter man maskinen köra flyttar
bladet snön och svackan fylls.

Öppna frågor:
- Räcker tipset vid schaktning, eller behövs mer, till exempel hur mycket
  snö som behövs eller hur många omtag?
- Ska behovet räknas mot 70 cm i stället för 40?
- Ska profilen vara kvar, eller räcker kartan och mätaren?
- Telefon eller platta i hytten, stående eller liggande?

### När pucken eller RTK faller bort (8 december, kväll)

Kristian frågade hur förarvyn klarar att köra utan basstationen (ingen
fix) och utan svar från pucken, och om den kan ta telefonens GPS som
reserv. Även utan snödjupet kan man orientera sig till rätt plats, och
tills basen är i drift ser man resultatet dagen efter. Fel kan också hända
när allt borde fungera. Han sa "Ja, bygg det" till förslaget nedan.

**Så är det i Snökoll i dag** (`puckLage` i `app/index.html`):
- Utan korrektioner ger pucken läget på några meter ("GPS utan RTK" eller
  "RTK float"). Kartan, "Var du är" och gästernas sträcka fungerar, men
  snödjupet mäts inte.
- Över ±5 m i sidled (`PIST_OSAKER_M`) blir det "Osäkert läge", och inget
  skickas eller markeras.
- "Pucken tyst" kommer efter 5 s utan rader.
- Bryts Bluetooth provar appen 5 gånger med 3 s emellan, och sedan måste
  man ansluta igen.
- Under tiden finns inget läge alls. Telefonens GPS används inte
  någonstans.

**Så fungerar förslag 6 nu:**
- **Läget byts av sig själv** till det bästa som finns: pucken med fix,
  pucken utan fix, telefonens egen GPS, inget. När pucken hörs igen byts
  det tillbaka. Föraren gör ingenting. Lampan överst säger vad som gäller,
  och en ruta säger till en gång när det byts ("Pucken svarar inte ·
  telefonens GPS tar över", "Pucken svarar igen · RTK-fix", "Inget läge ·
  kartan står kvar").
- **Med telefonens GPS** står maskinen där telefonen säger, med en
  streckad ring som är lika stor som telefonens egen osäkerhet. Profilen
  har ett band lika brett, och mätaren säger "Telefonens GPS" i stället
  för ett djup.
  - Kartan, profilen och tipset visar det som mättes förut, så man hittar
    svackan.
  - **Den mäter inget och skickar inget**: varken läget till medlemmarna
    eller "spårat" till gästerna. Skälet är detsamma som för
    `PIST_OSAKER_M`: ett läge på fel håll i gatan fick maskinen att se ut
    att vara 2,1 km bort på premiären.
  - Spårningen skrivs in för hand efteråt.
  - En markering sparas, märkt "ungefär, ±8 m".
- **I gatan** kan telefonen inte skilja hållen åt, eftersom de ligger
  5–8 m isär. Ringen täcker då båda. Panelen letar bara längs spåret nära
  där maskinen nyss var, så profilen och tipset hoppar inte till andra
  hållet.
- **Utan läge** (pucken tyst, och telefonen har inget eller är osäkrare än
  30 m):
  - Kartan och profilen står kvar där maskinen senast var.
  - Maskinen blir grå, och raden ovanför profilen säger "Inget läge sedan
    hh:mm".
  - Markeringar går inte att lägga.
- **Snödjupet i efterhand:** loggar pucken rådata till minneskortet kan
  passet räknas fram dagen efter mot Swepos, som 3 december, vad som än
  föll bort under passet. Panelen kan inte se om pucken loggar (Bluetooth
  bär bara lägena). Lampbladet påminner om att titta på puckens skärm före
  passet, som för batteriet.
- **Mät telefonens GPS:** i lampbladet finns raden "Den här telefonens GPS"
  med knappen Mät.
  - Den visar telefonens riktiga osäkerhet medan arket är öppet, så att
    Kristian kan sitta i hytten och se talet innan något bestäms.
  - Provet använder det riktiga talet i tio minuter.
  - Koordinaterna visas aldrig, och inget sparas eller skickas.

Gissningar: 30 m som gräns för "inget läge", och provets påhittade
osäkerhet på 8 m. Hur bra telefonens GPS är under hyttaket vet vi inte.

I provet väljer knappen **RTK** under Prov vad som fallerat: fix, float,
utan korrektioner, telefon, ingen.

Rättat på köpet: pricken på mätaren flyttades förut utanför bilden när
inget djup mättes, och på plattan hamnade den då över klockan. Nu göms den.

**Inkopplingen i Snökoll** (inte gjord):
- `watchPosition` startas bara när pucken är tyst under ett pass, och
  stängs när den hörs igen.
- `puckTappad` ska inte ge upp efter fem försök, utan leta vidare med
  `puckTyst` var 20:e sekund.
- Inga nya grenar eller regler i Firebase, eftersom telefonens läge aldrig
  skickas.

Öppna frågor:
- Hur säker är telefonens GPS i hytten? (Mät med knappen.)
- Ska lampan vara röd eller gul när telefonen tagit över? Nu röd, eftersom
  pucken ofta går att få tillbaka (taket, strömmen).
- Ska pucken alltid logga rådata, också när basen går, som skydd?

### Byggd som provvy i Snökoll (9 december)

Förslag 6 är byggt in i `app/index.html` som vyn `panel`, "Förarpanel
(prov)", bredvid gamla Pist. Det är ett nytt utseende ovanpå samma
mätning: panelen anropar `pistStarta`, `pistStoppa` och `pistSvar`, och
allt som skickas går genom samma kö och samma funktioner som i Pist. Inga
regler är ändrade. Ett prov kör samma pass två gånger, en gång med Pists
knappar och en gång med panelens, och kräver att det som skickas är lika.

**Utlagt 9 december runt 06:35**, tillsammans med startmenyn och rollerna.
Inte provat med den riktiga pucken eller i maskinen.

**Ut ur panelen** (9 december, utlagt 07:33; Kristian provade på sin
telefon samma morgon att bakåtknappen fungerar, och ingen har provat på en
iPhone):
Kristian kom inte ur panelen på telefonen. Androids bakåtknapp stängde
appen, och menyknappen (☰) med "Till Snökoll" var för svår att hitta. Nu
finns en rund knapp med en pil under klockan, mitt emot knapparna till
höger, och Androids bakåtknapp går i historiken: den stänger ett öppet ark
först och leder sedan till startmenyn, eller till vyn man kom ifrån.
Appen som öppnas direkt i panelen (telefonen i maskinen) får startmenyn
under sig vid första trycket. Passet går vidare när man lämnar panelen,
som förut. Se `CLAUDE.md`, "Bakåt".

**Zoomknapparna räknas i brunnar** (9 december, utlagt 08:27 och
kontrollerat utifrån: samma fil som i repot; Kristian provade samma
förmiddag i `?demo` på telefonen att zoomen fungerar). Kristian:
"1 prick ska ge motsvarande en brunn, 3 prickar motsvarande tre brunnar".
Två saker var fel. "1" visade 120 meter fram och "3" 210, fasta tal ur
prototypen, och 120 meter är nästan två brunnar. Nu räknas sträckan ur
brunnarna själva: medianen av stegen från brunn till brunn längs varvet,
73 meter (`fpBrunnSteg`), så att "1" visar 73 meter fram och "3" 220
(`fpFram`). Medianen och inte medelvärdet, eftersom spåret har några långa
sträckor utan brunnar (upp till 450 meter); där visar "1" ingen brunn
framför maskinen. Det andra: utan läge visar kartan hela spåret vilket läge
man än valt, men den valda knappen lyste ändå, så att knapparna såg ut att
inte göra något. Nu lyser "Hela" så länge maskinen saknar läge, det valda
läget är inringat, och ett tryck säger "Kartan zoomar in när maskinen har
ett läge". Provat med prov och i förhandsvisningen med låtsaspuck; inte med
den riktiga pucken.

Så här blev det, mot förslaget:

- **Vägarna in:** rutan Pistmaskin på startmenyn (9 december; de stora
  knapparna överst på Översikt och i gamla Pist är borta), "Förarpanel
  (prov)" i sidomenyn, och valet under "Den här telefonen" (Startmenyn,
  Kartan, Förarpanelen, Pist). Ut ur panelen kommer man med pilen under
  klockan eller telefonens bakåtknapp (9 december), och med menyknappen
  (☰): Gamla Pist, Efter passet, Inställningar, Snödjupet i 3D och Till
  Snökoll, som går till startmenyn.
- **Uppdragsknapparna** startar passet (och ansluter pucken, som Starta i
  Pist). Stoppa är ett tryck till på samma knapp, byta ett tryck på en
  annan: båda kräver två tryck inom tre sekunder. Ett byte avslutar passet
  och startar ett nytt med nytt id, och pucken behålls. Frågan "Hur blev
  det?" gäller passet som slutade. Ett pass som blivit pausat (sidan
  laddades om) fortsätter med ett tryck.
- **Kartan:** `pist/yta` minus barmarken, hämtat en gång när vyn öppnas
  (ingen lyssnare), med det framräknade mellan dragen (`snoFyll`), rutor
  äldre än ett dygn nedtonade och passets egna mätningar ovanpå. Passets
  egna rutor ligger bara i minnet (`fp.egna`) och skickas eller sparas
  aldrig för sig.
- **Mätaren** visar bara det pucken mäter just då, med RTK-fix på inmätt
  mark. Annars ett streck och varför: "Inget djup mäts", "Höjden för
  osäker", "Barmarken okänd här", "Inte vid spåret".
- **Profilen** räknas ur rutorna inom fyra meter från spårlinjen, per
  meter spår. Tipset vid schaktning räknas på den, alltså på den riktiga
  ytan, med talen i avsnittet ovan.
- **Telefonens GPS** är reserv när pucken varit tyst i tio sekunder under
  ett pass, högst ±30 m och högst tjugo sekunder gammalt. Läget ligger
  bara i `fp.tel` och läses bara av `fpLage`: det blir aldrig ett
  puckvärde, så mätningen kan inte skicka det. `puckTappad` letar vidare
  var 20:e sekund under ett pass i stället för att ge upp efter fem
  försök. Det gäller också gamla Pist.
- **Markera** finns inte i panelen. Det som markeras i gamla Pist är
  orört.
- **Temperaturen** överst är luften ur `/live`, kanonernas givare först
  (medianen av dem som går, annars av dem som hörs), sedan väderstationen.
  Är datan gammal visas ingen siffra.
- **Förklaringarna** ligger bakom ett frågetecken, i en gemensam hjälpruta
  (`hjalp`, `hjalpKnapp`, texterna i `HJALP`). Nya förklaringar i andra
  vyer ska läggas där, inte som text i vyn.
- **Stilarna** heter `.fp-…` och `.hj-…`, så att inget annat i appen
  ändras. Ingen ny webbfont hämtas; kartbiblioteket är det 3D-vyn redan
  använder.

Det som skiljer från prototypen:

- Uppspelning av ett riktigt pass ur en .pos-fil i `?demo` är **inte
  byggd**. I `?demo` är marken ett påhittat plan, så ett riktigt pass
  skulle visa nonsensdjup om inte demoläget också laddade den riktiga
  barmarken och gick förbi mätningens demogrenar. Det blev för stort.
- `?demo` har i stället "Prov: pucken tyst" i menyn, för att se reserven.
- Exempelsnön i `?demo` (samma som 3D-vyns) har nästan inget över 70 cm,
  så tipset säger oftast "För lite snö inom 50 m" där. Tipset är provat
  med påhittade ytor i proven.

Provat (9 december):

- Proven i `test/app.test.mjs`, avsnittet "förarpanelen": samma
  sändningar som Pist, två tryck för stopp och byte, byte ger nytt pass
  med pucken kvar, telefonens GPS skickas aldrig, mätaren utan fix, en
  hämtning per öppning, tipset, markera gömd, vägarna in, `?demo`. Tolv
  avsiktliga fel i koden fälldes alla av proven.
- I webbläsaren, `?demo`: start, byte, stopp, arken, hjälprutan och
  reserven, utan fel i konsolen.
- Mätt i en iframe med fast bredd: 320, 360, 375 och 412 stående, 568,
  667, 812 och 915 liggande, 768 × 1024, 1024 × 768 och 1280 × 800. Inget
  flödar över. På de minsta skärmarna rullar de längsta arken inuti sig
  själva.

Inte provat:

- Den riktiga pucken, RTK-fix och maskinen. Allt är kört med låtsaspuck.
- Kartan med riktiga rutor ur `pist/yta` (ingen kan logga in i
  förhandsvisningen).
- Telefonens riktiga GPS i hytten, och om Chrome frågar om lov på ett
  sätt som stör mitt i ett pass.
- Tipset mot en riktig schaktning.
- Handskar, skakningar, mörker och solljus.

## Förslag 7, kanonplaneringen (8 december)

`forslag/kanon-plan.html`. Kristian, 8 december: snart drar vi igång
snökanonerna igen, och då vore det bra att få förslag på hur kanonerna ska
placeras vid de kritiska punkterna, och att kunna orientera sig på plats.
Högen vid brunn 5, där kanon 8 stod siktad mot brunn 4, ger ett bra mått på
hur snön sprids från en fläktkanon.

Sidan visar svackorna i snödjupet och ett förslag per svacka: vilken brunn,
vilken kompassriktning, hur mycket vatten och när det är klart i natt.
Trycker man på ett förslag vrids kartan så att siktet pekar uppåt, med
högens kant, avstånden 10, 30 och 53 m, och en streckad hög där vinden
lägger den om man inte vrider kanonen. Ligger en annan brunn i linje med
siktet (inom 7°) står det "sikta mot den", annars "använd kompassen".
"Med högarna" visar djupet som det blir efter alla förslagen.

**Mallen är högen vid brunn 5**, uppmätt med pucken 27 november (se
`docs/kolumnmappning.md`): 133 m³ vatten blev 189 m³ snö på 444 m², från 10
till 53 m från brunnen, djupast cirka 1,3 m 25–30 m bort, med mitten 29,6 m
bort. Längs kastet används högen som den låg, per m³ vatten. Tvärs över var
den avskuren av skogen, så där används en klocka med samma största djup
(2,6 m åt varje håll räcker till två tredjedelar av snön). Det blåste
0,9–2,7 m/s medan högen gjordes (Open-Meteos arkiv), så den räknas som
gjord i stilla väder. Snön på spåret blir 1,42 m³ per m³ vatten, det som
mättes. Snökoll räknar 1,5 (`SNO_FAKTOR`), som tar med skogskanten. Vid
inkopplingen ska det vara samma tal.

Så räknas förslagen:
- **Svackorna** är där medeldjupet över spårets bredd, två meter i taget,
  är under 40 cm (eller 70, knappen "Fyll till"). Glapp på högst fyra meter
  räknas in, och en svacka är minst sex meter. Längre än 90 m delas den.
  Behovet är snön som saknas upp till målet i de mätta rutorna; omätt
  räknas inte.
- **Riktningen.** Varje brunn inom 60 m provas, var femte grad. Snö till
  nytta är allt som landar i svackan, nio tiondelar av det som landar på
  spåret inom 25 m från den och mindre ut till 50 m (samma tal som tipset i
  förslag 6, ur Kristians tumregel för bladet), och inget utanför spåret.
  Riktningen väljs efter snön i svackan: det bladet måste skjuta in räknas
  bara till hälften i valet, eftersom det kostar ett pass med maskinen.
  Utan det vann en riktning som lade allt bredvid svackan vid brunn 18.
  Kommer mindre än en tredjedel till nytta föreslås brunnen inte. En brunn
  där en fläkt redan står går före om den är nästan lika bra (15 %).
- **Ordningen.** Svackorna tas efter hur mycket snö de saknar, en brunn
  per förslag, och högst så många förslag som det finns fläktar (sex). Den
  som inte får någon står kvar längst ner med skälet.
- **Fläkten** är den som står vid brunnen, annars den närmaste längs spåret
  som inte behövs vid en egen brunn.
- **Vattnet** räcker till behovet med den snö som kommer till nytta,
  avrundat uppåt till jämna 5 m³. Tiden räknas från kl 21 med nattens
  flöde. Pumparna räknas mot 69 m³/h, och går summan över står det "kör
  en färre".
- **Vinden** flyttar högen som i Snöprognos: tvärvinden × (5/1,2) × 0,6.
  Kanonen vrids lika mycket mot vinden. Från 5 m/s står det "sänk
  kastbanan".

Påhittat: snödjupet (samma som i förslag 6), natten (en kall och en mild,
våttemperatur per timme 21–08), var fläktarna står i dag, vinden, och
flödet per fläkt. Flödet är en gissning ur kanon 8:s uppmätta 5,1, 6,5 och
8,3 m³/h: 5 m³/h vid −2,5, 1,2 till per grad kallare, högst 12. Riktigt:
spåret, brunnarna, högen vid brunn 5 och flygbilden.

Inte med än:
- **Lansarna.** Ingen lanshög är mätt.
- **Kastlängden per kanon.** Högen ligger alltid 10–53 m bort. En svacka
  tätt intill en brunn går därför inte att träffa; då står det i förslaget
  att snön inte når in, och att ett kortare kast kan vara bättre.
- **Fler högar.** En hög, en kanon och en mätning. En andra mätning (av
  samma hög, eller av en annan kanon) gör mallen säkrare.
- **Lutningen** i terrängen, och var snön blåser när det är blåsigt på
  riktigt.

Provat i en osynlig Chrome i 320, 360, 375, 390 och 412 punkters bredd,
liggande (844 × 390) och på datorn: inget sticker ut, och konsolen är tom.
Inte provat i en riktig telefon.

**Inkopplingen** (inte gjord): djupet ur `pist/yta` minus barmarken,
hämtat en gång när vyn öppnas, aldrig med en lyssnare; fläktarnas brunnar
ur `/live` (brunnen, "Shelter"); natten och vinden ur Körfönstret
(Open-Meteo, samma som Snöprognos); flödet ur kanonernas uppmätta flöde.
Det blir alltid förslag. Människan ställer in kanonerna, och sidan kan
inte styra något.

Öppna frågor:
- 40 eller 70 cm som mål i början av säsongen?
- Är hälften rätt för snö som bladet måste skjuta in, eller ska den räknas
  lägre?
- Stämmer 30 m till högens mitt för alla fläktar?
- Ska lansarna med, och var finns en lanshög att mäta?

## Förslag 8, bemanningen (12 december)

`forslag/bemanning.html`, inlagt 13 december. Inte för förarvyn utan för
hela snögruppen: passen för snöproduktionen, som i dag bokas i kommentarerna
under ett inlägg i Facebook-gruppen, med en tumme upp från en admin som
bekräftelse. Kristian bad 12 december om ett förslag i två delar, det admin
ser och det volontärer och medlemmar ser, väldigt enkelt att förstå, och
ville börja bland förslagen, inte i den riktiga funktionen.

Beskrivningen står i [`forslag-bemanning.md`](forslag-bemanning.md): varför,
grundtanken, vad var och en ser, vad som är beslutat, begränsningarna och
det som inte är bestämt. Samma text går att läsa i skissen bakom "Om
förslaget", och adressen med `#om` på slutet öppnar den direkt. De två ska
ändras tillsammans; ett prov jämför rubrikerna.

- **Beslutat av Kristian 12 december 2026: loggen är en per arbetsperiod**,
  inte en per pass.
- Skissen har Snökolls utseende men är en egen fil utan beroenden. Den
  sparar, skickar och hämtar ingenting, och rör varken `app/`, reglerna
  eller funktionerna. Sidan Bemanning i appen är oförändrad.
- **Alla namn är påhittade.** Den första skissen hade riktiga personer ur
  Facebook-gruppens schema. Ett prov i `test/sw.test.mjs` kräver att varje
  namn i filen står i listan över påhittade: lägg aldrig in ett riktigt.
- Upplägget är den första skissens. Ändrat är utseendet, namnen, och att
  lediga pass räknas som pass och inte som platser.
- Provat 13 december i förhandsvisningen på datorn, i 320, 360, 375 och 412
  punkters bredd, liggande och brett, med båda rollerna och med långa ord
  utan mellanslag: inget sticker ut och konsolen är tom. Inte provat i en
  riktig telefon. Utlagt på förhandslänken 13 december 07:22, efter
  Kristians ja, se nedan.

## Förslag 9, öppettider och stängningar (13 december)

`forslag/oppettider.html`. Inte för förarvyn utan för den som sköter spåret
och för gästerna. Kristian, 13 december: spåret skulle stänga 20:00 och
öppna på tisdag morgon på grund av snöproduktion, och det behövs ett sätt
att hantera avvikelser från de ordinarie öppettiderna (snöbrist,
snöproduktion, evenemang, pistning). Han sa ja till en klickbar skiss, på
samma sätt som bemanningen, och inget byggs in i den riktiga appen i det här
steget.

Beskrivningen står i [`forslag-oppettider.md`](forslag-oppettider.md): hur
det fungerar i dag (öppettiden är ett fast tal i Spårkartans kod), vad
administratören gör och gästen ser, finesserna, begränsningarna, det som
inte är bestämt och vad som behöver ändras i de riktiga delarna om förslaget
antas. Samma avsnitt går att läsa i skissen bakom "Om förslaget", och
adressen med `#om` på slutet öppnar den direkt (`#gast` öppnar gästens del).
De två ska ändras tillsammans; ett prov jämför rubrikerna.

- Två delar: det en administratör gör på anslagstavlan (Snökolls utseende)
  och det en gäst ser överst på Spårkartan (Spårkartans utseende). Skissens
  klocka går att flytta, så att öppet, stänger snart, stängt, öppet igen
  och delvis öppet syns.
- Skissen sparar, skickar och hämtar ingenting, och rör varken `app/`,
  `publik/`, reglerna eller funktionerna. Inga personer nämns.
- **Beslutat av Kristian 13 december 2026** (skissen visade det först som
  tre öppna frågor): en stängning gäller hela spåret eller delar av det, som
  ett val när den läggs in, och vilka delar behöver inte anges. Evenemang
  har båda fallen, och detsamma kan gälla snöproduktion. Pistning gäller
  alltid hela spåret och görs nästan alltid efter stängning. Är delar
  stängda står spåret som öppet på Spårkartan ("Delvis öppet till 22").
- Provat 13 december i förhandsvisningen på datorn, se sist i beskrivningen.
  Utlagt på förhandslänken 13 december 10:44 (Kristians ja) och på nytt
  efter varje senare beslut samma dag, kontrollerat utifrån: samma filer som
  i repot, och Snökoll orört. Inte provat i en riktig telefon.
- Kristian besvarade samma dag alla frågor skissen ställde; besluten står i
  beskrivningen under "Beslutat".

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
länken till förarna är den med `/forslag.html` på slutet. Sedan 8 december
leder adressen utan något efter också dit (en omdirigering i
`firebase.forslag.json`, med ett prov): `forslag/` har ingen `index.html`,
och roten gav "Page Not Found". Samma kommando igen lägger ut ändringar på
samma adress. Förslagen loggar inte in och läser ingenting ur Firebase.

**Kommandot lägger ut mappen `forslag/` där det körs.** Står man i en kopia
av repot som är på en annan gren än förslagen kommer förslagen därifrån.
8 december lades förslagen ut från huvudkopian på main, och förslag 6
saknades (`pist-panel.html` gav 404). Kör det i den mapp där grenen med
förslagen är utcheckad, och se att antalet filer i "found … files in
forslag" stämmer.

Senast utlagt 13 december 07:22, från `claude/bemanning-koncept-f16f9a`:
förslag 8, bemanningen (14 filer i `forslag/`). Kontrollerat utifrån: roten
leder till startsidan, `bemanning.html`, `forslag.html`, `pist-panel.html`
och `kanon-plan.html` är samma filer som i repot, och förslag 8 går att
trycka i med tom konsol. Snökoll är orört: sidan på
`snoprognos.firebaseapp.com` är samma fil som i repot, och `bemanning.html`
finns inte där. Länken är densamma som förut,
https://snoprognos--forslag-j8293s4x.web.app, och gäller till 12 januari.

Före det: 8 december 15:35, från `claude/forarpanel` efter sammanslagningen
med telefonens GPS som reserv: förslag 6 med GPS-reserven och förslag 7.

Nya förslag läggs i `forslag/`, aldrig i `app/`. Märket "Prototyp ·
påhittad data" ska synas på alla skärmstorlekar.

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
- Zoomknapparna i den byggda panelen med den riktiga pucken: att "1" visar
  ungefär fram till nästa brunn och "3" tre gånger så långt, och hur "1"
  känns på de långa sträckorna utan brunnar.
- Bakåt på en iPhone: svepet från kanten, pilen bredvid Meny och den runda
  knappen under klockan i panelen.
- Plattan i mörker: ljusstyrka, nattläget, och om knapparna går att träffa
  med handskar när maskinen skakar.
