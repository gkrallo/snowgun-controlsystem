# Pistmaskinens mätning i databasen

28 november 2026. Steg 4 i `docs/rtk-livematning.md`: datamodellen, reglerna
och maskinkontot, provat med en låtsasmaskin i emulatorn
(`test/regler.test.mjs`). Förarvyn (vyn `pist` i appen) fyller grenarna, och
ett prov kör appens egna sändningar mot reglerna, så att de inte glider
isär.

## Grenarna under `/pist`

| Gren | Vad | Vem skriver | Vem läser |
|---|---|---|---|
| `kontroll/{id}` | Kontrollpunkter från Mätprov | Medlemmar, sitt eget | Medlemmar |
| `konton/{uid}` | Vilken maskin ett konto får mäta åt | Administratörer | Administratörer; kontot sin egen rad |
| `maskiner/{maskin}` | Maskinens namn, antennhöjd, puckens plats, rättning, aktiv | Administratörer | Medlemmar och maskiner |
| `nu/{maskin}` | Maskinens läge just nu | Maskinen, skrivs över | Medlemmar och maskiner |
| `yta/{gx,gy}` | Senaste snöytan per meterruta | Maskinen, skrivs över | Medlemmar och maskiner |
| `strack/{nr}` | Sammanfattning per sträcka av spåret | Maskinen, skrivs över | Medlemmar och maskiner |
| `pass/{maskin}/{pass}` | Ett pass: start, slut, uppdrag, hur det blev | Maskinen, i två dygn (sedan bara oförändrat) | Medlemmar och maskiner |
| `passdata/{maskin}/{pass}/{n}` | Passets mätvärden, bit för bit | Maskinen, bara nya bitar | Medlemmar |
| `fraga/{maskin}` | Frågan om sista varvet var en spårning (26 december) | Maskinen, skrivs över | Medlemmar och maskiner |
| `enheter/{maskin}` | Var plattan i maskinen senast var (16 december) | Maskinen, skrivs över; administratörer tar bort | Administratörer |

### Vad som står var

- **`maskiner/pb100`**: `{ namn, antenn, dh, dn, de, sida, fras, aktiv }`.
  `antenn` är antennens höjd över snöytan i meter. `sida` är puckens avstånd
  från maskinens mitt (plus = höger, minus = vänster, högst 3 m) och `fras`
  avståndet från pucken bakåt till fräsens bakkant (0–8 m), båda från
  26 december. Saknas `sida` gäller 0,92, den gamla platsen över höger band. `dh`, `dn` och `de` är den fasta
  rättningen ur Mätprov (höjd, norr, öst, i meter). Den sätts av en
  administratör först när Kristian bestämt den; utan den är den noll. Med
  `aktiv: false` får kontot inte skriva något alls, utom `enheter` (nedan).
- **`nu/pb100`**: `{ ts, lat, lon, kurs, q, sdu, djup, uppdrag, pass }`. `ts`
  måste vara molnets egen klocka (reglerna kräver det), så att åldern på
  läget går att lita på. `q` är puckens kvalitet (4 = RTK-fix), `djup` är
  snödjupet under maskinen i millimeter. `kurs` är frontens håll i hela grader
  (skickas sedan omgång 3, 26 december; saknas tills maskinen kört några
  meter). Den som följer maskinen läser posten i vyn `folj`. Maskinen tar bort
  posten när passet är slut.
- **`yta/58,-450`**: `{ h, t }`. Rutan har samma numrering som barmarken
  (en meter, origo brunn 7). `h` är **snöytans höjd i millimeter i
  barmarkens höjdsystem**: puckens höjd minus antennhöjden minus
  rättningen. `t` är när den mättes, i sekunder. Djupet är `h` minus
  barmarken i samma ruta och räknas när det visas.
- **`strack/117`**: `{ d, min, n, t }`: djupets median och minsta värde i
  millimeter på sträckan, antal rutor och tid. Det är den här grenen kartan
  läser, inte rutnätet. Spåret är delat i sträckor om tio meter längs
  varvet, numrerade från spårlinjens första punkt (234 stycken, `SEG_M`).
  Gatan mellan brunn 1 och 16 körs åt båda hållen, och benen ligger några
  meter isär: en ruta hör till det ben som är närmast, så gatans två sidor
  får var sitt värde. Förarvyn räknar sträckan ur passets egna rutor där
  barmarken är känd (mätt eller framräknad) och skriver över den vid varje
  sändning. En sträcka maskinen inte kört i det här passet står kvar med
  sitt gamla värde och sin gamla tid.
- **`pass/pb100/20261128T221500`** (passets start i UTC): `{ start, slut, uppdrag, antenn, dh, dn,
  de, sida, fras, rutor, svar, text }`. Antennhöjden, puckens plats och
  rättningen som gällde står med,
  så att ett pass går att räkna om om någon av dem visar sig fel. `uppdrag`
  är `schakta`, `pista`, `spara` eller `transport`; `svar` är `bra`,
  `blott`, `isigt` eller `klumpigt`.
- **`passdata/pb100/20261128T221500/15`**: en textbit med rader
  `gx,gy,h,t;`, högst 20 000 tecken. Bitens nummer är sekunder sedan passets
  start, så att den inte krockar med en äldre bit om sidan laddats om. En
  bit får skickas igen med samma innehåll (efter ett nätavbrott vet enheten
  inte om den kom fram), men aldrig med ett annat.
- **Efterberäknade pass** (`pass/pb100/20261203T171500-emij2k4x1`, från
  30 november) skrivs av inläsningen av en .pos-fil, se
  `docs/rtk-livematning.md`. De har samma fält och samma logg, med tre
  skillnader: id:t slutar på `-e` och en stämpel för när filen lästes in,
  `dh`, `dn` och `de` saknas (filen ligger redan i barmarkens system), och
  tiderna i `yta` och `strack` är mätningens. Passet skrivs sist, efter
  rutorna och loggen, så att ett efterberäknat pass som står i databasen
  betyder att allt kom fram.
- **Körningar utan uppdrag** (`pass/pb100/20261226T190000-imx0atizs`, från
  26 december): föraren har kört utan att välja uppdrag och svarat efteråt.
  Samma fält som ett vanligt pass, med `dh`, `dn` och `de`, men skickat på
  en gång som ett efterberäknat. Id:t slutar på `-i…`. Innan någon svarat
  finns körningen bara i enheten (`snokollSpel`), aldrig i databasen.
- **`fraga/pb100`** (26 december): `{ id, t0, t1, m, segs, svar }`. Frågan
  "Var det sista en spårning på X km?". `t0` och `t1` är varvets tider i
  millisekunder, `m` längden i meter och `segs` sträckorna med tiden de
  kördes i sekunder (`42,1798318800;43,…`). `svar` (`ja` eller `nej`) saknas
  tills någon svarat. Ett svar går inte att ändra, en fråga går inte att ta
  bort, och ett äldre varv skriver aldrig över ett nyare. Det som körts utan
  uppdrag är aldrig med. Ett ja skriver sträckorna under `/publikt/strack`
  för sig, som när någon skriver in en spårning för hand. Ett par kB, en rad
  per maskin, inget namn.
- **Ett pass går att ändra i två dygn** från sin start (svaret på "hur
  blev det?" kommer efteråt). Därefter går det bara att skicka om
  oförändrat. Det behövs för efterberäknade pass, som kan vara äldre än så
  när de läses in: kommer en sändning fram men inte svaret skickas den
  igen, och utan det undantaget fastnade kön i telefonen.

### Varför det ser ut så

- **Snöytan sparas, inte djupet.** En trimmad barmark rättar då också gamla
  djup. `strack` innehåller djup, men det är en sammanfattning som räknas om
  vid varje pass.
- **Rutnätet är det senaste, loggen är facit.** `yta` måste kunna skrivas
  över, annars vore den inte "senaste". Därför finns `passdata`, som bara
  går att fylla på: en bit som är skriven kan varken ändras eller tas bort.
  Blir rutnätet fel går det att bygga om ur loggen.
- **Bara konton som står under `konton` får mäta, och bara åt sin maskin.**
  Två sorter går, och de kan finnas samtidigt (Kristian, 28 november: en
  fast enhet är smidigast, men egna telefoner behövs både för prov nu och
  senare):
  - **Maskinens eget konto**, för en enhet som sitter fast i hytten. Det
    loggar in med lösenord och är inte medlem: det läser varken driftdata,
    dammen eller kontrollpunkterna.
  - **En medlems eget konto**, för den som mäter med sin egen telefon. En
    administratör lägger till medlemmens uid under `konton`. Medlemmen är
    kvar som medlem i övrigt. Tas medlemmen bort ur medlemslistan slutar
    också mätningen fungera, fast raden under `konton` står kvar.
- **Maskinen kan inte ta bort.** Inga rutor, sträckor, pass eller loggbitar.
  En administratör kan tömma `yta` och `strack` inför en ny säsong, men
  inte skriva rutor.
- **Ett fel fäller hela sändningen.** Maskinen skickar läge, rutor och logg
  i ett anrop. Godtas inte en ruta sparas ingenting av anropet, så rutnät
  och logg kan inte gå isär.
- **Inget kan styra anläggningen**, och inget läge lämnar inloggningen.
  Allmänheten får bara veta vilken sträcka maskinen är på, se nedan.

## Den publika delen, `/publikt`

1 december 2026. Kristians beslut samma dag: pistmaskinen får visas för
allmänheten (den som inte vill synas startar inte passet), och
snötemperaturen rapporteras från förarvyn. Det ändrar beslutet 28 november,
som var "ingen maskin i realtid".

`/publikt` är det enda i databasen som går att läsa utan inloggning. Vem
som helst som har databasens adress kan läsa det, också utan sidan. Därför
står där bara det som ska synas.

| Gren | Vad | Vem skriver | Vem läser |
|---|---|---|---|
| `maskin/{maskin}` | Vilken sträcka maskinen är på just nu | Den som mäter åt maskinen, skrivs över | Alla |
| `strack/{nr}/spara`, `…/pista` | När sträckan senast spårades och pistades | Den som får mäta, bara nyare tider | Alla |
| `snotemp/{brunn}` | Senaste snötemperaturen vid brunnen | Den som får mäta, skrivs över | Alla |
| `anslag/{id}` | Meddelanden från snögruppen till gästerna | Administratörer | Alla |
| `oppet/ord`, `oppet/stangning/{id}` | Ordinarie öppettider och stängningar av spåret | Administratörer | Alla |

- **`maskin/pb100`**: `{ t, uppdrag, seg }`. `seg` är sträckans nummer, samma
  tio meter som i `pist/strack`. Aldrig latitud och longitud, inget namn,
  inget konto och inget pass-id: reglerna nekar alla andra fält. `t` måste
  vara molnets klocka. Är pucken tyst, eller maskinen mer än 60 m från
  spårlinjen, saknas `seg` och posten säger bara att maskinen är ute.
  Förarvyn skriver posten när sträckan ändras och annars var tjugonde
  sekund, och tar bort den när passet stoppas. Blir den kvar (telefonen
  dog) åldras den: en sida som visar den ska kalla den "sågs senast" efter
  en minut och inte visa den alls efter en halvtimme, som kortet "Det
  allmänheten ser" i förarvyn gör.
- **`strack/117`**: `{ spara, pista }`, tider i millisekunder. En sträcka
  märks när maskinen är inom tio meter från spårlinjen (`PUB_SPAR_M`) under
  ett pass med uppdraget Spåra eller Pista. Schakta och Transport märker
  ingenting. Fix behövs inte: läge utan korrektioner räcker för att säga
  vilken sträcka. Tiden är mätningens. Reglerna låter en tid bara gå
  framåt, så ett efterberäknat pass som läses in dagen efter fyller i sina
  sträckor men skriver inte över nyare. Ingen som mäter kan ta bort en tid;
  en administratör kan tömma hela grenen inför en ny säsong. En spårning
  kan också skrivas in för hand i vyn Pist (rutan "Skriv in en spårning":
  hela varvet, från brunn till brunn åt båda hållen, eller samma som
  sist), med samma
  regler; se `docs/publik-sida.md`.
- **`snotemp/9`**: `{ c, t }`. Grader med en decimal, från −40 till +1 (snö
  blir inte varmare än noll; en grad är marginal för mätfel). `t` är
  molnets klocka. Inget om vem som mätte. En ny mätning vid samma brunn
  skriver över den gamla, och en felskriven går att ta bort (den som får
  mäta, eller en administratör). En sida som visar snötemperaturen ska ta
  den senast mätta och bara om den är från senaste dygnet.
- **`anslag/a1mxyz`**: `{ text, fran, till, t }`. Anslagstavlan (Kristian,
  1 december: premiären, kaffe i värmestugan). `text` är högst 240 tecken,
  `fran` och `till` är när meddelandet börjar visas och när det tas ned
  (millisekunder, `till` efter `fran`, högst ett år fram), och `t` är
  molnets klocka när det skrevs. Inget om vem som skrev. Bara
  administratörer skriver, ändrar och tar bort: varken den som får mäta
  eller maskinens konto. Skrivs i rutan Anslagstavlan i vyn Pist. Den
  publika sidan visar de meddelanden som gäller just nu, högst fem, det
  äldsta först, och alltid som text. Ett meddelande som gått ut ligger kvar
  i databasen tills en administratör tar bort det, men visas inte.
- **`oppet`** (13 december 2026, utlagt samma dag: reglerna, Snökoll, som
  skriver grenen under Admin → Anslagstavlan, och Spårkartan, som läser
  den).
  Förslag 9, som Kristian godkände 13 december; besluten står i
  `docs/forslag-oppettider.md`.
  `oppet/ord` är `{ fran, till, t }`: de ordinarie öppettiderna i hela
  minuter från midnatt, svensk tid (06–22 är 360 och 1320), öppningen före
  stängningen. Saknas den gäller 06–22. `oppet/stangning/s1` är
  `{ orsak, omf, fran, till, rad, notis, t }`. `orsak` är ett av `sno`,
  `brist`, `even`, `pist`, `annat` och `sasong` (säsongen är slut). `omf` är
  `hela` eller `delar`; pistning och säsongens slut gäller bara hela spåret,
  och vilka delar som är stängda sparas inte. `fran` och `till` är ögonblick
  i millisekunder, `till` efter `fran`; saknas `till` betyder det "vet inte
  än". `rad` är den egna raden, högst 120 tecken, och saknas när den är tom.
  `notis` står bara där när notisen är avstängd (`false`). `t` är molnets
  klocka. **Aldrig vem som stängde, och inget annat om en person.** Bara
  administratörer skriver, ändrar och tar bort: inte den som får mäta, fast
  den skriver på anslagstavlan bredvid. Att spåret öppnas i förtid skrivs
  som att `till` sätts till nu, så att stängningen ligger kvar som historik.
  Appen tar bara bort en stängning som inte har börjat, eller en den
  själv just lagt in (Ångra, den närmaste minuten); reglerna låter en
  administratör ta bort vilken som helst.
  Räkningen från tiderna till raden på Spårkartan står i
  `functions/oppet.js`, med prov i `test/oppet.test.mjs`.

### Varför det ser ut så

- **Det publika går aldrig genom kön med mätningarna.** Kön stannar när
  databasen säger nej, och det får det publika aldrig orsaka. Maskinens
  ställe köas inte alls, som läget i `nu`. Sträckornas tider väntar i
  telefonens minne tills nätet är tillbaka, men försvinner om sidan laddas
  om utan nät. Efter tre nej i rad slutar förarvyn försöka, säger det i
  kortet och mäter vidare.
- **Per sträcka, inte en enda tid för hela spåret.** Annars skulle ett pass
  som bara rättade till femtio meter se ut som att hela varvet var nyspårat.
  Kortet i förarvyn säger hur mycket av varvet som gjordes i samma omgång
  (inom sex timmar före den senaste tiden).
- **Den som inte startar passet syns inte**, men lämnar då inte heller någon
  tid för spårningen och inget snödjup: allt kommer ur samma pass.
- **Prov vid spåret märker sträckor.** Den som provar förarvyn vid spåret
  ska välja Transport, annars står provet som en spårning för allmänheten.
- **Kostnaden.** Alla sträckor med två tider är cirka 12 kB. En publik sida
  bör hämta `strack` och `snotemp` en gång när den öppnas och bara lyssna
  på `maskin`. Under ett pass skrivs `maskin` högst var femte sekund,
  runt 100 byte med det som följer med: hundra besökare i tre timmar blir
  cirka 20 MB, mot 360 MB per dygn i gratiskvoten. Budgetlarmet finns, men ingenting begränsar hur
  många som läser.

**Utlagt 1 december 17:40**, reglerna först och sedan appen. Kontrollerat
utifrån: utan inloggning går `/publikt` att läsa (den är tom) men inte
skriva eller ta bort i, alla andra grenar ger 401, den utlagda sidan är
samma fil som i repot, och bryggans hjärtslag gick vidare efter regelbytet.
Kristian provade samma kväll: en snötemperatur sparades och syntes både i
listan och i kortet "Det allmänheten ser". Maskinens sträcka och tiderna
för spårning är inte provade på riktigt; det kräver ett pass vid spåret.

Appen läser hela `/publikt` för inloggade (kortet i förarvyn). Den publika
sidan för gästerna (`publik/`, `docs/publik-sida.md`) läser den utan
inloggning, med en öppen läsning som först ger allt och sedan bara det som
ändras. Ett prov i `test/regler.test.mjs` går hela vägen: förarvyn skriver,
reglerna godtar, och sidans egen räkning läser det.

Gästernas notiser (5 december, inte utlagt) läser `/publikt` från
molnfunktionen `gastvakt`, men skriver aldrig där. Notisadresserna ligger
i en egen gren, `/publikNotis/{uid}`, som bara en anonymt inloggad telefon
skriver (sin egen) och ingen kan läsa utifrån; se `docs/publik-sida.md`,
"Notiser".

## Vem som får mäta

Så läggs en maskin upp med ett eget konto, när förarvyn finns:

1. I Firebase-konsolen, Authentication → Users → **Add user**: en adress
   (till exempel `pb100@pettersson.app`; den behöver inte gå att läsa) och
   ett långt lösenord. Lösenordet skrivs i `SECRETS.md`, aldrig i repot.
2. Kopiera kontots **User UID**.
3. En administratör skriver `/pist/konton/<uid>` = `"pb100"` och
   `/pist/maskiner/pb100` = `{ "namn": "PistenBully 100", "antenn": 3.0,
   "aktiv": true }`. Tills appen har en ruta för det görs det i konsolens
   dataredigerare.
4. Enheten i maskinen loggar in en gång med kontot och förblir inloggad.

Stängs maskinen av (`aktiv: false`) eller tas raden under `konton` bort
slutar kontot fungera direkt, utan att lösenordet behöver bytas.

**En medlems egen telefon** läggs till på samma sätt, utan nytt konto: en
administratör skriver `/pist/konton/<medlemmens uid>` = `"pb100"`. Medlemmen
loggar in med Google som vanligt. Det är så förarvyn kan provas innan en
fast enhet finns. I appen görs det i vyn Pist: en administratör ser rutan
"Maskinen och vilka som får mäta", med knappen "Låt mitt konto mäta" och
ett fält för någon annans id. Den som inte är tillagd ser sitt id i samma
vy. Bara en enhet i taget ska mäta
åt samma maskin; reglerna hindrar inte två, men de skulle skriva över
varandras läge.

En iPhone kan inte nå pucken från en webbsida, så en egen telefon som ska
mäta måste vara en Android med Chrome. En iPhone kan titta.

## Vad en säsong kostar

Uträknat 28 november ur den riktiga barmarken och appens spår.

**Hur mycket det är**

- Spårgatan har ungefär **20 000 meterrutor**: 16 600 inom fyra meter från
  spårlinjen, 19 500 inom fem, och nio av tio mätta barmarksrutor ligger
  inom 5,5 meter.
- En ruta i `yta` är 37 byte. Hela rutnätet blir **0,7 MB**.
- Alla sträckor i `strack` (233 stycken om tio meter) blir **11 kB**.
- Läget i `nu` är 140 byte. Var femte sekund i tre timmar blir 0,4 MB för
  den som tittar hela passet.
- Loggen är 26 byte per ruta, högst 0,5 MB per pass. Hundra pass blir
  **50 MB** på en säsong.

**Vad Firebase tar betalt för** (firebase.google.com/pricing, läst
28 november): lagring över 1 GB kostar 5 dollar per GB och månad, och
hämtning över 10 GB i månaden (räknat som 360 MB per dygn) kostar 1 dollar
per GB. Skrivningar kostar inte per styck. I det som hämtas räknas också
anslutningens egen trafik.

**Hur det går**

| | Per dygn | Mot gratisgränsen |
|---|---|---|
| Lagrat efter en säsong | cirka 51 MB totalt | 1 GB |
| Tjugo medlemmar öppnar översikten tio gånger var (`strack`) | 2 MB | 360 MB |
| Fem tittar på maskinen ett helt pass (`nu`) | 2 MB | 360 MB |
| Tjugo medlemmar hämtar hela rutnätet tre gånger var | 45 MB | 360 MB |

Det ryms alltså i gratiskvoten med god marginal, också den tyngsta raden.
Utan kvot alls vore det cirka 6 dollar på en säsong. Till det kommer det
appen redan hämtar (nuläget och ett dygn historik); den verkliga siffran
står under Usage i Firebase-konsolen.

**Regler som håller det så**

- Ingen vy lyssnar på hela `yta` som förval. Översikten läser `strack`, och
  rutnätet hämtas en gång när någon ber om varje meter.
- `yta` har index på `t`, så den som redan har rutnätet kan hämta bara det
  som ändrats sedan sist.
- `passdata` lyssnar ingen på. Den hämtas bara för att räkna om eller
  ladda ner.
- Lägg inte till fält per ruta utan att räkna om: varje byte per ruta är
  20 kB på rutnätet.

## Plattan i maskinen, `/pist/enheter`

16 december 2026, utlagt 17 december 22:06. Den lånade plattan (Zebra ET80, Windows 11 Pro, troligen
utan GPS) sitter i pistmaskinen resten av säsongen. Rapporten är ett
komplement till det fysiska stöldskyddet: den visar var plattan senast var
när den var igång och hade nät. En platta som är avstängd eller saknar nät
syns inte. Bakgrunden står i anteckningen om Zebra ET80 från 16 december.

- **`enheter/pb100`**: `{ ts, lat, lon, acc, kalla, pt, utan, batt, laddar }`.
  En post per maskin, som skrivs över: ingen historik. `ts` är molnets
  klocka. `lat`, `lon`, `acc` (osäkerheten i meter), `kalla` (`puck` eller
  `enhet`) och `pt` (när platsen togs, rättad mot serverns klocka) kommer
  alla fem eller ingen. `utan` säger varför platsen saknas: `fragas` (inget
  lov än), `nekad`, `av` (ingen plats, till exempel Platstjänster avstängda
  i Windows) eller `ingen` (webbläsaren kan inte). `batt` (hela procent)
  och `laddar` när webbläsaren ger dem. Inget namn och inget uid.
- **Vem skriver:** ett konto under `konton` som pekar på maskinen, med
  samma inloggningskrav som `nu`. **Inte** kravet att maskinen är aktiv:
  försvinner plattan stänger administratören av maskinen, och då ska den
  fortfarande synas. Tas kontot bort slutar den rapportera.
  Administratörer tar bort posten, ingen annan.
- **Vem läser:** bara administratörer. Appen lyssnar på grenen bara i
  administratörens telefon.
- **`pt` får vara högst en kvart gammal** (och högst två minuter i
  framtiden). Firebase lägger en skrivning som görs utan nät i kö och
  skickar den när nätet kommer tillbaka; `ts` blir då ankomsttiden och ett
  gammalt läge skulle se färskt ut. Appen skriver dessutom bara när
  `.info/connected` är sant.
- **I appen** (`enhSkicka`, `enhPlats`): en enhet skickar bara om den är
  markerad som maskinens platta under Pistmaskin → Inställningar
  (`snokollPlatta` i telefonens minne), aldrig för att kontot får mäta: en
  medlems egen telefon ska aldrig skicka var den är. Direkt när kontot och
  nätet är kända, sedan högst var femte minut. Platsen tas från pucken när
  den har ett läge (fix, float eller utan korrektioner), annars från
  `navigator.geolocation`, och då bara om lovet redan getts
  (`navigator.permissions`): föraren ska aldrig få en ruta. Lovet ges med
  knappen i Inställningar. Utan GPS gissar Windows ur wifinät och
  nätadress, hundratals meter till kilometer fel.
- **Administratören** ser "Plattan i … sågs senast …" under Admin →
  Pistmaskinen, och plattan som en lila prick på kartan med osäkerheten som
  streckad ring. Efter en kvart utan rapport står "hörs inte nu".
- **Batteriet** (`batt`, `laddar`) är det enda av batteriövervakningen som
  lämnar enheten. Förbrukningen och passens längd ligger i enhetens eget
  minne (`snokollBatteri`); se "Batteriet i plattan" i
  `docs/rtk-livematning.md`.
- **Inget larm är byggt.** Förslaget till gränser väntar på Kristian.

## Basstationen, `/bas`

10 december 2026. Den egna basen vid brunn 7 (UM982 och ESP32-POE-ISO) körde
survey-in vid varje omstart och flyttade sig då ungefär en meter (9 december:
1 m i sidled, 3,6 m i höjd). Nu hämtar den ett låst läge, en *uppställning*,
ur databasen. Gränssnittet bestämdes i sessionen för basens program (repot
`kristians_rtk`), med Kristians ja 10 december; ändras det här ska det ändras
där också. Stationens id är `bas1`.

| Gren | Vad | Vem skriver | Vem läser |
|---|---|---|---|
| `konton/{uid}` | Basens konto och dess station (`"bas1"`) | Administratörer | Administratörer; basen sin egen rad |
| `aktiv/{station}` | Uppställningen som gäller | Administratörer | Medlemmar; basen sin egen station |
| `uppst/{station}/{id}` | En uppställning: `{ lat, lon, h, ram, epok, kalla, fran, status, uid, namn, till?, text? }` | Administratörer, en gång | Medlemmar; basen sin egen station |
| `inmatning/{station}` | `true` = basen kör survey-in och sänder, och rapporterar förslag | Administratörer | Medlemmar; basen sin egen |
| `status/{station}` | Basens läge: `{ ts, lage, uppst?, dist?, sand, x?, y?, z?, fw? }` | Basen, skrivs över | Medlemmar |
| `forslag/{station}/{id}` | Basens egen inmätning: `{ ts, lat, lon, h, n? }` | Basen, bara nya; administratörer tar bort | Medlemmar |
| `kalib/{station}/{uppst}/{id}` | Kalibreringen mot barmarken: `{ ts, dn, de, dh, n, punkter, rest, uid, namn }` | Administratörer, bara nya | Medlemmar |

- **Uppställningen** står fast: `lat`, `lon`, `h` (över ellipsoiden), `ram`
  (`ITRF2020`, `ETRF2000`, `SWEREF99`), `epok` (decimalår), `kalla`
  (`ppk-lidk`, `onocoy`, `survey-in`, `hand`), `fran`, `uid` och `namn` går
  aldrig att ändra, och ingenting tas bort. `till`, `status` och `text` får
  ändras, men en avslutad uppställning blir aldrig aktiv igen, och en
  avslutad måste ha `till`. Ett nytt läge är en ny uppställning.
- **`aktiv`** får bara peka på en uppställning med `status: "aktiv"`. Appen
  lägger upp en ny, avslutar den gamla och byter i en enda skrivning
  (`basNy`), och avslutar genom att ta bort `aktiv` i samma skrivning
  (`basAvsluta`).
- **`status`** har alltid molnets klocka i `ts`. `lage` är `last`, `cache`,
  `ingen`, `inmatning`, `flyttlarm` eller `survey-in`; `dist` är meter i
  sidled mellan mottagarens eget läge och det låsta; `sand` säger om
  korrektioner skickas; `x`, `y`, `z` är det ECEF-läge den sänder. Basen
  skriver varannan minut och vid varje ändring, och försöker igen efter 15
  sekunder om det misslyckas. Appen räknar läget som gammalt efter fem
  minuter (`BAS_GAMMAL_MS`): kortet blir streckat och säger Tyst, aldrig
  Sänder. Lägena enligt basens program (10 december): `last` = sänder från
  uppställningen som gäller, senast hämtad (står kvar om databasen inte nås);
  `cache` = startade utan kontakt och använder kopian i flashminnet, byts mot
  `last` inom en kvart; `ingen` = ingen användbar uppställning, sänder inte
  (finns ingen aktiv i databasen raderas också kopian); `inmatning` =
  survey-in pågår eller är klar, sänder och lägger ett förslag; `flyttlarm`
  = eget läge mer än 10 m från det låsta, korrektionerna stoppade.
  `survey-in` skrivs inte av programmet men står kvar i reglerna. Under
  `last` och `cache` kan `sand` vara false de första minuterna, tills
  mottagarens eget läge bekräftat det låsta. Förslagen skickas utan `n`.
- **Basens konto** är ett eget lösenordskonto. Det läser bara `konton/{uid}`,
  `aktiv`, `uppst` och `inmatning` för sin egen station och skriver bara
  `status` och nya `forslag` där. Ett konto under `pist/konton` kan inte
  också vara bas, och reglerna nekar en bas som ändå står där.
- **`bas` på mätningarna.** `pist/kontroll/*` och `pist/pass/*/*` har det
  frivilliga fältet `bas` = `"bas1/{uppst-id}"`, satt ur `aktiv` när en
  kontrollpunkt sparas (`rtkSpara`) eller ett pass startar (`pistStarta`).
  Det är inte satt när ingen uppställning gäller. Gamla poster utan fältet
  gäller som förut. I ett pass går `bas` inte att byta, och i ett pass äldre
  än två dygn inte heller att lägga till eller ta bort. Efterberäknade pass
  räknas mot Swepos och får inget `bas`. Ett pass som startas av maskinens
  eget lösenordskonto får inget heller, eftersom det kontot inte läser
  `/bas`; telefonen i maskinen loggar in med Google sedan 4 december.
- **Kalibreringen** är samma räkning som Mätprovets sammanfattning
  (`kontrollSumma`), men bara på punkter med samma `bas`, och bara en
  förskjutning. `punkter` är kontrollpunkternas id, `rest` varje punkts
  avvikelse `id:dn,de,dh;…` i meter (tom där punkten inte räknas i den
  ledden). Den sparas av en administratör under Pistmaskin → Mätprov och
  ändras aldrig. Ingen rättning läggs på mätningarna av den.
- **Appen** läser `aktiv/bas1` och `uppst/bas1` för alla inloggade, och
  resten bara i administratörens vy Admin → Basstationen (förslagen bara de
  30 senaste). Allt är små poster.

## Inte löst än

- **Vädret i förarvyn.** En medlems telefon läser `/live` som vanligt, men
  maskinens eget konto får inte det. Ska den fasta enheten visa luft, fukt
  och våttemperatur behövs antingen en liten gren som bryggan eller
  molnfunktionen skriver, eller så får maskinkontot läsa just vädret.
- **Maskinens bredd.** Antennen mäter en linje. Om rutorna bredvid ska få
  samma höjd (maskinen jämnar ut snön i hela sin bredd) är inte bestämt.
- **Två maskiner.** Reglerna tillåter det, men då kan en gammal sändning
  från den ena skriva över en nyare ruta från den andra. Enheten får då
  jämföra tiden innan den skriver.
