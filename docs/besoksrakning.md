# Besöksräkningen

9 december 2026. Byggd efter Kristians "Ja, bygg" till sex beslut: egen
räknare i Firebase utan tredje part och utan kakor, bara administratörer
ser siffrorna, avtrycken tas bort natten efter, källan sparas bara som
webbplatsens namn, för inloggade räknas bara antalet aktiva konton, och
integritetstexten säger vad som görs.

**Räkningen är utlagd.** Sedd utifrån 11 december: `/api/hej` svarar 405
på både skidspar.pettersson.app och snoprognos.firebaseapp.com, och vyn
visade riktiga siffror hos Kristian samma dag. När den lades ut är inte
antecknat här. `adr/fastly` (steg 3 nedan) kontrollerade Kristian i
Firebase-konsolen 12 december: under `besok/dag/2026-12-12/adr` står bara
`fastly`, varken `ip` eller `xff`. Funktionen får alltså besökarens egen
nätadress, och antalet olika besökare går att lita på. Dagarna före
(9–11 december) är inte öppnade.

**Uppdelningen i två delar och den märkta länken `?fb` (11 december)
ligger i `main`, med prov. Appen, spårkartan och funktionen `besok` med
dem är utlagda.** Kontrollerat 12 december. Sidorna utifrån: Snökoll på
båda adresserna och spårkartan är samma filer som i repot. Funktionen går
inte att se utifrån, så den kontrollerades med ett besök: Kristian öppnade
`https://skidspar.pettersson.app/?fb` i telefonen, och besöket kom under
"Klubbens länk på Facebook" i vyn. En äldre funktion hade kastat det
besöket, så funktionen är den med uppdelningen och `?fb`. När den lades
ut är inte antecknat här. Se "Vyn: två delar" nedan.

## Vad den är till för

Att kunna säga till klubben och sponsorerna hur många som använder
spårkartan (skidspar.pettersson.app) och Snökoll (snow.pettersson.app):
hur många besök, hur många olika besökare en dag haft, när på dygnet, och
varifrån de kom. Siffrorna står i Snökoll under **Admin → Besök**.

De två sidorna har olika syften, och det har siffrorna också (Kristian,
11 december):

- **Spårkartan:** når vi åkarna, och lyckas vi styra dem från Facebook
  till spårkartan för att nå ut med information?
- **Appen:** hur aktiva och intresserade är medlemmar och volontärer, för
  att på sikt lägga mer på appen än på Facebooksidan?

## Så räknas det

1. Sidan säger till när den öppnas eller kommer fram på skärmen, med ett
   anrop till sin egen adress, `/api/hej`. Det enda som följer med är vilken
   sida det är (spårkartan, eller vilken avdelning i appen), namnet på
   webbplatsen besöket kom ifrån, och om sidan redan var öppen.
2. Firebase Hosting leder anropet till molnfunktionen `besok`. Där avgörs
   allt: sidan kan inte själv bestämma vad som räknas.
3. Funktionen räknar fram ett **avtryck** av besökarens nätadress och
   webbläsarens namn, med en slumpad nyckel som byts varje dygn. Samma
   besökare får samma avtryck hela dygnet och ett annat nästa dygn.
4. Har samma avtryck anmält sig på samma sida den senaste halvtimmen räknas
   inget. Annars räknas ett besök, och är avtrycket nytt för dagen också en
   ny besökare.
5. Varje natt 03:15 tar funktionen `besoksnatt` bort gårdagens nyckel och
   avtryck, och räknar hur många konton som använt appen.

Nätadressen finns bara i funktionens minne medan avtrycket räknas fram.
Den sparas aldrig och skrivs aldrig i loggen. När nyckeln är borttagen går
ett avtryck inte att knyta till någon, inte heller av oss.

## Det som räknas

| Uppgift | Vad det är |
| --- | --- |
| Besök | Sidan öppnades eller kom fram på skärmen. Högst ett per halvtimme, besökare och sida (spårkartan och appen var för sig). |
| Olika besökare | Antalet olika avtryck under ett svenskt dygn. Sammanlagt, och för spårkartan och appen var för sig. |
| När på dygnet | Besök per timme, svensk tid. Sammanlagt, och från 11 december också för spårkartan och appen var för sig. |
| Ingång | Adressen sidan öppnades på, till exempel `skidspar.pettersson.app`. Kommer från Hosting, inte från sidan. Sammanlagt och per sida. |
| Del | Spårkartan, eller i appen: inloggningssidan, startmenyn eller avdelningen. |
| Varifrån | Namnet på webbplatsen besöket kom ifrån (`facebook.com`), aldrig hela adressen. Utan källa: "Direkt". En sida som redan var öppen och kom fram igen har ingen källa och räknas för sig. Länken klubben delar på Facebook är märkt med `?fb` och räknas för sig (`fb`), vad webbläsaren än säger om källan. Sammanlagt och per sida. |
| Aktiva konton | Hur många konton med åtkomst som använt appen senaste dygnet, 7 och 30 dygnen. Bara antal, aldrig vilka. Räknas en gång per natt ur inloggningens egna tider, som rensningen gör. |

## Det som inte räknas och inte sparas

- **Ingen nätadress, inget namn, inget konto.** Inte heller för den som är
  inloggad: anmälan från appen säger ingenting om vem det är.
- **Inget i telefonen.** Inga kakor, ingenting i telefonens lagring.
  Spärren "högst en gång per halvtimme" ligger i sidans minne och försvinner
  när sidan stängs; det är funktionen som avgör.
- **Inga uppgifter till någon annan.** Allt ligger i samma Firebase-projekt
  som resten.
- **Inte hela adressen besöket kom ifrån**, bara webbplatsens namn.
- **Inte `?demo`, datorn (localhost), förhandskanaler eller robotar.**
  Sökmotorer och länkförhandsvisningar (Facebook, Google med flera) sorteras
  bort på sitt namn.
- **Inte integritetssidan och inte förslagen** (de har ingen anmälan).
- **Gästernas anonyma konton, bryggans konto och maskinens konto** räknas
  inte som aktiva konton.

## Vad siffrorna tål

Säg så här när de visas för någon:

- **"Olika besökare" är en uppskattning per dag.** Två personer på samma
  nät med likadana telefoner blir en besökare. Samma person på wifi och
  sedan på mobilnätet blir två. Det jämnar inte ut sig säkert, men det
  brukar ligga nära.
- **Dagarna går inte att lägga ihop till "olika besökare i veckan".**
  Avtrycken tas bort varje natt, så samma person räknas på nytt nästa dag.
  Det går att säga "i snitt 60 olika besökare per dag", inte "400 olika
  personer i månaden". Det är priset för att ingen följs över tid.
- **Ett besök är inte en sidvisning.** Den som har spårkartan öppen en
  timme och tittar till den fyra gånger räknas som två besök.
- **Snögruppens egna besök räknas med.** Det finns inget sätt att ta bort
  dem utan att känna igen personer.
- **En del besökare syns inte.** Vissa annonsblockerare och webbläsare
  stoppar sådana anrop. Siffrorna är därför snarare för låga än för höga.
- **Den som vill kan blåsa upp siffrorna.** Funktionen måste vara öppen för
  alla, och den som anstränger sig kan skicka påhittade besök. Därför finns
  tak per dygn: 50 000 besök, 10 000 besökare, 12 ingångar och 30 källor.
  Över taken räknas inget nytt av den sorten (en ny källa blir "Övriga"),
  så varken databasen eller listorna kan fyllas med skräp. Nås taket för
  besökare står det i vyn. Ser en dag orimlig ut är det troligen det här.
- **"Varifrån" är ofta "Direkt".** Länkar i sms, i Messenger och från
  ikonen på hemskärmen har ingen källa.
- **Räkningen börjar den dag den läggs ut.** Det finns ingen historik
  bakåt.

## Var det ligger i databasen

| Gren | Innehåll | Vem läser | Vem skriver |
| --- | --- | --- | --- |
| `/besok/dag/{dag}` | Dagens summor. Sparas tills vidare, cirka 2 kB per dag. | Administratörer | Bara funktionen |
| `/besok/konton/{dag}` | Antalet aktiva konton, en rad per natt. | Administratörer | Bara funktionen |
| `/besokRa/nyckel/{dag}` | Dygnets slumpade nyckel. Tas bort natten efter. | Ingen | Bara funktionen |
| `/besokRa/avtryck/{dag}/…` | Dygnets avtryck. Tas bort natten efter. | Ingen | Bara funktionen |

Ingenting om besök ligger under `/publikt`, som fortfarande är det enda
som går att läsa utan inloggning. I dagens summor finns också `adr`: ur
vilken rubrik nätadressen lästes. Den visas inte i vyn och är till för
kontrollen efter utläggningen (se nedan).

Under `yta/karta` och `yta/app` står sidans egna besök (`n`), besökare
(`u`) och, från 11 december, också `tim`, `in` och `ref`: samma tre
räkningar som för hela dagen, med samma nycklar och samma tak. Dagens
egna `tim`, `in` och `ref` skrivs som förut, så en äldre utgåva av appen
visar rätt.

## Vyn: två delar

Två knappar överst i vyn: **Spårkartan** och **Appen**. Samma trettio
dagar för båda, hämtade i en läsning. Valet sparas inte.

**Spårkartan** visar besök, olika besökare per dag och andelen från
Facebook. Under dem: staplar per dag, "Så kom de hit", webbplatserna var
för sig, tid på dygnet och ingång.

- "Så kom de hit" har fyra grupper: Facebook (också Messenger, och
  Facebooks app på Android, som anger sitt paketnamn i stället för en
  webbplats), Sökmotor, Direkt och Andra webbplatser. Grupperna står i
  appen (`besGrupp`), inte i databasen: de går att ändra utan att något
  räknas om.
- **Andelen från Facebook räknas bland dem som öppnade sidan.** En sida
  som redan var öppen i telefonen och togs fram igen är ett besök, men den
  har ingen källa och står på en egen rad under grupperna.
- Facebook är snarare för lågt än för högt: en länk i Messenger, i ett
  sms eller kopierad ur ett inlägg har ingen källa och blir Direkt.
  Undantaget är länken klubben själv delar, som är märkt (nedan).

**Den märkta länken, `?fb`** (byggd 11 december, Kristians ja samma dag).
Dela på anslagstavlan i Snökoll lägger länken
`https://skidspar.pettersson.app/?fb` i inlägget (`DELA_LANK`).
Spårkartan läser ordet när sidan öppnas, skickar det med det första
besöket (fältet `k`, bara när det fanns) och tar bort det ur adressen med
`history.replaceState`: annars följer det med när någon kopierar adressen
eller lägger sidan på hemskärmen. Funktionen tar bara emot ordet `fb`, och
bara från spårkartan (`MARKEN`); allt annat i fältet kastar anmälan.
Besöket räknas under källan `fb` i stället för under ett värdnamn, också
när webbläsaren säger `facebook.com`, och ordet räknas inte mot taket för
källor.

- I vyn hör `fb` till gruppen Facebook och heter "Klubbens länk på
  Facebook" i listan över webbplatser. En rad under grupperna säger hur
  många av besöken från Facebook som kom genom länken. Raden visas bara
  när det finns sådana besök: för dagarna före utläggningen vore noll fel
  besked.
- Länken räknas som Facebook också när någon skickat den vidare i ett sms
  eller i Messenger. Det är med flit: det är klubbens inlägg som nått
  fram.
- Facebook lägger själv till `fbclid=…` efter länken. Det läses inte,
  skickas inte och lämnas som det står i adressen.
- Andra länkar till spårkartan på Facebook (någon annans inlägg, en
  kommentar) är inte märkta och räknas som förut.
- Texten om personuppgifter har fått en mening om märkningen, och nytt
  datum (11 december).

**Appen** visar aktiva konton (senaste sju dygnen av alla med åtkomst),
besök och olika besökare per dag. Under dem: aktiva konton per dygn som
staplar, besök per dag, delarna per vecka (de fyra senaste veckorna, så
att det syns om något växer), tid på dygnet och ingång.

- Aktiva konton per dygn kommer ur raderna under `/besok/konton`, en per
  natt. En natt utan rad visas som tom, inte som noll.
- Inloggningssidan är ett besök men inte användning. Den står inte i
  tabellen, utan som en rad under den.
- Fortfarande bara antal: vyn säger aldrig vilka konton det är.

**Dagar från före uppdelningen.** Tid, ingång och källa räknades ihop för
de två sidorna till och med dagen funktionen med uppdelningen läggs ut.
En sådan dag där bara den ena sidan hade besök hör till den. En dag med
besök på båda går inte att dela i efterhand: den visas på Spårkartan,
med appens besök inräknade, och är inte med i Appens tid och ingång. Vyn
säger det på en rad längst ner, med datumet, tills dagarna är äldre än
trettio dagar. Besök, besökare och delarna per vecka har alltid räknats
per sida och är rätt hela vägen.

**Utläggningen av uppdelningen och den märkta länken** är tre steg, och
**funktionen ska ut först**:

    firebase deploy --only functions:besok
    firebase deploy --only hosting --config firebase.publik.json
    firebase deploy --only hosting

Läggs spårkartan ut före funktionen kastar den gamla funktionen varje
besök som kommer genom `?fb` (den känner inte fältet `k`), tills
funktionen är ute. Övriga besök räknas som vanligt, och inget går sönder
för besökaren. Appen kan läggas ut när som helst. Inga regler ändras.
Efteråt: öppna `https://skidspar.pettersson.app/?fb` i en telefon och se
att `?fb` försvinner ur adressen och att Besök → Spårkartan får ett besök
under "Klubbens länk på Facebook".

**Inte byggt, väntar på Kristians beslut:**

- Aktiva konton per roll. Med få administratörer säger antalet nästan
  vilka det är.
- Återkommande användare (flera veckor i rad). Det kräver att
  aktiviteten sparas per konto, vilket beslutet från 9 december säger
  nej till.

## Filerna

- `functions/besok.js` — all logik, utan Firebase, med prov
  (`functions/besok.test.js`). Taken, halvtimmen, listan över delar
  (`YTOR`) och listan över andra webbplatser som får anmäla (`URSPRUNG`,
  tom) står överst.
- `functions/index.js` — kopplingen: `besok` (öppen mot nätet) och
  `besoksnatt` (03:15 varje natt).
- `firebase.json` och `firebase.publik.json` — raden som leder `/api/hej`
  till funktionen, på båda webbplatserna.
- `firebase/database.rules.json` — `besok` och `besokRa`.
- `publik/sida.js` (mellan `BESOK-START` och `BESOK-SLUT`) och
  `app/index.html` (`besokAnmal`) — anmälan. Samma spärrar på båda
  ställena; ett prov håller dem lika.
- `app/index.html`, vyn `besok` (`vBesok`, `besokSummera`, och de två
  delarna `besKartaHTML` och `besAppHTML`) — siffrorna under Admin. De
  hämtas en gång när vyn öppnas, aldrig med en lyssnare: högst 31 dagar
  och 31 nätters konton.
- `app/integritet.html` — texten, under "Besök räknas".

Läggs en avdelning till i appen (`AVD`) måste den också in i `YTOR` i
`functions/besok.js`, annars räknas inte besöken där. Ett prov fälls om
de går isär.

## Det här är projektets första funktion som är öppen mot nätet

De andra funktionerna (`vakt`, `gastvakt`, `ansokanvakt`, `rensning`) går
på klocka och kan inte anropas utifrån. `besok` måste kunna anropas av
vem som helst, eftersom gästerna inte loggar in. Så här är den hållen
kort:

- Den **svarar aldrig med någon data**. Alla anmälningar får samma tomma
  svar, vad som än hände, så svaret säger ingenting om räkningen.
- Den **läser ingenting ur driften** och kan inte skriva någon annanstans
  än under `/besok` och `/besokRa`.
- Den tar bara emot `POST`, högst 300 tecken, och bara de fyra fälten med
  värden ur fasta listor. Allt annat kastas.
- Den är **strypt**: högst tre samtidiga kopior, och taken per dygn ovan.
  En ström av anrop kan alltså inte bli dyr eller fylla databasen.
- Ingången tas ur det Hosting skickar med, och webbläsarens ursprung måste
  vara samma webbplats. Ett anrop från en annan webbplats räknas inte.

Funktionen går också att nå direkt på sin egen adress hos Google, förbi
Hosting. Det går inte att stänga utan att stänga räkningen. Den som gör
det kan hitta på rubrikerna och få påhittade besök räknade, upp till
taken. Det är samma sak som punkten "den som vill kan blåsa upp
siffrorna" ovan, och det ger ingen åtkomst till något.

## Det som inte går att prova före utläggningen

Logiken, reglerna, sidorna och vyn är provade. Det här går bara att se på
riktigt:

1. **Vad Hosting skickar med.** Firebase dokumenterar inte vilka rubriker
   en funktion får bakom Hosting. Funktionen läser värdnamnet ur
   `x-forwarded-host` och nätadressen ur `fastly-client-ip`, i andra hand
   första ledet i `x-forwarded-for`. Det bygger på vad Firebases egen
   emulator gör och på vad andra rapporterat, inte på ett löfte. Därför
   räknar funktionen under `adr` vilken rubrik som användes, och skriver
   en varning i loggen (en gång per dygn, utan uppgifter om anropet) om
   värdnamnet eller nätadressen saknas.
2. **Att omskrivningen når funktionen** i `europe-west1` från båda
   webbplatserna.
3. **Att funktionen blir öppen.** Utläggningen ska själv sätta att alla
   får anropa den.
4. **Att annonsblockerare låter anropet vara.** Adressen är sidans egen
   och heter inget som brukar spärras, men det går inte att lova.
5. **Riktiga webbläsare**: att anmälan går iväg från en iPhone, en
   Android och den installerade appen.

## Utläggningen

Kristian lägger ut, på sitt eget ja. Kör proven först (`CLAUDE.md`,
"Prov före varje incheckning"). Fyra steg, i den här ordningen, med en
kontroll efter varje. **Funktionen måste ligga ute före sidorna**: annars
skriver verktyget en väg som inte leder någonstans (det varnar bara:
"Unable to find a valid endpoint for function").

Läggs sidorna ut utan funktionen går ingenting sönder: anmälan får inget
svar och sidan märker det inte.

### 1. Reglerna

    firebase deploy --only database

Kontroll: det står fortfarande "Live" i appen (bryggan skriver), och utan
inloggning är besöken stängda. Det här ska svara `Permission denied`:

    curl https://snoprognos-default-rtdb.europe-west1.firebasedatabase.app/besok.json

### 2. Funktionerna

    firebase deploy --only functions:besok,functions:besoksnatt

Bara de två nya; de andra rörs inte. Det här kan utläggningen säga eller
fråga:

- Att `besok` blir en funktion som **alla får anropa** (public invoker).
  Det är meningen.
- En fråga om **hur länge byggda avbilder ska sparas** (cleanup policy),
  om den inte besvarats förut. Svara med förvalet.
- Felet **"Unable to set the invoker for the IAM policy"**. Då finns
  funktionen men ingen får anropa den. Säg till, så tar vi det därifrån:
  det rättas i Google Cloud under Cloud Run → `besok` → Security → Allow
  unauthenticated invocations, och det är du som ska göra det.

Kontroll: funktionen svarar, och säger nej till allt utom `POST`. Det här
ska ge `405` (inte `403`, som betyder att den inte blev öppen):

    curl -i https://europe-west1-snoprognos.cloudfunctions.net/besok

### 3. Den publika sidan

    firebase deploy --only hosting --config firebase.publik.json

Titta i utskriften: det ska **inte** stå "Unable to find a valid endpoint
for function". Kontroll, som ska ge `405`:

    curl -i https://skidspar.pettersson.app/api/hej

Öppna sedan spårkartan på telefonen, på mobilnätet. I Firebase-konsolen,
Realtime Database, ska det under `besok/dag/` och dagens datum stå:

- `n: 1` och `u: 1`,
- `in/skidspar,pettersson,app: 1`,
- `adr/fastly: 1`.

**Står det `adr/ip` i stället för `adr/fastly`, säg till innan något
visas för någon.** Då har funktionen inte fått besökarens adress utan
Googles egen, och alla med samma telefonmodell räknas som en besökare.
`adr/xff` fungerar men är sämre; säg till då också. Händer ingenting alls
(ingen dag skapas): titta i funktionens logg efter varningen "utan
värdnamn från Hosting".

Öppna sidan en gång till inom en halvtimme: `n` ska stå kvar på 1.

### 4. Appen

    firebase deploy --only hosting

Kontroll: inloggningen fungerar, och under **Admin → Besök** står
besöket från steg 3. Öppna appen på telefonen: nästa gång vyn hämtas
(knappen Uppdatera) ska appen ha ett besök, med ingången
`snow.pettersson.app`. Kontrollera som vanligt att den utlagda filen är
samma som i repot.

Morgonen efter: under `besokRa` ska bara dagens datum finnas kvar, och
under `besok/konton` en rad med antalet aktiva konton.

### Ändras texten om personuppgifter

`app/integritet.html` säger "Senast ändrad 11 december 2026", dagen då
meningen om den märkta länken kom till. Ändras texten igen ska datumet
följa med i samma utgåva.

## När en ny adress kopplas in

- **En ny adress till spårkartan** (till exempel klubbens egen domän):
  koppla den som egen domän i Firebase Hosting, på webbplatsen
  `skidspar-lidkoping`, och lägg in posten hos den som sköter domänen.
  Räkningen följer med av sig själv: besök på den nya adressen syns som en
  egen ingång. Ska notiserna fungera där också måste adressen in i
  Authentication → Authorized domains och i API-nyckelns webbplatslista
  (`docs/publik-sida.md`, "Notiser").
- **En ny adress till appen**: de fyra ställena i `CLAUDE.md` ("Adresser,
  och var en ny måste läggas in") och `AUTH_HOST` i appen. Räkningen
  följer med av sig själv.
- **En sida som inte ligger på vår Hosting** (Snöprognos på GitHub Pages)
  kan inte använda `/api/hej` på sin egen adress. Mottagaren är förberedd:
  lägg sidans ursprung i `URSPRUNG` i `functions/besok.js`, med en egen
  yta i `YTOR`, och låt sidan anmäla till
  `https://skidspar.pettersson.app/api/hej`. Det är **inte byggt** i det
  andra repot, och vyn visar i dag bara spårkartan och appen. Listan är
  tom, och ett anrop från en annan webbplats räknas inte.

Högst 12 olika ingångar räknas per dygn; resten blir "Övriga".

## Proven

- `functions/besok.test.js`: halvtimmen, svensk tid och sommartidens
  byten, midnatt, taken, robotar, felaktiga fält, att nätadressen aldrig
  sparas, olika avtryck olika dygn, natten.
- `functions/index.test.js`: kopplingen med låtsas-Firebase, och att
  varken nätadressen eller ett avtryck hamnar i loggen.
- `test/regler.test.mjs`: bara administratörer läser summorna, ingen
  klient skriver dem, nyckeln och avtrycken når ingen, och `/publikt` är
  fortfarande det enda öppna.
- `test/app.test.mjs` och `test/sparkarta.test.mjs`: anmälan (inget i
  `?demo`, inget sparat, inget störs av ett fel) och vyn: de två delarna
  var för sig, grupperna av källor, veckorna över nyår, och dagarna från
  före uppdelningen.
- `test/sw.test.mjs`: vägen på båda webbplatserna, att service workern
  inte rör anmälan, och att integritetstexten säger det som görs.
