# Livemätning av snödjup från pistmaskinen (RTK)

Påbörjat 28 november 2026. Snödjupet är snöytan minus barmarken. Snöytan
mäts av en RTK-mottagare på pistmaskinens hyttak varje gång maskinen kör,
och visas i Snökoll för inloggade.

## Beslutat (Kristian, 28 november)

- **All RTK-hantering hör hemma i Snökoll.** Snöprognos förblir en öppen
  prognosapp och ska inte hänvisa till RTK. Fliken Snödjup där (barmarken,
  mätpassguiden, Bluetooth, uppdragen) rörs inte förrän Snökoll har ersatt
  den, och tas sedan bort. Inga nya pass läggs in där under tiden.
- **Barmarken flyttas till Snökoll** och får en källa. Den kan trimmas
  efter säsongen om mätningen blir bättre.
- **En pistmaskin i vinter**, och mottagaren är **pucken** (SparkFun RTK
  Facet, samma som mätte barmarken). Den flyttas till maskinen.
- **Egen basstation vid spåret, ansluten till onocoy.** Inte på plats än.
- **Första byggsteget är sidan Mätprov** (nedan).

## Inte bestämt än

- **Skärmen i hytten: båda vägarna ska gå** (Kristian, 28 november). En
  Android som sitter fast i maskinen är smidigast, men en medlems egen
  telefon måste också kunna mäta, både för prov nu och senare. Reglerna
  tillåter båda (`docs/rtk-datamodell.md`). En iPhone kan inte nå pucken
  från en webbsida (Safari saknar Web Bluetooth), så en egen telefon som
  mäter måste vara en Android; en iPhone kan titta. En platta ska ordnas
  till maskinen (Kristian, 29 november), men förarvyn ska också gå på en
  telefon: på fyrhjulingen och under utvecklingen.
- Grenen `claude/lucid-wu-02ffe1` (förslag 4, gästsidan) är inte ihopslagen.

## Så hänger det ihop

    basen vid spåret → onocoy → pucken hämtar korrektionerna över wifi
    pucken → Bluetooth → skärmen i hytten → Snökoll → Firebase

- **Pucken hämtar korrektionerna själv** (NTRIP-klient över wifi från en
  telefon eller platta som delar nät i hytten). onocoy-uppgifterna finns då
  bara i pucken. De får aldrig stå i appen, i repot eller under `app/`.
- **Loop Back hos onocoy** (kontrollerat mot docs.onocoy.com 28 november):
  stationens egna NTRIP-uppgifter (console.onocoy.com → Reference Stations →
  NTRIP Credentials) används också i pucken, mot `clients.onocoy.com`, port
  2101 (2121 med TLS) och **stationens egen mountpoint**, inte NRBY_ADV.
  Tre samtidiga anslutningar är gratis, och datan får bara användas internt.
  Strömmen kommer först när onocoy godkänt stationens data; hur lång tid
  det tar står inte.
- **Pucken** (SparkFuns äldre RTK Firmware): wifi och Bluetooth går
  samtidigt, upp till fyra sparade nät, BLE väljs under System → Bluetooth
  Protocol. Appen läser NMEA över Nordics UART-tjänst, som Snöprognos gör.
- **Ingen nyckel finns sparad** (28 november): inte i `SECRETS.md`, inte i
  minnet, inte i anteckningarna.

## Referenssystemet — därför Mätprov

Barmarken är efterberäknad mot Swepos fasta koordinater för LIDK
(SWEREF 99, `docs/ppk-lidk.conf` i Snöprognos). Loop Back ger som förval
ITRF2020 vid dagens datum, som ligger decimetrar från SWEREF 99 i sidled
och glider 2–3 cm om året här.

**Kristian valde ETRS89 den 28 november**, under Advanced Settings →
"Reference Frame (Self-streaming)" på stationens NTRIP-uppgifter i onocoys
konsol (beskrivningen där är "LVSK"). SWEREF 99 är Sveriges variant av
ETRS89, så skillnaden mot barmarken bör bli liten, och ramen följer med
marken. Valet påverkar bara de egna mottagarna, inte det andra får från
stationen. I konsolen heter valet **"Europe ETRS89 - ETRF2000 (2010.0
epoch)"**, med rutan Epoch på 2010.0, som är onocoys förval för ramen.
Epoken är inte ändrad för hand och ska inte ändras.

Skillnaden är ändå inte säkert noll. SWEREF 99 är låst vid 1999,5 och
onocoys ram vid 2010,0, och däremellan har marken här höjt sig några
centimeter (landhöjningen; en uppskattning, inte uppmätt). Olika varianter
av ETRS89 skiljer dessutom någon centimeter, och hur pucken räknar sin
antennhöjd i realtid ingår också. Den ska **mätas**, inte antas: pucken med
RTK-fix läggs på punkter som finns i barmarken, och skillnaden blir en fast
förskjutning för säsongen.

**Ändra inte ramen, puckens antenninställningar eller basens koordinater
efter att kontrollpunkterna är mätta.** Görs det ändå måste de mätas om.

## Ställa in pucken mot onocoy

Fälten är kontrollerade mot SparkFuns källkod (`AP-Config/index.html` och
`NtripClient.ino` i sparkfun/SparkFun_RTK_Firmware) 28 november. Inte
provat på pucken än.

**Vänta tills basen skickar till onocoy** och stationens mountpoint syns i
konsolen. Svarar onocoy att lösenordet eller mountpointen är fel **stänger
pucken själv av NTRIP Client**, och rutan måste kryssas i igen.

1. Välj **Config** med knappen, anslut till wifi-nätet **RTK Config** och
   öppna `192.168.4.1`. Vänta tills sidan visar riktig firmwareversion.
2. **WiFi Configuration:** nätet pucken ska använda ute, alltså telefonens
   eller plattans delning (SSID 1 och PW 1; fyra nät får plats). Pucken kan
   bara 2,4 GHz. På en iPhone ska "Maximera kompatibilitet" vara på.
3. **GNSS Configuration → Enable NTRIP Client**, och sedan:
   - Caster Host: `clients.onocoy.com` (utan `http://`)
   - Caster Port: `2101` (pucken kan inte TLS, så inte 2121)
   - Caster User och Caster User PW: stationens NTRIP-uppgifter
   - Mount Point: stationens egen, som den står i konsolen ("In use by")
   - Mount Point PW: tomt
   - Transmit GGA to Caster: som den står
4. Låt resten stå som för barmarksmätningen: **Bluetooth Protocol BLE**,
   och NMEA-GGA och NMEA-GST på (appen behöver båda).
5. **Save Configuration**, vänta, och sedan **Exit to Rover Mode**. NTRIP
   går bara i Rover-läge.
6. Kontrollera `SFE_Facet_Settings_0.txt` på kortet, som i
   barmarksinstruktionen: filen läses sist och gäller. Där ska stå
   `enableNtripClient=1` och `ntripClient_CasterHost=clients.onocoy.com`.

**Läget 5 december:** wifi är sparat i pucken och fungerar (den anslöt
till ett sparat nät). NTRIP-klienten är på mot `clients.onocoy.com`, men
mountpoint saknas tills basen skickar. Pucken stänger då av klienten själv
när onocoy svarar nej, så kryssa i den igen när mountpointen finns. Pucken
står på "konfigurera över wifi" (`wifiConfigOverAP=0`): inställningssidan
nås på puckens IP-adress i det nät den anslutit till, inte via "RTK
Config". onocoy (Simon och Reka) erbjöd 4 december provkrediter för att
prova RTK live med en rover före basen. Det kräver en dataplan och
mountpointen `NRBY_ADV`, och fungerar bara om en onocoy-station ligger
inom 20–30 km; Kristian har frågat om det finns någon. API-åtkomsten i
onocoys konto är avstängd (Kristian, 5 december): ingen nyckel behövs.

**Basen har varit uppkopplad** (5 december): Kristians kompis fick igång
den och den anslöt till onocoy, men den står i Kungälv och är nedtagen
igen. Stationen syns under Reference Stations med en egen mountpoint, är
"Unvalidated" och offline. Enligt onocoys sida om Loop Back använder
pucken **stationens serveruppgifter** (Reference Stations → NTRIP
Credentials, pennan) och den mountpoint som står i konsolen, mot
`clients.onocoy.com:2101`; högst tre mottagare samtidigt, utan krediter.
onocoy bestämmer stationens exakta läge när den valideras, och en flyttad
station valideras om (onocoys FAQ; hur lång tid det tar står inte). Därför:
**validera den först där den ska stå i Lidköping, och mät kontrollpunkterna
först när den är validerad där.** Flyttas den efteråt ska de mätas om.
Uppgifterna (användarnamn, lösenord, mountpoint) skrivs bara in i pucken,
aldrig här.

**Basens programvara** ligger i ett privat repo som Mikael Wiktorell har
byggt (Kristian inbjuden 5 december; läst samma dag, ingenting ändrat).
En Unicore UM982 (flera band; GPS, GLONASS, Galileo och BeiDou) kopplad
till ett Olimex ESP32-POE-ISO, nät över kabel med ström (PoE) och wifi som
reserv. ESP32:n skickar mottagarens RTCM3 vidare till onocoy och delar
också ut den i det lokala nätet (egen caster, port 2101, utan lösenord).
Ingen webbsida och ingen fjärruppdatering: en ändring kräver USB och
PlatformIO. Meddelanden: MSM7 för de fyra systemen varje sekund, läget
(1006) och antennen (1033) var 30:e sekund.

**Viktigt för djupet: basen står på survey-in.** Vid varje start
medelvärdesbildar den sitt eget läge i minst två minuter, tills det håller
inom 2 m i sidled och 2,5 m i höjd, och sänder det som sitt läge. Varje
omstart (strömavbrott) ger alltså ett nytt läge, som kan skilja upp till
ett par meter. Hur onocoy hanterar det (om stationens validerade läge
ersätter basens eget i strömmen, också för Loop Back) står inte i onocoys
sidor. **Innan kontrollpunkterna mäts ska basen ha ett fast läge**
(`RTK_BASE_FIXED_*` i repot): logga basens ström några timmar på plats,
räkna läget mot Swepos som barmarken, och för in det. Då måste läget och
onocoys ramval (ETRS89 på uppgifterna) passa ihop, annars blir det fel
med ungefär en meter (skillnaden mellan ITRF2020 i dag och ETRS89). Det
avgörs när läget räknas, och kontrollpunkterna visar om det blev rätt.
Höjden i `mode base` ska kontrolleras mot Unicores manual (ellipsoid
eller havsnivå).

Stationens lösenord till onocoy står i repot (med flit, privat repo).
Görs repot publikt eller delas med fler ska lösenordet bytas i onocoys
konsol.

**En onocoy-station 2–3 km bort, `SWEVASLID1`** (Kristian såg den
5 december). **Kristian lutar åt den egna basen i första hand** (samma
kväll): han väntar på onocoys svar om krediter, och basen kan komma till
Lidköping redan måndag 7 december. Så nära ger stationen nästan samma
noggrannhet som en egen bas, och
den kan låta oss prova hela kedjan innan basen står i Lidköping. Förslaget
(inte bestämt): prova med provkrediterna, få RTK-fix i Mätprov, och
bestäm sedan om den egna basen behövs eller blir reserv.

- Den är inte vår, så Loop Back gäller inte: pucken behöver
  **NTRIP-uppgifter för mottagare** (som drar krediter), inte stationens
  serveruppgifter. `clients.onocoy.com`, port 2101, mountpoint
  `SWEVASLID1`. Hellre den fasta stationen än `NRBY_ADV`, så att vi vet
  vilken punkt allt mäts mot.
- **ETRS89 väljs under Advanced Settings på de nya uppgifterna också**,
  samma som på vår station, annars hamnar mätningen i en annan ram än
  barmarken.
- Kontrollera först i onocoys karta (Explorer) att den är validerad, oftast
  uppe och tar emot flera satellitsystem.
- Kontrollpunkterna blir mätta mot den stationens läge. **Byts station
  (till vår egen, eller om ägaren flyttar den) mäts de om.** Mät inte de
  riktiga kontrollpunkterna förrän det är bestämt vilken station som gäller.
- Vi styr inte över den: den kan tas ned utan förvarning.

**Lösenordet står i klartext i den filen.** Kopiera aldrig
inställningsfilen till repot eller till `matdata/`, och skicka inte kortets
innehåll vidare utan att ta bort den.

Att det fungerar syns i Mätprov: lampan RTK-fix, och korrektionens ålder
på någon sekund. Tappar pucken nätet försöker den igen med växande
väntetid (15 s, 30 s, 1 min, 2 min, sedan fem minuter i taget), som mest
30 gånger.

## Brunnslockens höjd, ur brunnsrundan 15 november

Räknat 19 december ur Snöprognos `matdata/ppk-2026-11-15-spar` (inte i
git): fixepoker inom 20 cm från brunnens valda läge, median per
efterberäkning (framåt och bakåt, continuous, 20° mask, GPS+Galileo), och
medianen av dem. Höjd över ellipsoiden mot LIDK, samma system som
barmarken, med pucken **liggande plant i hörnet där slangen kommer upp**.
Mätprov visar samma storhet ("höjd över ellipsoiden"), så skillnaden mot
tabellen är korrektionernas höjdfel, om pucken ligger på samma ställe.

Säkrast (minst tre beräkningar som stämmer på 1–2 cm):

| Brunn | Höjd (m) | Beräkningar | Spridning |
|---|---|---|---|
| 2 | 130,489 | 6 | ±1 cm |
| 4 | 127,644 | 6 | ±0,6 cm |
| 9 | 126,693 | 3 | ±0,2 cm |
| 14 | 123,167 | 7 | ±0,4 cm |
| 16 | 119,128 | 7 | ±0,5 cm |
| 18 | 111,419 | 7 | −1/+2 cm |
| 19 | 115,289 | 5 | ±1 cm |

Sämre: 1 (131,014; en beräkning 6 cm högre), 6 (126,584), 15 (121,825),
17 (113,933; ±2–3 cm), 13 (123,926; en beräkning 3 m fel). Bara åt ett
håll, inte oberoende: 3, 5, 8, 10, 11, 12. Brunn 7 bär väderstationen och
basen; 125,605. Tjäle kan ha lyft ett lock någon centimeter sedan
november, så använd flera brunnar och medianen; avviker en brunn mycket
mot de andra har locket rört sig eller pucken legat på fel ställe.

**I Mätprov** (utlagt 19 december 23:47): väljs en av de sju brunnarna
("lockets höjd känd") visar resultatet först skillnaden mot locket
(`LOCK_H`, `kontrollRakna` → `dlock`), och listan över kontrollpunkter har
den under höjden. Inte längre bort än fem meter från brunnen. Ingen
rättning läggs på av sig själv.

## Mätprov (byggt och utlagt 28 november, provat med pucken utan korrektioner)

Vyn `rtk` i `app/index.html`, nås från sidomenyn och från Översikt.
Reglerna och appen lades ut 28 november kväll, reglerna först. Kontrollerat
utifrån: sidan är samma fil som i repot, `/pist` svarar nej utan
inloggning, och barmarken går att hämta från Snöprognos.

**Provat av Kristian 28 november 22:21**, inloggad i Chrome på sin
Android, med den riktiga pucken: Bluetooth anslöt, och läge, höjd,
satelliter (12) och höjdosäkerhet (150 cm) kom fram. Både GGA och GST
kommer alltså över BLE. Barmarken var hämtad (8 735 rutor). Lampan visade
"Ingen korrektion", som den ska innan basen finns. **Inte provat:**
RTK-fix, en mätning, att spara en punkt, och att sidan ansluter själv igen
efter ett avbrott.

- **Pucken:** ansluts med Bluetooth (Chrome på Android eller dator). Visar
  läget (RTK-fix, float, ingen korrektion), satelliter, höjdosäkerhet och
  korrektionernas ålder. Tystnar pucken i fem sekunder visas värdena som
  gamla. Skärmen hålls tänd medan pucken är ansluten.
- **Mät en punkt:** 30 sekunder med pucken stilla. Bara värden med RTK-fix
  och höjdosäkerhet under 5 cm räknas (samma regel som i Snöprognos).
  Resultatet jämförs med barmarken i samma ruta och, om en brunn valts, med
  brunnens inmätta läge.
- **Kontrollpunkter:** sparas gemensamt under `/pist/kontroll`. Appen
  sparar det uppmätta (läge, höjd, spridning), inte skillnaden: den räknas
  mot barmarken varje gång, så att en trimmad barmark ger rätt svar.
  Sammanfattningen visar medianen i höjd, norr och öst.
- **Två sorters punkter behövs.** Brunnarnas hörn ligger 0,7–1,7 m utanför
  den mätta marken (fyrhjulingen körde gatans kanter; brunn 1 har ingen
  mätt ruta inom två meter). En punkt vid en brunn ger därför läget i
  sidled, och höjden mäts där fyrhjulingen körde. Bara punkter som ligger i
  en mätt ruta räknas i höjdens median, och rutan Pucken säger "på mätt
  mark" när pucken ligger rätt. Brunn 3, 5, 6, 8, 10, 11 och 12 är osäkert
  inmätta och räknas inte in i sidled. En punkt mer än fem meter från sin
  brunn räknas inte alls (fel brunn vald).
- **Ingen förskjutning läggs på av sig själv.** Den förs in i koden när
  Kristian har bestämt den.
- `?demo` har en låtsaspuck och en påhittad barmark, och sparar bara i
  minnet.

Reglerna: medlemmar läser; var och en lägger till och ändrar sitt eget,
administratörer allt; nyckeln kontrolleras (`firebase/database.rules.json`,
`pist/kontroll`). Prov i `test/app.test.mjs` och `test/regler.test.mjs`.

## Förarvyn (byggd och utlagd 28 november, provad med pucken utan korrektioner)

Reglerna och appen lades ut 28 november 23:45, reglerna först. Kontrollerat
utifrån: sidan är samma fil som i repot, och alla grenar under `/pist`
svarar nej utan inloggning.

**Provat av Kristian 28 november 23:58**, inloggad på sin Android med den
riktiga pucken, hemifrån: maskinen PistenBully 100 lades upp, hans konto
fick mäta, passet startade och skickades, och läget kom tillbaka från
databasen inom en sekund ("utan korrektion"). Bryggan hördes som vanligt
efter utläggningen. **Inte provat:** RTK-fix, att rutor mäts och skickas på
riktigt, nätavbrott, och en omladdning mitt i ett pass.

Provet visade en brist som är rättad (utlagd 29 november 00:08): läget
skickades också långt från spåret. Nu sparas inga rutor och skickas inget läge mer än
60 meter från spårlinjen (`PIST_NARA_M`). Maskinen syns då som igång, men
inte var. Den som glömt stoppa passet och åkt hem visar alltså inte var hen
bor. Kristian såg spärren fungera på telefonen 29 november 00:10: föraren
fick texten om att inget mäts, och medlemmarnas ruta visade "utan
korrektion · inte vid spåret".

Vyn `pist` i `app/index.html`, nås från sidomenyn och från Översikt. Den är
med flit en vy i Snökoll och inte en egen sida: då delar den inloggning,
puckens kod och barmarken med Mätprov, och en medlem kan prova den på sin
egen telefon. Vad som sparas står i `docs/rtk-datamodell.md`.

- **En knapp.** Starta ansluter pucken och börjar passet. Uppdraget
  (schakta, pista, spåra, transport) väljs före och ligger fast under
  passet. Stoppa avslutar passet, kopplar från pucken och frågar "Hur blev
  det?".
- **Tre lampor:** pucken, RTK-fix, nät.
- **Mätningen sköter sig själv.** Varje mätvärde med fix och höjdosäkerhet
  under 5 cm blir snöytans höjd i meterrutan där maskinen står: puckens
  höjd minus antennhöjden och rättningen. Kommer maskinen tillbaka till en
  ruta efter mer än tio sekunder gäller den nya ytan. Utan fix mäts inget.
- **Skickas glest.** Rutorna var femtonde sekund, läget var femte.
- **Inget pass går förlorat.** Allt läggs först i en kö i telefonen
  (`snokollPistKo`) och tas bort när databasen tagit emot det. Kön och ett
  pågående pass överlever en omladdning. Läget köas aldrig: ett gammalt
  läge som skickas sent skulle se färskt ut.
- **Gammalt ser gammalt ut.** Läget har databasens klocka. Är pucken tyst
  skickas inget läge, bara att maskinen är igång, och medlemmarnas ruta
  tonar ner ett läge som är äldre än tjugo sekunder.
- **Djupet** under maskinen visas stort, i förarnas steg (6 december,
  `DJUP_STEG`): rött under 40 cm ("För lite"), gult 40–70 ("Okej"), grönt
  70–100 ("Perfekt", målet är 70) och blått över en meter. Inom varje steg
  går färgen i nyans med djupet. Steget avgörs av hela centimeter, samma tal
  som visas. Samma färger i remsan, på kartan och i 3D. Förut var det gult
  under 20, turkost 20–50 och lila över 50, ur förslagen; en förare tyckte
  att färgerna var konstiga och ville ha vanliga signalfärger. Sedan
  7 december är under 20 cm ett eget mörkrött steg ("Alldeles för lite"):
  med för lite snö blev nästan allt rött, och i en kris måste det synas var
  det är riktigt dåligt (Kristian). Remsan säger då "Under 20 cm om 60 m"
  före "För lite om …", och sammanfattningarna räknar under 20 cm för sig.
  Det visas där barmarken är mätt eller framräknad mellan de körda
  linjerna (då står det så); snöytan sparas överallt.
- **Framför dig:** en remsa med femton rutor om tio meter i färdriktningen,
  färgade efter snödjupet, och en rad som säger var det blir för lite, under
  40 cm ("För lite om 40 m: 14 cm"). Djupet är det maskinen mätt i passet, annars det senast
  sparade. Där inget är mätt är rutan grå och texten säger det. Riktningen
  tas ur rörelsen på marken (minst två meter), så att mätbrus när maskinen
  står still inte vänder remsan.
- **Var du är** (2 december, Kristian bad om det inför första provpasset):
  ett kort med två bilder, ritade i appen utan bakgrundskarta och utan
  bibliotek, så att de fungerar utan nät. Till vänster hela spåret, till
  höger en närbild, 80 m tvärs över, med brunnarna, en skalstreck och norr
  uppåt. Pricken är puckens läge med maskinens rättning avdragen: grön med
  RTK-fix, gul med float, ljusblå utan korrektioner. Under står avståndet
  till spårlinjen, antalet satelliter och osäkerheten i sidled (ur
  GST-raden, fält 6 och 7), som också ritas som en ring när den är över
  0,3 m. Kartan visar läget redan före start, så fort pucken är ansluten.
  Medan passet går ritas det körda som en ljus linje (en punkt var femte
  meter, högst 2 000, bruten vid glapp över 30 m) och en pil visar
  färdriktningen. **Linjen finns bara i telefonens minne**: den sparas
  inte och skickas inte, läggs inte till längre än 60 m från spårlinjen,
  och börjar om med ett nytt pass. En puck som tystnat ger en grå, streckad
  prick med åldern utskriven. Lampan säger nu "GPS utan RTK" i gult när
  pucken har ett läge utan korrektioner, och "Ingen position" i rött när
  den inget har; förut stod det "Ingen fix" i rött i båda fallen. Provat
  med låtsaspucken och mätt i telefonbredd (320–412), inte med den riktiga
  pucken. Utlagt 2 december 18:07 och kontrollerat utifrån: samma fil som
  i repot, huvudena som i `firebase.json`, den publika sidan orörd.
- **Administratören** lägger upp maskinen (namn, antennhöjd, rättning) och
  vilka konton som får mäta, i samma vy.
- `?demo` kör en låtsaspuck längs spåret och skickar ingenting.

Inte gjort: kartan som följer maskinen, bandet över hela varvet och
markeringarna från förslagen; att ett pass avslutas av sig självt om
telefonen läggs undan.

**Plattan i maskinen** behöver ingen särskild inloggning. Den loggar in med
ett eget Google-konto, som läggs till som medlem och får mäta åt maskinen,
precis som en telefon. Reglerna tillåter också ett konto med lösenord för
maskinen, men appen har ingen inloggning för det.

### Telefonen i pistmaskinen (byggt och utlagt 4 december)

Kristian: "det behöver vara väldigt enkelt och utan strul annars kommer de
nog inte använda den", och föraren ska se om pucken behöver laddas. Det
byggda:

- **En knapp.** Starta ansluter pucken och startar passet i samma tryck.
  "Anslut bara pucken" finns kvar som en liten länk under, för den som vill
  se lamporna först (beslutet 1 december).
- **Pucken hittas av sig själv** när förarvyn öppnas, om telefonen har
  anslutit till den förut (`puckTyst`, med `navigator.bluetooth.getDevices()`).
  Då slipper föraren väljaren. Efter Stoppa eller "Koppla från pucken"
  ansluter den inte själv förrän vyn öppnas igen eller skärmen tänds igen.
  Finns inte `getDevices()` i telefonens Chrome händer ingenting, och Starta
  visar väljaren som förut. **Provat med den riktiga pucken 4 december
  kväll** (Kristian): utan flaggan i steg 5 nedan kom väljaren varje gång,
  med flaggan på fungerar det.
- **Pist som startvy** (utlagd 4 december 23:20). I rutan "Den här telefonen" längst ner
  i Pist väljs vilken vy appen öppnas i på just den telefonen, Karta eller
  Pist (`snokollStart` i telefonen). En larmnotis öppnar ändå larmen.
  Pist står också som en stor knapp överst på Översikt, eftersom den inte
  ryms i telefonens rad längst ner.
- **Telefonens batteri** står bland lamporna: grönt när den laddar, grått
  när den inte laddar, gult under 50 % utan laddning, rött under 20 %
  ("ladda nu"). Telefonen i hytten ska sitta på laddning, så "laddar inte"
  betyder att sladden eller uttaget inte fungerar. Ur
  `navigator.getBattery()`, som finns i Chrome på Android men inte på iPhone;
  där visas inget batteri.
- **Puckens batteri går inte att visa i appen** (utrett 4 december). Pucken
  har SparkFun RTK Firmware v4.4 (inte RTK Everywhere). Den läser batteriet
  (bränslemätaren) men skickar det bara till skärmen, till serieporten och
  till sin wifi-sida. Över Bluetooth går bara GNSS-strömmen från
  ZED-F9P, och det som kommer in över Bluetooth går rakt till ZED-F9P
  (korrektioner). Wifi-sidan visar batteriet, men pucken stänger av
  Bluetooth innan den startar wifi-sidan, så den går inte att läsa under ett
  pass. Det finns också ett inställningsläge över Bluetooth (tre
  escape-tecken), men då slutar GNSS-strömmen. Förarvyn påminner därför
  ovanför Starta: "Före start: titta på puckens skärm att batteriet räcker.
  Det syns inte i telefonen." RTK Everywhere, som har ett kommando för
  batteriet, görs för de nyare mottagarna (Facet v2, Torch, EVK, Postcard);
  SparkFun listar inte den första Facet bland dem. **Kristian bestämde
  4 december att pucken stannar på v4.4** ("ok, vi kör med v4.4 då").

**Så ställs telefonen i ordning, en gång** (stegen är skrivna om 12
december, när gamla Pist togs bort och förarpanelen blev vyn man mäter i;
punkterna ovan beskriver hur det såg ut då de skrevs):

1. Ett eget Google-konto för telefonen, inte en persons. En administratör
   lägger till det som medlem och under maskinens konton (Admin →
   Pistmaskinen).
   Kontot kan då läsa allt i Snökoll, som alla medlemmar. Det är
   godkänt (Kristian, 4 december).
2. Logga in i Chrome och öppna https://snow.pettersson.app. Installera
   appen (Chromes meny → "Installera app" eller "Lägg till på
   startskärmen"). Logga in i appen med telefonens konto. Förarna loggar
   aldrig in.
3. Tillåt Bluetooth: Androids inställningar → Appar → Chrome → Behörigheter
   → "Enheter i närheten" (på äldre Android: Plats). Platstjänsten ska vara
   på.
4. Öppna förarpanelen (Pistmaskin), tryck på ett uppdrag och välj pucken
   (A772) en gång. Stoppa med två tryck på samma uppdrag.
5. Prova att pucken hittas av sig själv: stäng appen, starta pucken, öppna
   appen och förarpanelen. Står det "GPS utan RTK" eller "RTK-fix" överst
   utan något tryck fungerar det.
   Gör den inte det (så var det på Kristians telefon): öppna `chrome://flags`
   i Chrome, sök på "Web Bluetooth new permissions backend", sätt den till
   Enabled och starta om Chrome.
   Finns inte inställningen alls, och lampan ändå inte blir grön, får
   föraren välja pucken i väljaren vid varje start.
6. Ström från 12 V med en USB-laddare i hytten. Lampan ska säga "laddar".
7. Skärmen hålls tänd av appen medan pucken är ansluten. För att den ska
   vara tänd också före start: Androids utvecklaralternativ → "Håll
   skärmen på" (vid laddning).
8. "Fäst app" (Androids inställningar → Säkerhet, ibland under "Fler
   säkerhetsinställningar"; namnet skiljer mellan tillverkare). Öppna
   Snökoll, gå till översikten över öppna appar, tryck på appens ikon →
   Fäst. Då kan föraren inte råka lämna appen.
9. Puckens batteri: titta på puckens skärm före passet, och ladda den
   mellan dagarna.
10. Pistmaskin → Inställningar, "Den här telefonen": välj Förarpanelen.
    Då öppnas appen direkt i förarpanelen. En telefon som hade valt
    gamla Pist gör det av sig själv.

**Beslutat (Kristian, 4 december):** telefonens Google-konto blir medlem
och får läsa hela Snökoll, som alla medlemmar ("ja det är OK"). Den som
sitter i hytten kan alltså se driftdatan. Ett eget konto med lösenord som
bara får mäta behövs inte, och appen får ingen inloggning för det.

### Förarpanelen (prov), byggd 9 december — inte utlagd

Vyn `panel` är förslag 6 (`docs/forslag-forarvy.md`, "Byggd som provvy i
Snökoll") ovanpå samma mätning som Pist: samma pass, samma kö
(`snokollPistKo`), samma sändningar. Gamla Pist finns kvar och fungerar
som förut. Den ligger på grenen `claude/utb-panel-b79141` och är inte
utlagd. Bara appen behöver läggas ut för den; reglerna är orörda.

Det som rör mätningen:

- **Mätmotorn är inte omskriven.** Tre ställen är ändrade:
  `pistStoppa(behallPuck)` har en valfri parameter, så att panelen kan
  byta uppdrag utan att pucken kopplas från (utan parametern gör den som
  förut); `puckTappad` letar vidare var 20:e sekund medan ett pass går, i
  stället för att ge upp efter fem försök (också i gamla Pist); och
  `puckRita` ritar om panelen också.
- **Byte av uppdrag** är stopp och start: det gamla passet får `slut` och
  `rutor`, läget tas bort, och ett nytt pass börjar med nytt id. Ett byte
  i samma sekund som passet började görs inte, eftersom passets id är
  klockslaget på sekunden.
- **Telefonens GPS** visas bara på den egna skärmen, när pucken varit tyst
  i tio sekunder under ett pass. Den skrivs aldrig till `puck.gga`, så
  varken rutor, läget (`pist/nu`) eller det publika kan få den. Läget som
  skickas medan pucken är tyst är som förut: utan plats.
- **`pist/yta` hämtas en gång** när panelen öppnas, som i 3D-vyn. Ingen
  lyssnare. Passets egna rutor läggs ovanpå ur telefonens minne.
- **Utan RTK-fix** står det "Inget djup mäts" i mätaren. Kartan, profilen
  och tipset visar det som mätts förut.
- **Längre än 60 m från spåret** visas läget på skärmen med "Inte vid
  spåret", och inget skickas (som förut, `PIST_NARA_M`).

Inte provat: den riktiga pucken, RTK-fix, maskinen, riktiga rutor på
kartan och telefonens GPS i hytten. Se listan i `docs/forslag-forarvy.md`.

### Batteriet i plattan (16 december, utlagt 17 december)

Kristian: plattan i maskinen laddas bara inomhus, aldrig i maskinen (att
ladda den kall skadar batteriet), så den ska klara ett till fyra pass på en
laddning. Föraren ska se hur länge den räcker och få veta när den ska in.

- **Tid kvar** räknas i appen, inte ur `dischargingTime`, som Chromium på
  Windows ofta ger som Infinity eller låter hoppa. Förbrukningen (procent
  per timme) mäts medan enheten går på batteri med sidan synlig: en sträcka
  räknas när den är minst 20 minuter lång och nivån sjunkit minst 3 %.
  Laddning, en dold sida eller viloläge (timrarna står still mer än tre
  minuter, `BATT_SOMN_MS`) börjar om sträckan. Sparas i enhetens minne
  (`snokollBatteri`) som ett glidande medel, en tredjedel ny mätning, och
  hålls mellan 2 och 150 %/h. **Tills en egen mätning finns antas 25 %/h**
  (`BATT_ANTAG`), och rutan säger att tiden bygger på ett antaget värde.
  Tiden avrundas nedåt, till halvtimmar och under en timme till tio minuter.
- **"Räcker till ungefär N pass"**: medianen av de fem senaste passens längd
  (minst tio minuter). Ett byte av uppdrag är samma pass.
- **Varningen**: under **två timmar kvar** (`BATT_VARNA_H`), på batteri och
  utan pass, står "Batteriet räcker ca X h. Ta in plattan och ladda den
  inomhus före nästa pass." i gult i stället för tipset före start, under
  betyget efter passet och i batterirutan. Batterilampan blir röd. Det
  stoppar ingenting.
- **Batterirutan** överst i menyn när inget pass går: procent, tid kvar,
  antal pass, om den laddar.
- **Skärmlåset** (wakeLock) hålls bara under ett pass, eller medan enheten
  laddar. Efter passet på batteri släpps det, så att Windows kan släcka
  skärmen och somna (menyn säger "Plattan somnar om ca 10 min"; de tio
  minuterna är Windows egen inställning, inte appens). Det tas igen när ett
  pass startar.
- **Efter viloläge** märker panelen att klockan hoppat mer än en minut
  (`fpVaknade`) och letar efter pucken igen (`puckTyst`, samma väg som när
  skärmen tänds), mäter batteriet och tar skärmlåset om det behövs.
- 25 %/h och två timmar är förslag. Kristian justerar.

Inte provat: den riktiga plattan, hur snabbt ET80 faktiskt tappar i kyla,
och om Windows vaknar med Bluetooth igång så att pucken hittas.

### Pucken och helskärm på plattan (utlagt 17 december)

Första starten på ET80 (Edge med `--app=https://snow.pettersson.app/
--start-fullscreen --no-first-run` från maskinens autostart): Snökoll
öppnade inloggad i förarpanelen, men inte i helskärm, och föraren fick
välja pucken i Edges väljare.

- **Varför väljaren kom:** appen gjorde ett enda tyst försök
  (`getDevices` och `gatt.connect`, åtta sekunder) när panelen öppnades,
  och inget mer förrän panelen öppnades igen. Var pucken inte på just då,
  eller trycktes ett uppdrag inom 20 sekunder efter försöket, gick trycket
  rakt till `requestDevice`. Försöket krävde inget tryck. Om `getDevices`
  alls gav pucken i Edge före flaggan "Use the new permissions backend for
  Web Bluetooth" är inte provat.
- **Nu:** panelen letar var 20:e sekund så länge den står öppen utan puck
  (`fpTick` → `puckTyst`). Ett tryck på ett uppdrag försöker direkt
  (`puckAnslut('panel')`) och visar **aldrig** väljaren för en puck som
  enheten redan har tillstånd till. Då står det i stället "Pucken hittas
  inte – är den påslagen? Starta den så ansluter plattan av sig själv.", som
  ruta direkt och i rådet före start efter 25 sekunders letande
  (`PUCK_BORTA_MS`), där batterivarningen går före om båda gäller (båda får
  inte plats i 320 punkters bredd). Väljaren kommer bara första gången (ingen puck med
  tillstånd) och med **Välj puck** i menyn, som går direkt till väljaren så
  att trycket gäller. Knappen Anslut pucken i Mätprov gör som förut.
- Där `watchAdvertisements` finns väntar appen upp till fem sekunder på att
  pucken hörs innan den ansluter. I Chromium på Windows ligger den bakom en
  experimentflagga; utan den räcker `getDevices` och `connect` med
  tidsgräns. En anslutning som inte blivit klar på åtta sekunder avbryts
  med `gatt.disconnect()`.
- **Helskärm:** webbläsaren tillåter `requestFullscreen` bara vid ett tryck.
  Panelen tar helskärm vid förarens första tryck och igen vid nästa tryck
  om den lämnats (Esc, svep), bara på en enhet som är maskinens platta
  eller öppnar i förarpanelen (`helVill`). Helskärm i menyn visar på/av och
  tar den ur, och då kommer den inte tillbaka förrän knappen trycks igen.
  Välj puck tar inte helskärm (`data-valjare`), eftersom väljaren behöver
  trycket. Manifestets `display` gäller bara en installerad app, inte Edge
  med `--app`, och "fullscreen" där skulle gälla alla telefoner.
- Edges kioskläge går inte: det körs InPrivate och tappar inloggningen.
- Ett uppdrag som kan visa väljaren (ingen puck med tillstånd än) tar inte
  helskärm heller, eftersom `requestFullscreen` i Chromium kan förbruka
  trycket som väljaren behöver. Helskärmen tas på `pointerup`, inte
  `pointerdown`: på en pekskärm ger webbläsaren lov först när fingret lyfts.
- **På högkant** (ET80 står så i hytten, runt 960 × 1440 punkter vid 150 %
  skalning) var panelen ritad i telefonens mått. Nu blir mätaren, profilen,
  rutan och knapparna större från 700 punkters bredd och 1000 punkters höjd
  (uppdragsknapparna 88 i stället för 60). Granskat i 960 × 1440 och
  720 × 1080 i förhandsvisningen, inte på plattan.

Efter en omstart av Edge sa plattan att pucken inte hittades fast den var
på (17 december kväll): Edge mindes pucken men anslutningen misslyckades.
Troligen räknar Chromium en ihågkommen puck som borta tills den hört den
sända, och `watchAdvertisements` kräver i Edge på Windows flaggan
Experimental Web Platform features (inte bekräftat). Under Meny → Lamporna
står nu vad det senaste tysta försöket stannade på (`puckSenast`), utlagt
17 december 23:07. Utan flaggan ansluter Välj puck direkt, en gång efter
varje omstart.

**Svaret samma kväll:** raden sa "Webbläsaren minns ingen puck". Edge på
plattan har ingen flagga för Bluetooth och ingen sida för sparade
Bluetooth-enheter (`edge://settings/content/bluetoothDevices` finns inte),
så lovet till pucken gäller bara så länge Edge är igång. Efter en omstart
av Edge eller plattan behövs väljaren en gång (ett uppdrag eller Välj
puck); efter viloläge ska den tysta anslutningen räcka (inte provat).
Chrome med flaggan "Use the new permissions backend for Web Bluetooth" är
en möjlig väg, inte provad; om flaggan finns i dagens Chrome är inte
kontrollerat.

Inte provat: på plattan, med den riktiga pucken, och om Edge på Windows
lämnar helskärm när Bluetooth-väljaren visas.

### Stoppa och starta igen utan väljaren (utlagt 21 december 23:11)

Felrapport från 20 december: efter Stoppa gick det inte att starta ett nytt
uppdrag förrän pucken valts med Meny → Välj puck. Oklart om det var i Edge
eller Chrome.

- **Stoppa kopplar från med flit**, och nästa start gick helt via
  `getDevices()`. Byte av uppdrag rör inte anslutningen, inte heller medan
  Bluetooth är brutet (prov finns).
- **Troligaste orsaken, inte bekräftad på plattan:** `getDevices()` gav
  pucken, men anslutningen misslyckades eller tog mer än åtta sekunder. Då
  säger panelen att pucken inte hittas och visar aldrig väljaren. Bara Välj
  puck, som inte har någon tidsgräns, hjälper. Hade listan varit tom skulle
  väljaren ha kommit direkt vid trycket på uppdraget.
- **I Chromiums källkod** (main, läst 21 december; Edge kan skilja sig): utan
  den nya behörighetsmodellen svarar `getDevices()` bara med enheter som
  datorn just då känner till, och `connect()` kräver att pucken finns i samma
  lista. På Windows rensas listan inte efter en viss tid, men den försvinner
  när sidan laddas om. På Android rensas den efter tre minuter. Där kan
  också ett sparat objekt sluta fungera.
- **Nu** behåller sidan pucken som objekt (`puckObj`) och ansluter direkt till
  den, utan `getDevices()`, med 15 sekunders gräns (`PUCK_DIREKT_GRANS_MS`,
  valt och inte mätt). Efter en omladdning eller omstart är objektet borta
  och väljaren kan behövas en gång. Appen laddar om sig själv när en ny
  version lagts ut och den kommer fram på skärmen.
- **Anslutningen låg inte kvar efter Stoppa** (ändrat 26 december, se
  nedan). Plattan har kraschat i
  strömsparläge av okänd orsak, och hur en öppen anslutning påverkar vilan
  är inte provat.
- **Senaste avbrottet** sparas i enheten (`snokollPuckAvbrott`) och står
  under Meny → Lamporna: när, varför, hur många försök som misslyckades,
  det senaste felet och hur pucken kom tillbaka. Händer felet igen är det
  den raden som ska läsas av.

### Nytt flöde, omgång 1 (byggt och utlagt 26 december)

Uppdraget kommer från Kristian, 26 december: puckens nya fasta plats, en
anslutning som inte kräver något av föraren, och körningar som sparas även
när ingen valt uppdrag.

**Puckens plats sedan 23 december (Kristian mätte):** 5 cm bakom hyttens
bakvägg, 76 cm till **vänster** om maskinens mitt, 2,54 m från marken till
puckens undersida. Till fräsens bakkant är det cirka 4,1 m, taget ur
ritningen (4,0–4,2) och inte mätt.

- Platsen ställs in under Admin → Pistmaskinen: `sida` (minus = vänster)
  och `fras` (meter bakåt). Saknas de gäller den gamla platsen, 0,92 m åt
  höger. Båda sparas i varje pass, som antennhöjden, så att ett gammalt pass
  går att räkna rätt. Efterberäknade filer från före `PUCK_FLYTT`
  (23 december 12:00 svensk tid) får den gamla platsen och 2,59 m.
- **Reglerna måste läggas ut före appen**, annars nekas passen med de nya
  fälten. **Antennhöjden 2,54, 0,76 vänster och 4,1 ska ställas in före
  nästa pass**, av Kristian. Rättningen i höjd, 0,16, står kvar.
- Maskinen på kartan är ritad i meter, med pucken där den sitter
  (`fpMaskinSVG`). Den är aldrig smalare än 22–24 punkter, så på Hela är den
  större än i verkligheten.
- **Fräst och mätt är två olika saker på kartan.** Fräsens väg ritas som ett
  frostat band, 3,13 m brett, bakom maskinen (`frasLinjer`). Där är ytan
  fräst men djupet inte mätt. Snödjupets färger ritas ovanpå, bara i rutorna
  under pucken. Bandet ritas bara med Pista och Spåra; Schakta, Transport och
  backningar ritas som en tunn linje. Det finns bara i minnet, sparas och
  skickas aldrig, och finns inte i 3D-vyn.
- Bandet ligger efter vart **fronten** pekar, inte rörelsen
  (`frasLage`, `pist.fr`). Backar maskinen ut ur garaget innan fronten är
  känd rättas bandet när den är det. Med Pista och Spåra räcker det med 50 m
  åt andra hållet (`FP_BACK_FRAS_M`) i stället för 100: längsta backningen i
  de passen var 16 m.
- **Kartans håll och vändningarna:** pucken svänger ut åt andra hållet än den
  sitter, så vändningen på stället känns nu igen åt höger. Förarna vänder
  oftast åt vänster, och då står pucken nästan still: vändningen upptäcks
  först när maskinen kört en bit. Provat genom att räkna om fem riktiga pass
  till den nya platsen. Inget pass med den nya platsen är sett.

**Anslutningen.**

- Pucken är kvar efter Stoppa. Själva pucken behöver ingen frånkoppling; det
  är plattan som ska kunna somna utan öppen Bluetooth-anslutning (den har
  kraschat i strömsparläge av okänd orsak).
- Därför kopplas den från just innan i stället: när skärmen släcks utan pass,
  eller efter åtta minuter stilla utan ett tryck (`PUCK_VILA_MS`; Windows
  somnar efter tio). Bara på batteri. Nästa tryck på skärmen ansluter igen.
- Minns webbläsaren ingen puck står en stor knapp, **Anslut pucken**, där det
  annars står "Välj uppdrag". Webbläsaren kräver ett tryck för sin lista, så
  det går inte att göra helt automatiskt efter en omstart av plattan.
- Ett tryck på ett uppdrag ansluter fortfarande, som förut. Välj puck finns
  kvar i menyn, och Koppla från pucken är ny där (bara en enhet i taget kan
  vara ansluten).

**Körningar utan uppdrag** (`spel…` i koden).

- När förarpanelen är öppen, pucken har läge och maskinen är vid spåret
  sparas körningen utan att något valts. **Bara i enheten**: inget går till
  databasen, kartan eller gästerna förrän någon svarat vad det var.
- Panelen visar "340 m utan uppdrag". Väljs ett uppdrag startar passet som
  vanligt, och frågan "Var det också Pista?" kommer. Annars tar körningen slut
  efter åtta minuter stilla, och frågan ligger kvar i panelen och i Efter
  passet.
- Svaret ger ett vanligt pass (id:t slutar på `-i…`) med tiderna från när det
  kördes. Rutor och sträckor som mätts senare skrivs inte över. Spåra och
  Pista markeras också för gästerna, med mätningens tid.
- "Provkörning, släng" tar bort den, med två tryck.
- Bara det som mäts i rörelse sparas. Under 150 m, eller aldrig 40 m från där
  den började, slängs utan fråga: en maskin i garaget ger ingenting. Mätprov
  sparas aldrig, för där bärs pucken.
- Klarar nätavbrott, och en omladdning inom tio minuter fortsätter samma
  körning. Obesvarade körningar ligger kvar i 14 dygn. Taket är 1,5 miljoner
  tecken, runt 17 varv; sedan sparas inga fler rutor.
- Kör maskinen till garaget efter Stoppa kommer frågan om vägen är över
  150 m. Omgång 2 (sista varvet före parkering) bygger vidare på det här.
- En spårning går redan att skriva in för hand: Efter passet → Skriv in en
  spårning.

Provat med prov, i emulatorn och med låtsaspucken i `?demo` (320–412,
liggande och 960 × 1440). **Inte provat med den riktiga pucken, på plattan
eller i maskinen.**

Utlagt 26 december 13:51 (Kristians ja), reglerna först och sedan appen, när
maskinen stått still sedan 23 december. Kontrollerat utifrån: samma filer som
i repot på alla tre adresserna, de utlagda reglerna är samma som filen, bara
`/publikt` går att läsa utan inloggning och ingenting går att skriva, och
bryggan skrev vidare. Inte sett inloggad. **Den nya platsen gäller först när
den är inställd under Admin → Pistmaskinen**; tills dess räknar appen med
den gamla.

### Nytt flöde, omgång 2: sista varvet (byggt och utlagt 26 december)

Kvällen slutar oftast med en spårning, men föraren glömmer ibland att byta
uppdrag. Då står inget som spårat för gästerna. När maskinen parkerat frågar
panelen därför: **"Var det sista en spårning på 1,4 km?"** Ja märker
sträckorna för gästerna med tiden de kördes. Nej ändrar ingenting. **Det
gästerna ser ändras aldrig utan ett ja.**

**När frågan kommer** (`sistaProva`):

- Maskinen har stått 30 sekunder vid någon av de två parkeringarna, garaget
  (58,50364, 13,08780) eller skogen mitt emot (58,50369, 13,08837). Platserna
  är lästa ur passen 2–20 december och bekräftade av Kristian på en flygbild
  26 december. Zonen är 25 m, eftersom läget är sämre
  under träden, och maskinen ska vara minst 7 m från spårlinjen. En vändning i
  infarten är för kort för att räknas (9 december).
- Passet stoppas vid garaget. Då kommer frågan före "Hur blev det?".
- Pucken tystnar vid garaget i mer än en minut.
- Plattan stängdes av innan dess: då kommer frågan nästa gång appen startar.
- Ingen fråga om föraren valt Spåra minst 100 m av varvet, om varvet är
  kortare än 300 m, eller om minst 90 % redan står som spårat.

**Vad som är sista varvet** (`sistaVarvet`). Enheten för en logg över vilken
sträcka maskinen kom till, när och med vilket uppdrag (`snokollVarv`). Den
lämnar aldrig enheten. Räkningen går bakåt från parkeringen till där maskinen
börjar köra om samma sträckor. Den beror inte på vilket håll maskinen kör. En
paus på minst 90 sekunder vid garaget delar också. Ut och tillbaka på samma
sida av gatan räknas som samma varv. Längden är antalet sträckor, var och en
räknad en gång, så den är kortare än den körda vägen när maskinen kört en
omväg.

**Frågan ligger kvar tills någon svarat**, som en knapp på kartan och som ett
kort i Efter passet, i högst en vecka. Den sparas i enheten (`snokollSista`)
och under `pist/fraga`, så att den som får mäta kan svara från sin egen
telefon när plattan är avstängd. Det finns en fråga i taget: ett nyare varv
ersätter ett äldre som ingen svarat på. Ett ja som ges utan nät skickas när
nätet är tillbaka.

**Kört utan uppdrag** (omgång 1) följer inte med till databasen. Där svarar
man på plattan. Ett ja delar körningen: varvet blir ett pass med Spåra, och
det som kördes före väntar på sin egen fråga.

**Notisen till gästerna** går bara om spårningen är högst tre timmar gammal
(`functions/gast.js`, oförändrat). Svarar någon nästa morgon ändras kartan,
men ingen notis går ut.

**Provat mot fem riktiga pass** (.pos-filerna, bara läsning):

| Kväll | Frågan kom | Varvet | Längd |
|---|---|---|---|
| 2 december | 22:16 | 22:05–22:16 | 820 m |
| 6 december | 22:20 | 22:11–22:20 | 800 m |
| 9 december | 23:35 | 23:23–23:35 | 810 m |
| 15 december | ingen fråga | 230 m, för kort | |
| 20 december | 22:35 | 22:13–22:34 | 1 370 m |

20 december stämmer med vad Kristian vet: spårning 22:12–22:35. För 6
december sa Kristian cirka 22:12.

Provat också med prov, baklänges, i emulatorn och med låtsaspucken i
`?demo` (320–412, liggande, 960 × 1440 och 1440 × 960). I `?demo` kommer
frågan var man än stoppar, efter minst 40 m. **Inte provat med den riktiga
pucken, på plattan eller i maskinen.** Passen är mätta med puckens gamla
plats. Reglerna måste läggas ut före appen: utan `pist/fraga` finns frågan
bara i plattan.

Utlagt 26 december 14:27 (Kristians ja), reglerna först och sedan appen, när
maskinen stått still sedan 23 december. Kontrollerat utifrån: samma filer som
i repot på alla tre adresserna, de utlagda reglerna är samma som filen, bara
`/publikt` går att läsa utan inloggning och ingenting går att skriva, och
bryggan skrev vidare. Inte sett inloggad.

### Nytt flöde, omgång 3: notisen och följ-vyn (byggt och utlagt 26 december)

Alla i Snökoll, också volontärerna, får en notis när spårningen börjar.
Trycket öppnar en vy där man följer maskinen (Kristian, 26 december:
delaktighet föder engagemang).

**Notisen** skickas av molnfunktionen `pistvakt` (`functions/pistvakt.js`,
varje minut, skild från larmvakten så att ett fel här aldrig stoppar larmen):

- När föraren valt Spåra, maskinen har ett färskt läge vid spåret och det
  synts i två körningar i rad. Notisen kommer därför en till två minuter
  efter valet. En notis går inte att ta tillbaka, och ett felval rättas oftast
  inom minuten. Läget krävs för att ett prov hemma inte ska gå ut till alla.
- Högst en per spårning. Samma spårning pågår tills maskinen inte spårat på
  två timmar, vad föraren än byter till däremellan.
- Aldrig 22:30–06:00 svensk tid. Börjar spårningen då kommer ingen notis i
  efterhand heller. Spärren ligger på servern. En telefon som saknar nät får
  inte notisen efter 22:30, för den slutar gälla då.
- **Aldrig i efterhand**, när frågan om sista varvet får ett ja: då finns
  inget att följa, och det sker oftast sent på kvällen.
- Valet "Pistmaskinen" under Min profil → Notiser (`pist` under `/notis`),
  på för alla roller tills någon stänger av det.
- Minnet ligger i `/pistlage`, som ingen regel öppnar.

**Följ-vyn** (`folj`, `vFolj`) är förarpanelens karta, zoomlägen, profil och
djup, utan allt annat. Två knappar: Till Snökoll och Snödjupet i 3D. Den kan
inte ändra något och rör aldrig pucken, passet eller kön. Den öppnas också
från maskinen på kartan ("Följ maskinen"). Förarens panel och följ-vyn ritas
av samma kod på varsitt tillstånd (`fpTillstand`), så ett pass på samma enhet
påverkas inte.

- Läget läses ur `pist/nu`, som förarens enhet redan skickar var femte
  sekund. Fler som följer ger ingen mer trafik på plattans abonnemang.
- Efter tjugo sekunder utan nytt läge blir maskinen grå, djupet försvinner och
  det står "Hördes senast 21:14". När föraren stoppar står "Passet är slut",
  efter en kvarts minut (ett byte av uppdrag tar också bort läget, i några
  sekunder). Åldern räknas mot databasens klocka.
- Snödjupet hämtas en gång när vyn öppnas (cirka 0,7 MB). Sedan hämtas bara
  nya rutor, en gång i minuten medan maskinen hörs. Räknat, inte mätt: högst
  runt 1 MB i timmen, utöver kartbilderna.
- Namnet på den som kör finns inte i datan och visas inte.

**Fronten skickas med läget.** Med ett läge var femte sekund gick det inte att
räkna ut åt vilket håll maskinen är vänd. Uppspelat mot fem riktiga pass pekade
följarens karta åt fel håll 4–18 % av tiden, som längst i tolv minuter
(9 december), och då visar profilen snön bakom maskinen. Därför skickar
förarens enhet nu `kurs` (reglerna tillät fältet sedan tidigare). Omräknat blev
det 0–4 %, och resten är vid garaget utan RTK-fix eller när maskinen står på
tvären.

Provat med prov, baklänges, i emulatorn, i `?demo` och i telefonbredderna
(320–412, liggande, 960 × 1440 och 1440 × 960). **Inte provat: en riktig notis,
en riktig telefon som följer en riktig maskin, och pucken.**

Utlagt 26 december 14:56–14:59 (Kristians ja): reglerna, funktionerna och sist
appen. Kontrollerat utifrån: samma filer som i repot på alla tre adresserna,
de utlagda reglerna är samma som filen, bara `/publikt` går att läsa utan
inloggning, bryggan skrev vidare och larmvakten gick varje minut. Den första
körningen av `pistvakt` (14:59) nekades eftersom behörigheten på en ny
funktion inte hunnit slå igenom; från 15:00 går den utan fel. Inte sett
inloggad.

I `?demo`: `https://snow.pettersson.app/?demo#folj`.

### Tydligare vägar till följ-vyn (byggt och utlagt 26 december)

Den som klickat bort notisen hittade bara till följ-vyn genom att trycka på
maskinen på kartan, och volontärerna såg inte avdelningen Pistmaskin alls
(Kristian, 26 december). Nu finns två vägar till:

- **Raden på startsidan** medan maskinen kör: "Pistmaskinen spårar nu",
  efter uppdraget (`startMaskinHTML`, `maskinGar`). Ett tryck öppnar
  följ-vyn. Den står sist, under larmen, så att raderna ovanför ligger still
  när den kommer och går. Den försvinner när passet är slut och efter tjugo
  sekunder utan nytt läge, mätt mot databasens klocka. Vid ett byte av uppdrag
  kan den vara borta i några sekunder. Den säger aldrig vem som kör.
- **Rutan Pistmaskin** finns för alla. Medlemmar och administratörer kommer
  till förarpanelen som förut, och Följ ligger bredvid Panel i raden längst
  ner. Volontärer kommer till följ-vyn, och den är det enda i avdelningen de
  når. Det avgörs i `farSe`.
- **Förarpanelen** täcker skärmen, så raden längst ner syns inte där. Den som
  inte får mäta har därför knappen "Följ maskinen" direkt i rutan, och för
  andra ligger den i menyn (inte under ett eget pass).
- **På bred skärm** finns ingen startsida. Där byter raden i sidomenyn namn
  från "Följ pistmaskinen" till "Maskinen spårar", i grönt. Ett märke bredvid
  namnet rymdes inte på en rad.

Läget (`pist/nu`) lyssnade appen redan på, och reglerna släppte redan igenom
volontärerna. Därför blir det ingen ny datatrafik och ingen ändrad regel.
Provat med prov för de tre rollerna, baklänges och i telefonbredderna
(320 × 568 och uppåt, också liggande) med larmraden och den nya raden
samtidigt. Inte provat med en riktig maskin som kör.

Utlagt 26 december 19:29 (Kristians ja; bara appen), kontrollerat utifrån:
samma fil som i repot på alla tre adresserna. Inte sett inloggad. Då låg ett
läge från natten till 23 december kvar i `pist/nu`, från ett pass som inte
avslutats rent. Det är därför raden frågar efter lägets ålder.

## Premiären 2 december, och det som ändrades efter den

Pucken loggade hela kvällen (`SFE_Facet_261202_192158.ubx` i Snöprognos
matdata): marken och taket bredvid spåret mellan garaget och brunn 7,
schaktning 20:28–21:57, stopp vid garaget, och spårning av ett varv
22:04–22:14. Läget utan korrektioner (SBAS, kvalitet 2) var bra under hela
passet: 12 satelliter, ±0,2 m i sidled, 0–3 m från spårlinjen. Ingen
position tappades. Först vid garaget efteråt (22:18–22:24) blev det dåligt:
±8–36 m och upp till 108 m fel.

**"2,1 km från spåret"** som en kollega såg var den publika sidans "Den är
X km från starten". Start och mål ligger i gatan, där spåret går åt båda
hållen med benen 5–8 m isär. Läget hamnade växelvis närmast det ena och
det andra benet: 82 byten, fast maskinen flyttade sig under en meter, och
för gästerna hoppade den upp till 1,4 km längs varvet. Spårningspasset
markerade ändå rätt sträckor, eftersom båda benen kördes.

Ändrat 3 december (Kristian: "Alla fyra"):

- **Den publika sidan säger inget avstånd.** "Den syns på kartan och i
  höjdprofilen. Ge den plats när den kommer." (`publik/rakna.js`)
- **Läget håller sig till sitt ben** (`sparNarmast` med förra stället,
  `pist.ben`): det byter ben först när det andra benet är mer än 4 m
  närmare (`BEN_MARGINAL`), och följer bara ett ställe som är högst 30 s
  gammalt och inom 60 m längs varvet. Ett nytt pass börjar utan ben. Gäller
  remsan, gästernas sträcka och markeringen av spårat. Den efterberäknade
  filen och djupet per sträcka räknas som förut, ruta för ruta.
- **Ett osäkert läge räknas inte**: över ±5 m i sidled (`PIST_OSAKER_M`, ur
  GST-raden) säger lampan "Osäkert läge" i rött, kartan ritar pricken grå
  utan pil, och inget skickas till gästerna eller markeras som spårat. Det
  som sparas för medlemmarna är som utan position. Ingen dödräkning: ett
  gissat läge som ser färskt ut är värre än inget.
- **Snödjupet i 3D**, en ny vy (`sno3d`), nådd från Kartan och Pist: varje
  mätt kvadratmeter som en stapel på flygbilden, höjden överdriven (×1, ×5,
  ×10, ×20), färgerna som på kartan. "Åk längs spåret" flyger kameran ett
  varv lågt över spåret, "Snurra" vrider runt, och "Spara bild" ger en
  bild att visa. Snöytan (`pist/yta`) hämtas en gång när vyn öppnas och
  med "Hämta igen", aldrig med en lyssnare. Djupet är snöytan minus
  barmarken (mätt eller framräknad); utan känd barmark ritas ingen stapel.
  Kartbiblioteket MapLibre 4.7.1 hämtas från cdnjs först när vyn öppnas,
  med samma kontrollsummor som filerna den publika sidan har hos sig.
  Provat med `?demo` och mätt i telefonbredd (320–412), inte med riktiga
  mätningar. Sedan 7 december tonas rutor mätta för mer än ett dygn sedan
  ner mot grått (`djupTona`), med en rad i förklaringen och antalet i
  texten: 3D-vyn visar den senaste ytan per ruta från alla pass, och efter
  kvällspasset 6 december låg 2 decembers rutor kvar där maskinen inte
  körde och såg lika färska ut.

Appen och den publika sidan lades ut 3 december 06:10 och är kontrollerade
utifrån: samma filer som i repot, databasen stängd för oinloggade.

**Efterberäknat mot Swepos** (dygn 336, 3 december): 88,5 % fix i passet
(forward/backward), 94 % framåt och 92 % bakåt var för sig. Taket hade fix
(128,258 m, ±1,5 cm), men pucken på snön intill bandet fick bara float,
med höjder som vandrade över en meter: maskinen skymde halva himlen.
Antennhöjden gick därför inte att mäta ur stoppen. Måttbandets 2,59 m
stämmer med passet: strax efter start var antenn plus snö 2,88 m över
barmarken, alltså 29 cm snö. Räknat med 2,59 m (bara fix, senaste besöket
per ruta) blev det 2 704 kvadratmeter med median 34 cm, 10 % under 10 cm
och 10 % över 60 cm, 0 cm vid garaget. Det är en förhandsräkning; det som
gäller är inläsningen i appen. **Nästa gång: ställ pucken på marken en bit
från maskinen**, inte intill bandet.

Kristian läste in passet 3 december på morgonen (antenn 2,59 m, 20:28–22:15,
uppdraget Schakta). 3D-vyn visade 2 802 kvadratmeter, median 33 cm: samma
som förhandsräkningen. Den publika delen var orörd efteråt. Första riktiga
mätningen av snödjupet med appen, och första gången 3D-vyn visade riktig data.

**Kvällspasset 6 december** (efterberäknat 7 december mot dygn 340): pucken
på taket loggade, telefonen gick på förarens delade nät, utan korrektioner.
Föraren hade uppdraget Spåra på hela tiden, men schaktade och pistade först
och spårade från ungefär 22:12. Maskinen stod inne till 21:04, arbetade
21:31–22:20 och stod sedan vid garaget. Antennen satt som 2 december
(2,59 m, Kristian). 78 % fix i hela filen, 97 % med fix och säker höjd
21:31–22:21. Appens egen inläsning (antenn 2,59, 21:31–22:21) ger 1 866
rutor på 83 sträckor, median 35 cm, 10 % under 19 cm och 10 % över 52 cm,
55 sträckor under 40 cm. Mot 2 december (median 34 cm, 10–90 % 10–60 cm)
är medianen densamma men topparna och svackorna mindre: snön har flyttats,
inte blivit mer. Kristians borrprov samma kväll mot passet, inom 10 m från
brunnen: brunn 7 borrat 26 cm, passet 29 cm; brunn 6 borrat 46 cm, passet
40 cm (spridningen inom 30 m 26–50 cm). Borret träffar en punkt och passet
en ruta på en meter, så skillnader på några cm är väntade. Filen ligger i
Snöprognos `matdata/pos-2026-12-06/pass.pos`. Med ytan framräknad mellan
dragen (nedan) blir det 30 cm vid brunn 7 och 39 cm vid brunn 6, alltså
högst 1 cm annorlunda. Vid brunn 7 körde maskinen intill brunnen (rutor
på 1–3 m håll, 16–35 cm); vid brunn 6 ligger närmaste ruta från passet
4,9 m bort (36 cm), så de 46 cm kan vara borrade där maskinen inte gick.
Kristian 7 december: borrhålen stämmer tillräckligt bra.

**Kvällspasset 9 december** (efterberäknat 10 december mot LIDK dygn 343,
i Snöprognos `matdata/ppk-2026-12-09-spar/pass.pos`): schaktning,
pistning och spårning enligt Kristian. Maskinen stod i garaget till
22:24 svensk tid. GLONASS R24 är utesluten, eftersom puckens bana för den
var trasig efter cirka 23:30; 92,5 % fix. Appens egen inläsning (antenn
2,59 m som 6 december, 22:24–23:37) ger 92 % fix med säker höjd, 2 632
rutor på 91 sträckor, median 34 cm, 10 % under 14 cm och 10 % över 57 cm.
78 rutor saknar barmark, 65 av dem närmast brunn 7. Mot 6 december i
1 446 gemensamma rutor ligger ytan 2 cm lägre i median (10–90 %: −8 till
+10 cm), alltså samma snö, något packad eller flyttad. Det stämmer med
antennens höjd över barmarken, som är densamma båda kvällarna (2,93 mot
2,95 m), så pucken satt troligen på samma ställe; måttet är inte gjort.
Per brunn inom 10 m: 5 32 cm, 6 36, 7 28, 8 20, 9 26, 10 37 och 11 13 cm.
Brunn 12 är ny (74 rutor inom 20 m, 13 cm). Med ytan framräknad mellan
dragen tillkommer 841 rutor, och 733 äldre ersätts; vid brunn 7 ligger
rutorna 1–2 m från brunnen på 27–31 cm (borrat 26 cm 6 december).
Inte jämfört med det som skickades live samma kväll (det kräver
inloggning), och passet är inte inläst i appen.

**Kvällspasset 15 december** (efterberäknat 16 december mot LIDK dygn
349, i Snöprognos `matdata/ppk-2026-12-15-spar/pass.pos`): fri himmel
bara 21:15–21:35 svensk tid, brunn 4–7, 97 % fix. Framåt- och
bakåtberäkningen har fix på var sin sida om 21:21:30 och skiljer 3 cm i
median där båda finns. Appens egen inläsning med antennen 2,59 m (som
6 och 9 december) ger 819 rutor, varav 135 utan barmark, och median
77 cm. Per brunn inom 10 m: 4 27 cm (34 rutor), 5 81 (31), 6 79 (38) och
7 41 cm (bara 5 rutor; 43 cm inom 20 m). Mot 9 december i 407 gemensamma
rutor ligger ytan 27 cm högre i median: närmast brunn 4 +19, 5 +31,
6 +55 och 7 +22 cm. Snö har alltså tillverkats sedan dess, mest vid
brunn 6.

**Pucken har troligen inte flyttats i höjd.** Flyttas den upp eller ner
flyttas alla rutor lika mycket åt andra hållet, och där ingen snö kommit
till ska ytan stå still. Norr om brunn 7 ligger ytan +2 cm mot
9 december (20 rutor, hälften mellan −1 och +4 cm), och de 108 rutor som
ändrats mindre än 15 cm har median +4 cm. Ett flyttat fäste i sidled syns
inte i höjderna och är inte prövat.

**Det som markerades live ligger 8½ minut för sent.** Den publika
delen har 45 sträckor spårade 21:36:31–21:41:27 (sträcka 41–63 och
114–135), en tid per sträcka, alltså live. Puckens logg slutar 21:35:08
med 41 satelliter (loggen stängdes, himlen var fri). Ordningen är samma
varv som efterberäkningen har 21:28–21:34, och där maskinen kör sträckan
en gång (115–133) ligger live 502–507 sekunder efter. Ett andra varv
hade inte hållit samma fart på sekunden. Antingen går maskintelefonens
klocka 8½ minut före, eller så läste appen puckens ström 8½ minut efter.
Det andra vore allvarligt: förarpanelen hade då visat ett gammalt läge
som nytt. Mätningarna live (`pist/yta`) är inte lästa (kräver
inloggning). Kristian läste in .pos-filen 16 december: efter det har
den publika delen spårat 15 december på 52 sträckor (38–140), också
38–39 och 136–140 som bara efterberäkningen har. Meddelandet "Passet
ligger i kön" stod kvar fast allt kommit fram; det följer nu kön
(`efterKoText`) och säger "Passet är skickat och sparat".

Plattan i maskinen (Zebra ET40, nyinstallerad) hade troligen inte fått
rätt tid (Kristian, 16 december). **Skyddet mot fel klocka** (byggt
16 december, `klockLage`): databasen säger hur enhetens klocka skiljer
sig från serverns (`.info/serverTimeOffset`), och varje GGA-rad har
GPS:ens klockslag. Går klockan mer än en minut fel (reglernas marginal)
mäts, markeras och startas inget, snötemperaturen sparas inte, och
panelen säger "Klockan går 8 min 25 s före" med vad man gör (ställ in
tiden automatiskt och öppna appen igen). Stämmer klockan men pucken
ligger mer än tio sekunder efter, är läget gammalt (`puckLage` blir
`tyst`), "Pucken ligger efter". Ställs klockan rätt medan appen är
öppen gäller puckens tid. Utan svar från databasen (offline) avgörs
inget. Provat med prov (också baklänges) och i telefonbredderna; inte
med plattan eller pucken. Utlagt 16 december runt 07:55 (Kristians ja),
kontrollerat utifrån: samma fil som i repot på alla tre adresserna.

**Ytan mellan dragen räknas fram** (byggt 7 december, `snoFyll`).
Kristian: pucken sitter ungefär rakt över maskinens högra band, men två
drag fräser och slätar ut hela bredden till en plan yta. De omätta rutorna
mitt emellan är alltså inte okända, och en gammal mätning där visar fel.
Pista och spåra görs båda med den breda fräsen och följer samma princip.
3D-vyn räknar därför ytan rakt fram mellan två mätta linjer, med samma
räkning som barmarken (`barFyll`), under tre villkor:

- linjerna är mätta i samma pass. Snöytan sparar ingen passnyckel per
  ruta, så ett pass är mätningar med högst tre timmar emellan
  (`SNO_PASS_MS`);
- de ligger högst 8 m isär (`SNO_SPANN`). Längre än så har ingen fräst
  däremellan, och då räknas inget fram. Fler drag ger fler linjer och
  kortare mellanrum, så bredare gator behöver inget eget;
- en ruta mätt i samma pass eller senare behåller sin mätning. Bara
  omätta rutor och äldre mätningar ersätts.

Det räknas när vyn ritas och **sparas aldrig**: `pist/yta` innehåller bara
det pucken mätt, så gränserna går att ändra utan att något behöver mätas
om, och inga regler ändrades. Tiden på en framräknad ruta är passets
början, aldrig senare än mätningarna den bygger på, och den tonas ner
efter ett dygn som allt annat. Texten säger hur många rutor som är mätta
och hur många som är framräknade, och valet "Bara mätt" visar bara det
pucken mätt. Utanför det yttersta draget räknas inget fram. Kartan och
förarvyn är oförändrade: de visar medianen per tio meter av det mätta.

Provat mot kvällspasset 6 december innan det byggdes:

- under spårningen (22:10–22:21) låg de två mätta linjerna 4–6 m isär,
  oftast 5 m, och 1 % av mellanrummen var över 7 m;
- ytan framräknad mellan spårningens linjer, mot rutor som mättes under
  pistningen strax innan (265 rutor): hälften inom 3 cm, nio av tio inom
  7 cm. Samma ruta mätt två gånger (604 rutor) skiljer själv 2–4 cm;
- av de 1 270 rutor från 2 december som låg kvar låg 777 mellan
  gårdagens drag. Där skilde den gamla mätningen upp till 17 cm från den
  nya ytan (median −3,5 cm, 10–90 % −17 till +7 cm);
- med appens egen räkning på de två passen tillsammans: 3 063 mätta rutor
  blir 3 312, varav 1 026 framräknade och 777 äldre mätningar ersatta.
  Medianen går från 34 till 33 cm.

Det som inte är gjort eller provat:

- **Schaktning.** Senaste mätningen vinner också där, och eftersom
  pistningen och spårningen kommer sist blir det deras yta som visas där
  ni gjort färdigt. Men där det bara är schaktat är ytan mellan linjerna
  inte plan (vallar, högar, och maskinen lutar: 10 grader flyttar pucken
  0,45 m i sidled), så det framräknade är en grövre uppskattning där. Det
  är inte provat mot något facit. En hög mäts bäst med ett par linjer
  över den. Uppdraget sparas inte per ruta, och föraren hade Spåra på
  hela kvällen 6 december, så räkningen kan inte skilja på dem.
- **Ett ensamt drag, och ytan utanför det yttersta.** Inte byggt. Måtten
  finns nu (se "Pistmaskinens mått" nedan): ett drag fräser från 2,49 m
  till vänster om pucken till 0,64 m till höger, räknat åt det håll
  maskinen står. Det kräver att varje mätt ruta vet åt vilket håll
  maskinen stod och om den backade (då fräser den inte). Det sparas inte
  i `pist/yta` i dag, så det är en ändring av datamodellen och väntar på
  Kristian.

### Pistmaskinens mått (Kristian mätte 12 december)

**Pucken flyttades 23 december** och sitter nu 0,76 m till vänster om mitten,
se "Nytt flöde, omgång 1" ovan. Det här avsnittet gäller den gamla platsen,
över höger band, och passen till och med 22 december.

Fabrikens uppgifter för en PistenBully 100 (fräs 3,31–3,93 m) stämmer inte
med maskinen vid spåret:

- fräsen är 3,13 m bred;
- banden är 0,95 m breda var, 2,80 m från ytterkant till ytterkant, så
  bandens mitt ligger 0,925 m från maskinens mitt;
- pucken sitter ungefär mitt över **höger** band, alltså cirka 0,92 m till
  höger om maskinens mitt.

Om fräsen sitter mitt på maskinen fräser ett drag från 2,49 m till vänster
om pucken till 0,64 m till höger, räknat åt det håll fronten pekar. Två
drag fräser då ihop om linjerna (pucken) ligger högst:

| Två drag | Fräser ihop upp till |
|---|---|
| åt samma håll | 3,13 m isär |
| åt var sitt håll, pucken på gatans utsida | 4,98 m isär |
| åt var sitt håll, pucken på gatans insida | 1,28 m isär |

Ur de efterberäknade passen, räknat med förarpanelens front (nedan): när
maskinen kör framåt på gatan sitter pucken på gatans **utsida** 94 % av
tiden under spårningen 6 december (22:10–22:21), 95 % hela kvällen
6 december och 83 % 9 december. Gatans två ben ligger 6,3 m isär
(median). De 4–6 m mellan spårningens linjer 6 december fräste alltså ihop
upp till 5 m, och vid 5–6 m blev en remsa på högst en meter i mitten
ofräst.

**`SNO_SPANN` står kvar på 8 m.** Den valdes ur fabrikens fräs (två drag
utan överlapp), och med de riktiga måtten fräser inga två drag ihop över
5 m. Men räkningen mellan linjerna stämde mot pistningens mätningar
6 december (hälften inom 3 cm, nio av tio inom 7 cm), och en ofräst remsa
på en meter mitt emellan två plana ytor ligger nära deras höjd. Att sänka
gränsen till 5 m skulle ta bort det framräknade mellan de flesta av
spårningens linjer för att vinna någon centimeter. Prövas den igen bör det
vara mot ett pass där linjerna ligger 5–8 m isär och mellanrummet mätts
för sig.

**Lådan med pucken och maskinens mått i appen (14 december).** Pucken ska
sitta i en låda vid hyttens bakre högra hörn. Kristian återkommer med
lådans läge som X, Y, Z mot origo i maskinens centrumlinje, i höjd med
betongplattan, vid hyttens bakkant (referenslinjen i Kässbohrers ritning):
X åt höger, Y framåt, Z uppåt. Förslaget är X +0,80–0,85 m, Y −0,05 till
−0,15 m och Z 2,60–2,70 m. Pucken hamnar då fortfarande över höger band
(0,45–1,40 m från mitten), och fräsen räcker cirka 2,4 m till vänster och
0,75 m till höger om pucken. När lådan sitter: mät in antennhöjden i
Admin → Pistmaskinen och pröva `FP_VAND_SIDLED_M` mot de första passen.

Ur Kässbohrers ritning av PB100 (sidovyn, 11,3 mm per bildpunkt, räknat
från hyttens bakkant): bladets spets 3,2 m framför, bandets ände 2,6 m
bakom, fräsens hus 2,9–4,0 m bakom (valsen runt 3,3 m; måttet 7 700 mm
slutar vid rillmattans bakkant), spårslädarna 4,8–5,7 m bakom (måttet
8 930 mm). Måttet 5 750 mm börjar inte vid bladets spets, och 2 300 mm i
frontvyn är inte ritat skalenligt; Kristians uppmätta band går före.
Ritningen ligger i `PB100/` och är inte incheckad (den är tillverkarens).

**Byggt 26 december, utom bladet och fräsen i profilen.** Så stod det
14 december: förarpanelens maskin är en symbol
med fast storlek, centrerad på pucken, och inte skalenlig (banden för
smala, fräsen smalare än banden, för kort). Tanken är att rita den i
rätt storlek med pucken där lådan sitter, med en minsta storlek när
kartan visar tre brunnar eller hela spåret, och att visa bladet och
fräsen som en rad i profilen. Måtten ska stå på ett ställe i koden. Att
färga hela fräsens bredd bakom maskinen är det ensamma draget ovan och
väntar på Kristians beslut.
- Inte provat med riktiga mätningar i appen (ingen kan logga in åt
  Kristian), bara med appens räkning på passens filer och med `?demo`,
  där exemplet nu är två drag med omätt yta emellan. Mätt i telefonbredd
  (320–412).

Utlagt 7 december 12:09 (efter Kristians ja) och kontrollerat utifrån på
`snoprognos.firebaseapp.com`: samma fil som i repot, förslagssidorna svarar
404, `/pist` och `/live` stängda för oinloggade. **`snow.pettersson.app`
gick inte att kontrollera** från nätet datorn satt på: ett webbfilter
(FortiGuard, kategorin "Unrated") spärrade adressen. Kristian såg samma
dag på telefonen att `snow.pettersson.app` öppnas och att 3D-vyn har
valet "Med framräknat", med de riktiga mätningarna.

## Kartans håll i förarpanelen (12 december)

Förarna klagade på att kartan i förarpanelen snurrar. Den följde rörelsen
längs varvet och vände efter 25 m åt andra hållet (60 m med Schakta). Med
schaktningens omtag, 30–75 m fram och tillbaka, vände den 9 december
33 gånger, fast maskinen vände 8–9 gånger. Läget bytte också ben i gatan
(21 gånger 9 december), och då vrids kartan ett halvt varv om hållet
räknas längs varvet. Snöprognos-sessionen gick igenom passen
(`snowgun-forecast/matdata/vandningar-2026-12-12/`, `LASMIG.md`) och
föreslog att kartan följer maskinens front. Det är byggt i `fpHall`:

- **Fronten** (`fpFront`): läget läggs ut var meter längs den körda vägen
  (medel per sekund), och rörelsens riktning tas över de fyra senaste
  metrarna (`FP_FRONT_M`). Där maskinen inte kommit minst 80 % av vägen
  rakt fram (`FP_FRONT_RAK`) vänder den eller står nästan still, och
  riktningen räknas inte.
- **En spets** är ett växelbyte: har riktningen slagit om mer än 90° sedan
  den senast gick att räkna (`FP_SPETS_GRAD`), står fronten kvar och
  maskinen backar. Maskinen står nästan aldrig still vid ett byte (0,2–0,8 s
  i passen), så att den stannar säger inget.
- **En vridning** vrider fronten.
- **En vändning på stället** ser ut som en spets. Men pucken sitter över
  höger band: vänder maskinen åt vänster svänger pucken ut 3–4 m åt
  vänster, medan den vid en backning kommer tillbaka i sina egna spår
  (högst 2,4 m åt sidan i passen; den längsta backningen, 75 m vid brunn
  10 → 9 den 9 december). Slår rörelsen om från framåt till bakåt med
  pucken minst 2,5 m åt vänster (`FP_VAND_SIDLED_M`) är det en vändning.
  **Flyttas pucken till vänster band gäller det åt andra hållet.**
- **"Backar" maskinen längre än 100 m** (`FP_BACK_MAX_M`) var det en
  vändning ändå, åt höger runt bandet pucken sitter över (då står pucken
  nästan still). Kartan rättar sig då efter 100 m.
- **Kartan byter håll** först när fronten står mer än 125° från kartans
  riktning (`FP_HALL_GRAD`), och bara inom 15 m från spåret. Den svänger
  inte när maskinen svänger av mot garaget.
- **Ett byte av ben vrider inte kartan**: ett hopp längre än 40 m längs
  varvet på under fem sekunder är inte körning, och kartan står kvar åt
  samma väderstreck (`FP_BEN_HOPP_M`).
- **Utan korrektioner** (pucken utan bas, "grov") bär bruset inte fronten,
  och ett läge sämre än ±0,4 m inte heller (`FP_HALL_SD_M`). Då vänder
  kartan först efter 120 m åt andra hållet (`FP_VAND_GROV_M`).
  Kompassknappen vänder kartan direkt, och fronten med den (annars vände
  fronten tillbaka kartan nästa sekund). Telefonens GPS och ett osäkert
  läge vänder aldrig kartan.

Provat med appens egen kod på de efterberäknade passen (fix och float,
samma lägen som pucken skickar):

| Pass | Maskinen vände (ungefär) | Kartan vände förut (25 m) | Kartan vänder nu |
|---|---|---|---|
| 9 december | 7–9 (brunn 4, 11–12, garaget) | 33 | 7: brunn 7, 4, 12, 4, 12, 4, 11, alla där den vände |
| 6 december | ~10 | 28 | 9, varav 2 rättade först efter 100 m |
| 2 december | ~15 | 59 | 13 |

Med Snöprognos-sessionens första förslag (spetsen ur riktningen meter för
meter, utan vändningen på stället) blev det 9, 14 och 25 i deras skript.
I appen gav samma räkning 10–20 vändningar 9 december, beroende på vilka
float-lägen som togs med. Att jämföra riktningen meter för meter visade
sig skört: var punkterna råkade hamna i en backning
avgjorde om spetsen syntes, och en missad spets vänder fronten fel till
nästa. Vid garaget 6 december, där float-läget hade flera meters fel och
ibland låg över 60 m från spåret, vrids kartan ändå några gånger när
läget kommer tillbaka. Utan korrektioner (`single.pos` 9 december) vände
den 5 gånger, en till två minuter efter vändningarna.

Proven står i `test/app.test.mjs` ("panel: kartan följer fronten" och
de sex efter). Varje regel ovan är provad baklänges: tas den bort fälls
ett prov. Utlagt 12 december runt 15:50 (bara appen; efter Kristians ja)
och kontrollerat utifrån: samma fil som i repot på båda adresserna. Inte
provat med den riktiga pucken i maskinen.

## Efterberäknat pass (byggt 30 november, utlagt 1 december)

Reglerna och appen lades ut 1 december 05:37 (reglerna först) och är
kontrollerade utifrån: samma fil som i repot, `/pist` stängt för
oinloggade, och bryggan skrev vidare efter att reglerna bytts. Kristian
provade samma morgon: inloggningen fungerar och appen visar "Live". Ingen
har läst in en fil inloggad mot den riktiga databasen än.

Kristian, 30 november: spåret schaktas och dras torsdag 3 december, och
basstationen hinner inte komma upp. Passet mäts därför som barmarken
mättes: pucken sparar rådata på minneskortet, och läget räknas fram dagen
efter mot Swepos dygnsfil för Lidköping (`0LKO`, RTKLIB). Det har en
fördel framför direktmätningen: resultatet ligger i samma höjdsystem som
barmarken, så skillnaden mellan referensramarna finns inte.

**På maskinen, i den här ordningen** (samma som barmarkspasset med
fyrhjulingen, `docs/barmarksmatning.md` i Snöprognos):

1. Före: RXM-RAWX och RXM-SFRBX på 1 och loggning till kortet på, i
   `SFE_Facet_Settings_0.txt`. Fulladdad puck, helst med ström från hytten.
2. Maskinen på en plan, öppen yta. Pucken på snön intill bandet i
   4 minuter, sedan på taket i 2 minuter. Skillnaden blir antennhöjden.
3. Kör. Pucken sitter på samma ställe hela passet, fritt mot himlen.
4. Efteråt: 1 minut stilla med pucken på taket, sedan 5 minuter på snön
   intill bandet. Stäng av pucken innan kortet tas ut.
5. Skriv upp klockslagen: när schaktningen började och slutade, när spåret
   drogs.

**Förarvyn kan gå samtidigt, och bör göra det** (Kristian frågade
1 december om läget utan korrektioner går att använda tills dygnsfilen är
räknad). Det går:

- Pucken ansluts med knappen "Anslut pucken" i förarvyn (eller med Starta,
  som ansluter också). Lamporna visar puckens läge redan före start.
  Utlagt 1 december 22:37, kontrollerat utifrån. Knappen är inte provad
  med den riktiga pucken.
- Utan korrektioner ger pucken ett läge på någon meter när. Det räcker för
  att säga vilken sträcka om tio meter maskinen är på. **Snödjupet mäts
  inte**: det kräver fix, och kommer ur dygnsfilen efteråt.
- Kortet "Var du är" i förarvyn visar läget på en skiss av spåret, också
  utan korrektioner: det är kvittot på att pucken vet var maskinen är.
- **Wifi behövs inte utan korrektioner.** Pucken pratar med telefonen över
  Bluetooth (BLE) och loggar rådata på sitt minneskort. Wifi behöver den
  först när den ska hämta korrektioner själv (NTRIP-klienten), och då från
  telefonens internetdelning eller en router i maskinen. Telefonen behöver
  nät för att skicka till Snökoll, men mätningen köas om nätet faller bort.
- Medlemmarna ser maskinen på kartan i Snökoll. Gästerna ser vilken sträcka
  den är på, och med uppdraget **Spåra** märks sträckorna som spårade medan
  maskinen kör. Förarvyn säger hur långt som står som spårat för gästerna.
- När dygnsfilen lästs in kommer snödjupet, med mätningens tid. Sträckornas
  tider för gästerna ändras bara där filens tid är nyare.
- **Med Spåra säger den publika sidan "Öppettid nu" så snart något är
  spårat.** Spåras det dagen före premiären ska passet köras med ett annat
  uppdrag (Pista eller Schakta), och spårningen skrivas in för hand när
  spåret öppnar. Sidan har inget eget "öppnar torsdag", annat än ett
  meddelande på anslagstavlan.
- Mitt i gatan kan ett läge utan korrektioner hamna på fel håll av de två,
  eftersom hållen ligger 5–8 meter isär. Körs båda hållen spelar det ingen
  roll.

**Dagen efter:** efterberäkna som barmarken (verktygen och inställningarna
ligger kvar i Snöprognos mapp `verktyg/rtklib/` och `docs/ppk-lidk.conf`
tills de flyttats hit), räkna antennhöjden ur stoppen i loggen, och läs in
.pos-filen i Snökoll: **Pist → Läs in ett efterberäknat pass**. Kortet syns
för den som får mäta åt maskinen.

Så räknar inläsningen (`efterRakna`, `efterBuntar` i `app/index.html`):

- Bara lägen med fix (Q=1) och höjdosäkerhet högst 5 cm, högst 60 m från
  spårlinjen, inom de klockslag som står i fälten. Samma gränser som
  direktmätningen.
- Antennhöjden skrivs i kortet. **Maskinens rättning (`dh`, `dn`, `de`)
  läggs inte på**: den är till för direktmätningens referensram.
- Tiden på rutor och sträckor är mätningens. Ett pass som läses in dagen
  efter ser inte nymätt ut, och kartan streckar det när det är över ett
  dygn gammalt.
- En sträcka som redan har en nyare mätning sparad skrivs inte över. Läs
  därför in passen i den ordning de kördes, eller i vilken ordning som
  helst: det äldre passet hoppar över det som det nyare redan mätt.
- Sammanfattningen visas innan något sparas, med den lägsta och den högsta
  rutan. Varningar finns för det som lättast går fel: någon ruta mer än
  30 cm under marken (stunden med pucken på marken är med i tiden),
  medianen under marken (för hög antennhöjd), medianen över en och en halv
  meter (för låg antennhöjd, som 0,3 i stället för 3,0) och någon ruta mer
  än tre meter över marken (en falsk fix eller en lyft puck; på en snöhög
  kan det stämma). De hindrar inte att passet sparas.
- Varje inläsning blir ett eget pass med `-e` och en tidsstämpel i id:t.
  Läses filen in igen med rättad antennhöjd byts rutorna och sträckorna,
  och båda passen står kvar i loggen.

Provat 30 november mot barmarkspasset från 16 november (11 760 lägen): med
fyrhjulingens antennhöjd blev djupet 0 cm i median över 1 872 rutor och 181
sträckor, 90 % av rutorna inom −3 till +3 cm. Passet ingår självt i
barmarken, så det visar att rutorna och höjderna hamnar rätt, inte hur
noggrann en ny mätning blir. **Inte provat:** ett pass från pistmaskinen.

**Provat 1 december mot passet 27 november** (snöhögen vid brunn 5,
`matdata/ppk-2026-11-27-hog5` i Snöprognos), på Kristians förslag: rådatan
och Swepos-filen finns redan där, så kedjan går att prova utan en ny logg.

- *Efterberäkningen* kördes om ur `pucken.obs`, `lidk331.obs` och
  `pucken.nav` med `ppk-lidk.conf` (`rnx2rtkp.exe` i `verktyg/rtklib`,
  utdata utanför repona). Den tog 25 sekunder och gav samma 4 674 lägen som
  den sparade filen, rad för rad. RTKLIB vill ha sökvägar med omvänt
  snedstreck: med vanliga snedstreck svarar den "no obs data".
- *Inläsningen* med Snökolls egen kod, utan att spara: med hela filen blev
  djupet 85 cm i median, vilket är fel. Pucken bars för hand till och från
  högen, 1,0–1,3 m över marken, och de minuterna räknades som snöyta. Med
  tiderna 13:14–13:21, då pucken låg på snön, och antennhöjden 0,02 m blev
  det 206 rutor på 11 sträckor, median 26 cm och som mest 137 cm. Snöprognos
  egen uträkning av högen gav 32,5 cm i median och 126,5 cm som mest, räknat
  över hela högens yta och inte bara där pucken gick.
- *Lärdomen:* tiderna i kortet måste klippas så att bara mätningen är med.
  Inläsningen varnade när snöytan hamnade under marken, men inte när djupet
  blev orimligt stort. Den varningen lades till samma kväll (över en och en
  halv meter i median, eller en ruta över tre meter), och den högsta rutan
  står nu i sammanfattningen. Utlagt 1 december 20:10 (bara appen; reglerna
  är oförändrade), kontrollerat utifrån. **En puck som bärs för hand en meter över
  marken fångas inte av varningen**: 85 cm i median och 170 cm som mest går
  inte att skilja från en snöhög. Det syns bara i siffrorna, och gäller den
  som mäter till fots, inte maskinen.
- *Inloggad mot den riktiga databasen:* Kristian läste in samma fil samma
  kväll, med tiderna ovan och uppdraget Transport. Det kom fram: 206 rutor,
  11 sträckor och ett pass (`20261127T121400-e…`), med mätningens tid, och
  ingenting i den publika delen. Kartan ritade sträckorna streckade, som
  den ska med en mätning äldre än ett dygn. **Antennhöjden blev 0,2 i
  stället för 0,02**, så alla djup ligger 18 cm för lågt och flera sträckor
  hamnade under marken (−14 till +45 cm). Ingen varning slog till: felet är
  för litet för dem. Kristian läste in filen igen med 0,02: rutorna och
  sträckorna byttes (nu 4 till 63 cm, ingen under marken, samma tal som
  provet utan att spara gav), och båda passen står kvar i loggen.

## Ordningen framåt

1. **Basen till onocoy** (Kristian). Skapa NTRIP-uppgifterna, se att
   stationen syns i konsolen.
2. **Pucken får RTK-fix via Loop Back.** NTRIP-klienten ställs in på
   puckens inställningssida. Kontrollera att fältet för användarnamn finns
   (står inte i SparkFuns manual).
3. **Kontrollpunkter med Mätprov:** minst tre, helst fem, av varje sort.
   För höjden på mätt mark, flackt och med fri himmel. För sidled i hörnet
   mot spåret vid brunn 1, 2, 4, 9 och 13–19, som är bra inmätta.
4. **Datamodell, regler och maskinkonto**, provat med en låtsasmaskin i
   emulatorn, och vad en säsong kostar. *Gjort 28 november, se
   `docs/rtk-datamodell.md`. Utlagt 28 november 23:45 tillsammans med
   förarvyn.*
5. **Minsta riktiga förarvy.** *Byggd 28 november som vyn `pist`, se
   "Förarvyn" nedan. Utseendet från förslag 2 (kartan, bandet, markeringarna)
   återstår. Förslag 6, förarpanelen, är byggd som provvy bredvid Pist
   (9 december, inte utlagd), se "Förarpanelen (prov)" ovan.*
6. **Livekarta för medlemmar** i Snökoll. *Byggd 29 november: kartan
   färgar spåret efter snödjupet per tio meter (sedan 6 december rött under
   40 cm, gult 40–70, grönt 70–100 och blått över en meter) och visar
   pistmaskinen. Sträckor äldre än ett dygn
   är streckade, och en maskin vars läge är äldre än tjugo sekunder tonas
   ner. Kartan läser `pist/strack` och `pist/nu`, aldrig rutnätet. Provad
   med påhittade värden i webbläsaren, inte med riktiga mätningar.*
7. **Sammanfattning till den offentliga sidan** (molnfunktionen skriver,
   aldrig rådata eller positioner).
8. **Barmarken flyttas**, och fliken Snödjup tas bort ur Snöprognos.
   *Filen och räkningen mellan linjerna är flyttade (29 november, se
   "Barmarken" nedan). Kvar: verktygen för efterberäkning, och att ta bort
   fliken och filen ur Snöprognos, som görs i det repot.*

## Barmarken (flyttad 29 november)

Barmarken, kartan med snödjupet och remsan "Framför dig" lades ut
29 november 06:53. Kontrollerat utifrån: sidan, barmarksfilen och
service workern (version 7) är samma filer som i repot, och ingen av dem
sparas av webbläsaren. Provat med påhittade värden, inte med riktiga
mätningar.

`app/barmark.json` är nu den enda barmark Snökoll läser: 8 735 mätta rutor
på en meter ur tre pass med pucken på fyrhjulingen, höjder mot Swepos.
Kristian bestämde att den får ligga öppet. Den hämtas med nätet först och
sparas av `sw.js` bara för att djupet ska gå att räkna utan nät vid spåret.

Fyrhjulingen körde gatans kanter, så det mesta av gatan är inte mätt.
Marken däremellan räknas fram av `barFyll`: rakt mellan två mätta rutor,
tvärs över linjerna, högst tio meter, och aldrig över ett område som inte
är spårgata. Det är samma räkning som `bareFill` i Snöprognos. Jämfört på
den riktiga filen 29 november gav de samma 8 113 framräknade rutor, med
samma höjd i varje. Provet i Snöprognos (en del av körningen dold och
framräknad ur resten) gav 3,5 cm fel i mitten och nio av tio rutor inom
9 cm.

Förarvyn använder mätt och framräknad mark och säger till när djupet
bygger på framräknad. Mätprov använder bara mätt mark.

Snöprognos har kvar sin egen kopia och fliken Snödjup, orörda. Inga nya
pass får läggas in där. Ett nytt barmarkspass räknas fram med verktygen
där (RTKLIB, `ppk-lidk.conf`) och läggs sedan in i `app/barmark.json` här.

## Principer för det som byggs sedan

- **Spara snöytans höjd, räkna djupet vid visning.** Då rättar en trimmad
  barmark också gamla djup.
- **Ett konto per maskin**, som bara får skriva sin egen gren och bara nya
  rader (samma mönster som bryggan mot `/hist`).
- **Aldrig råa positioner flera gånger i sekunden till databasen.** De
  läggs ihop till rutor i enheten och skickas glest. Ingen telefon ska
  lyssna på hela rutnätet; översikten läser en sammanfattning per sträcka.
- **Mätningen sparas i enheten först** och skickas när nätet finns.
- **Gammalt ser gammalt ut:** en sträcka utan fix behåller sitt förra värde
  med åldern utskriven.
- **Föraren ska inte behöva göra något:** en skärm, en knapp, tre lampor
  (pucken, RTK-fix, nät). Mätningen börjar när fixen finns och pausar utan.

## Måste provas ute

- Pucken på hyttaket: den är stänkskyddad (IP53), inte vattentät, och har
  inbyggt batteri. SparkFun anger varken temperaturområde eller om den
  laddar i kyla. Antennen går inte att skilja från mottagaren.
- Lutningen: pucken har ingen lutningsgivare. Med antennen tre meter upp
  flyttar fem graders lutning mätpunkten cirka 25 cm i sidled.
- Träden vid brunn 3–4 och 7, som gav dålig eller falsk fix i
  barmarkspassen.
- Bluetooth och wifi genom hyttaket.
- Antennhöjden på maskinen. I barmarkspassen var pucken på marken
  kalibreringens svaga punkt (±3 cm).
- Trycket "Anslut pucken" krävs varje gång sidan öppnas (Web Bluetooth).
  Om sidan ansluter själv igen efter ett avbrott är inte provat. Sedan
  4 december ansluter förarvyn själv till en puck den känner, om Chrome har
  `getDevices()`. Provat 4 december med den riktiga pucken: fungerar med
  flaggan i Chrome (steg 5 i uppsättningen).
- Förarpanelen (prov, 9 december): allt är provat med låtsaspuck. Ute ska
  provas att kartan följer maskinen och står åt rätt håll i gatan, att
  mätaren visar djupet med RTK-fix, att ett byte av uppdrag behåller
  pucken, att telefonen letar vidare när Bluetooth bryts under ett pass,
  och hur telefonens egen GPS beter sig i hytten när pucken tystnar.
