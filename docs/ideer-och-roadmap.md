# Idéer och roadmap

Löpande idélista för övervakningsappen. Inget här är byggt — det är riktningar
att bena ut. Hårda regler gäller fortfarande (se
[`arkitektur-och-risker.md`](arkitektur-och-risker.md)).

---

## 1. Halvautomatisk vattenfördelning (rådgivare)

**Idén:** utifrån varje kanon/lans våttemperatur och driftförutsättningar
föreslå hur de ska ställas in så att vi tajmar vattenförbrukningen mot
pumpkapaciteten — och mot hur länge vattnet ska räcka.

**Form:** en *rådgivare*, inte en autopilot. Appen räknar fram ett förslag;
människan ställer in det i styrsystemet.

> ⚠️ **Varför bara förslag:** appen är läs-only mot anläggningen (hård regel).
> Den får aldrig själv ändra inställningar. Rådgivaren visar "så här skulle du
> kunna fördela", operatören verkställer. Det passar läs-only perfekt och är
> dessutom säkrare — en människa i loopen.

**Tänkt logik (grovt):**
- *Hård gräns:* summa vattenuttag ≤ pumpkapacitet.
- *Prioritet:* enheter där våttemperaturen är lägst/förhållandena bäst kan
  bära mer flöde (bättre snökvalitet per liter).
- *Mål man väljer:* "täck mer sträcka" (sprid tunt på fler) vs "producera fort"
  (full effekt på färre) vs "få vattnet att räcka X dygn".
- Knyter ihop med prognosmaskinen i snowgun-forecast — samma våttemperatur per
  plats längs spåret.

**Beroende / öppen fråga:** vilka parametrar går faktiskt att *läsa* och vilka
går att *ställa* i styrsystemet? Kristian tar reda på det om/när vi får
uppkopplingen att fungera. Utan den listan är rådgivaren bara en skiss. Troliga
rattar: flöde/strypning, dyssteg, luft — men bekräftas mot verkligheten.

---

## 2. Larm — två sorter

### a) Egna larm (räknar vi fram själva)
Appen tittar på livedatan och *varnar* när ett villkor slår till. Exempel:
- Summa vattenuttag överstiger pumpkapaciteten (eller en marginal under).
- Vattenmagasinet räcker mindre än X dygn.
- En enhet står still fast förhållandena är goda.
- Våttemperaturen passerar startgränsen (fönster öppnas/stängs).

Egna larm **notifierar** — på skärmen, push-notis, ev. SMS. 

> ⚠️ **Om att "stanna eller pulsa" vid överskriden förbrukning:** att *stoppa*
> eller *pulsa* anläggningen är en **åtgärd på anläggningen**, inte en notis.
> Det ligger utanför läs-only-appen och ska inte byggas in här. Två vägar om det
> önskas: (1) styrsystemet gör det redan självt — vi såg att det **automatiskt
> stryper** när uttaget närmar sig taket, så "pulsning"/strypning kan redan
> finnas; vår app surfar upp att det händer. (2) Vill man ha ny automatisk
> styrning är det ett eget, större och säkerhetskritiskt beslut (skrivaccess),
> helt skilt från övervakningen. Låt det aldrig smyga in via appen.

### b) Systemets egna larm (läser vi av)
Styrsystemet sätter själv larm av olika typer (vi såg tabellen `alarms_techno`
med larmkoder + texter, kopplad till en `alarms_techno.txt`). Dem **visar** vi.

### c) Statusrader och loggvolym — öppen fråga
Kristian tror att systemet också producerar mängder av statusrader (fläkt
startar → förvärmer → drift → …). Funderingar:
- **Tynger det loggningen?** I *styrsystemets* egen databas loggar det vad det
  loggar oavsett oss — vår avläsning lägger inget till det. I *vår* Firebase
  blir det bara tungt om vi designar fel.
- **Rätt grepp:** behandla fläktens faser som ett *tillstånd* (visa "nuvarande
  fas" per enhet), inte som en ström vi sparar varje rad av. Vill vi ha
  historik: skriv bara **vid förändring** (start→förvärmer→drift är några få
  övergångar per pass och enhet — billigt). Aldrig "skriv varje rad var 20:e
  sekund".
- Måste bekräftas när vi ser hur statusraderna faktiskt ser ut i databasen.

---

## 3. Fler vyer / idéer (ej påbörjade)

- **Kartvy** — enheterna på spåret vid sina brunnar (spår + brunnar finns redan
  i prognosappen).
- **Historik/säsong** — ackumulerad snövolym och vattenförbrukning över passet,
  mot "vattnet räcker en vecka".
- **Push-notiser** till den som övervakar hemifrån.
- **Beräkna m³ snö** ur vattenvolym, förluster och densitet (idé från
  driftdata-planen; kalibreras mot snödjupsmätningen).

---

## 4. Nivågivare i dammen — sommarjobb inför säsongen 2027

Parkerad 23 november 2026. Hinns inte före säsongen, och en givare monteras
lättast när det inte är is.

**Idén:** en givare som ligger under vattnet och mäter trycket, och ur trycket
räknar ut djupet (en så kallad hydrostatisk nivågivare). Den fungerar under
is, vilket en givare som mäter uppifrån (ultraljud, radar) inte gör. Kristian
tittade på en billig stålgivare med 33 m kabel och mätområde 0–5 m
(Amazon B0BH1DM5BG). Manualen saknar det viktigaste, så det måste
kontrolleras före köp:

- **Utsignal:** 4–20 mA är det vanliga och tål lång kabel. Andra varianter
  har 0–5 V, 0–10 V eller RS485.
- **Matning:** oftast 12–36 V.
- **Noggrannhet:** 0,5 % av 5 m är ±2,5 cm, ungefär ±40 m³. 0,25 % eller
  0,1 % är värt pengarna.
- **Kabeltyp:** de flesta har ett tunt luftrör i kabeln, så att lufttrycket
  räknas bort. Då måste kabeländen sitta torrt, i en kopplingslåda. Saknas
  luftröret måste lufttrycket mätas separat, eftersom det varierar så mycket
  som ±30 cm vattenpelare.

**Två sätt att koppla in den:**

1. **I styrsystemet.** Det är den bästa vägen. GSSystem är redan förberett:
   statistiken har kolumnen `niveau_lac`, som står på 1, och skärmen visar
   "Lake lvl. 95,5 m" som fast text (se `kolumnmappning.md`). Med en givare
   syns nivån i pumphuset, sparas i statistiken och kan läsas av bryggan som
   allt annat. Men det är en ändring i anläggningen: leverantören måste säga
   vilken ingång, signal och vilket mätområde som gäller, och ställa in den.
   Fråga därför innan ni köper. Systemet kan också använda nivån i sin egen
   logik, till exempel för att stoppa pumparna vid låg nivå. Det är
   leverantörens beslut, och vi bygger inget som styr.
2. **Egen ESP32.** Den är helt fristående och passar reglerna, eftersom den
   bara läser och skickar ut. Den behöver 24 V till givaren och en modul som
   gör om 4–20 mA till spänning, eller ett motstånd och en separat
   AD-omvandlare (till exempel ADS1115). ESP32:ans egen omvandlare är för
   onoggrann. Den behöver också ström och nät vid dammen. Står den på samma
   nät som styrdatorn kan bryggan hämta värdet och skicka det med resten.
   Annars behövs ett eget konto i Firebase och nya regler, eftersom bara
   bryggan skriver i dag.

**Montering:**

- **Inga ankare genom duken.** Lägg ett perforerat PE-rör längs slänten med
  givaren nere i röret, en bit över botten där slammet ligger. Röret skyddar
  givaren och kabeln mot isen, och tyngden håller det på plats.
- **Inte vid pumpintaget**, där suget stör trycket.
- **Kalibrera en gång.** Givarens höjd över botten blir okänd. Den
  kalibreras mot en flottmätning med pucken, där vattenytan mäts i samma
  höjdsystem som krönet.

**Vad den skulle ge:**

- Damm-koll kan visa uppmätt nivå i stället för beräknad, och måttbandet blir
  en kontroll.
- Den kan reda ut de cirka 200 m³ som saknas (`damm-matningar.md`):
  - **När bara påfyllningen går**, med 8,93 m³/h, stiger ytan ungefär 6 mm i
    timmen. Hur fort den stiger ger vattenytans verkliga area på varje nivå,
    och därmed dammens verkliga volym.
  - **När allt står still** är det som försvinner läckage.

  Det kräver upplösning på millimetern, inte absolut noggrannhet, eftersom
  man kan räkna medelvärden över flera timmar. Ett par veckors data räcker.

---

## 5. Egen låda i pistmaskinen — bygge inför nästa säsong

Kristians idé 7 december 2026, inte påbörjad: en fast låda i maskinen som
mäter och skickar själv, så att telefonen blir fri. I dag gör pucken
(SparkFun RTK Facet) och förarens telefon jobbet tillsammans, se
`rtk-livematning.md`. Den lösningen ska finnas kvar som reserv första
säsongen.

**Delarna:**

- **Mottagare med två antenner**, Unicore UM982, till exempel Holybros
  H-RTK UM982 (250 dollar, slutsåld 7 december). Enligt Kristian är det
  samma mottagare som i basstationen. Kortet har USB-C och två serieportar
  och drivs med 5 V, cirka 350 mA. Holybros sida nämner varken Bluetooth,
  wifi, loggning eller väderskydd, och antennerna som följer med är små
  drönarantenner med 40 cm kabel.
- **ESP32 med 4G på samma kort.** Vanlig 4G (LTE Cat 1) räcker. Hittade
  7 december: Waveshare ESP32-S3-A7670E-4G (43 dollar),
  Waveshare ESP32-S3-SIM7670G-4G (49 dollar) och LilyGO T-A7670E
  (33 dollar). A7670E är Europa-varianten; källorna är oense om banden, så
  de ska kontrolleras mot operatören före köp. Walter (DPTechnics) går på
  LTE-M, och täckningen för det vid spåret är inte kontrollerad.
- **SIM-kort.** Inget ESP32-kort med nedladdningsbart eSIM hittades: alla
  har hållare för nano-SIM. Löstagbara eSIM-kort (5ber, esim.me) är bara
  omtalade i forum, med blandade resultat, och inte med de här modulerna.
  Det enkla är ett extra datakort på ett abonnemang som redan finns, eller
  ett IoT-kort (1NCE: 12 euro för 500 MB under tio år, 10 euro per
  påfyllning; vilka nät de använder i Sverige är inte kontrollerat).
  Korrektionerna drar uppskattningsvis några MB per timme, inte uppmätt.
- **Tät låda, 5 V från maskinen**, och troligen riktiga takantenner med
  längre kabel.

**Antennerna:**

- Noggrannheten i riktning följer avståndet: 0,1° vid 1 m mellan
  antennerna, 0,2° vid 0,5 m. Holybro anger inget minsta avstånd. 1–1,5 m
  på hyttaket räcker.
- De behöver inte sitta i färdriktningen. Mottagaren ger riktningen på
  linjen mellan antennerna och hur linjen lutar. **Tvärs över maskinen** ger
  kurs och lutning i sidled, och sidlutningen är det pucken saknar: med
  antennen 2,59 m upp flyttar fem graders lutning mätpunkten cirka 25 cm.
- Antennerna ska sitta fast så att avståndet aldrig ändras. Ny antenn och
  ny mottagare betyder ny antennhöjd och ny kontroll mot barmarken.
- Vilka meddelanden mottagaren skickar för kurs och lutning står inte på
  Holybros sida och är inte kontrollerat.

**Vad som måste byggas:**

- **Lådans program.** Det hämtar korrektionerna över 4G (onocoy-uppgifterna
  ligger i lådan, som i pucken, aldrig i appen eller i repot), matar
  mottagaren och skickar råa lägen till Firebase. Tappas nätet sparas
  lägena på minneskort och skickas i efterhand med mätningens tid: ett
  gammalt läge får aldrig se färskt ut, och "var maskinen är nu" skickas
  aldrig i efterhand. Regeln om 60 m från spårlinjen (`PIST_NARA_M`) ska
  gälla i lådan, före sändningen. Rådata bör loggas, annars försvinner
  efterberäkningen.
- **En molnfunktion som räknar.** I dag räknar förarvyn rutor, sträckor
  och det publika i telefonen. Utan telefon bör det flytta till en
  funktion som läser de råa lägena och barmarken. Hela räkningen i en
  ESP32 blir tung och svår att ändra.
- **Lådan ska rapportera att den lever** (ström, nät, fix, senaste läge),
  eftersom ingen ser den.
- **Konto och regler.** Datamodellen har redan maskinens eget konto, som
  får fylla på sin gren men inte ta bort (`rtk-datamodell.md`). Beslutet
  4 december, att ingen inloggning med lösenord för maskinen byggs, gällde
  telefonen och får tas om för lådan.
- **Förarvyn blir en skärm**, på vilken telefon eller platta som helst,
  utan Bluetooth. Uppdraget (Spåra, Pista) väljs fortfarande där.

**Vad det skulle ge:**

- Lådan startar med maskinen: ingen puck att ladda i kylan, ingen
  Bluetooth och ingen flagga i Chrome.
- Antennerna sitter kvar hela säsongen, så antennhöjden mäts en gång.
- Kurs också när maskinen står still eller backar, och sidlutningen.
- Fler signaler (L5), som kan hjälpa under träden vid brunn 3–4 och 7.
  Det är inte säkert.

**Öppet:** vem som bygger och sköter lådans program, vilket abonnemang,
och om 4G-täckningen räcker runt hela spåret (förarens delade nät
fungerade 6 december).

---

## Beroenden att reda ut innan "på riktigt"

1. Vilka tabeller/kolumner finns och vad betyder de numrerade kolumnerna
   (read-only-probe mot skarpa databasen).
2. Vilka parametrar går att läsa, och — för rådgivaren — vilka går att ställa
   (i styrsystemet, av människa).
3. Hur statusrader och larm ser ut i databasen, så loggningen mot Firebase blir
   lätt.
