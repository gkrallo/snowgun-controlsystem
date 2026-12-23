# Den publika sidan (spårkartan för gästerna)

1 december 2026. Byggd ur förslag 5 efter Kristians "Ja, bygg". Adressen
blir **https://skidspar.pettersson.app** (Kristian, samma kväll). Den säger
med flit inte vilket spår: vill klubben ha med fler skidspår, också på
natursnö, ryms de på samma adress. Inget sådant är aktuellt nu.

**Utlagd 1 december 20:07** på webbplatsen `skidspar-lidkoping` i
Firebase-projektet, https://skidspar-lidkoping.web.app. **Adressen
skidspar.pettersson.app kopplade Kristian samma kväll, och den fungerar
sedan 21:40**, när Firebase hade utfärdat adressens certifikat (det tog
drygt en halvtimme). Kontrollerat utifrån: sidan, skripten och bilden för
länken hämtas på adressen, sidan är densamma som på
`skidspar-lidkoping.web.app`, `http` leds om till `https`, och kartan och
läsningen av den publika delen fungerar utan fel i konsolen.

## Vad den är

`publik/` är en egen liten webbplats för gästerna: karta och höjdprofil för
Sparbanksspåret, var pistmaskinen är, vad som är spårat, meddelanden från
snögruppen, vädret och snötemperaturen. Den ligger i det här repot därför att den hänger
ihop med Snökoll: samma spårlinje, samma sträckor om tio meter, höjdprofilen
ur `app/barmark.json`, och reglerna för det den läser. Bara mappen `publik/`
läggs ut.

- `publik/index.html` — sidan. Inget skript i själva sidan: dess regler (CSP,
  i en `meta`-tagg) tillåter bara skript ur filer.
- `publik/rakna.js` — räkningen och spårets data. Provas i Node
  (`test/sparkarta.test.mjs`). Raden mellan `DATA-START` och `DATA-END` fylls
  av `node test/sparkarta-data.mjs --skriv`.
- `publik/sida.js` — det som ritar och lyssnar.
- `publik/oppet.js` — räkningen för öppettider och stängningar (se
  "Öppettider och stängningar" nedan). En kopia av `functions/oppet.js`:
  ändra aldrig i den, ändra i originalet och kopiera hit. Laddas före
  `rakna.js`.
- `publik/vader.js` och `publik/prognos.js` — skidvädret (se "Skidvädret"
  nedan): räkningen för sig, provad i Node (`test/vader.test.mjs`), och det
  som ritar för sig.
- `publik/notis.js` och `publik/sw.js` — notiserna (se "Notiser" nedan).
  `sw.js` tar bara emot notiser; den sparar ingenting.
- `publik/manifest.json` och `publik/skidakare-*.png` — det som gör att
  sidan går att lägga på hemskärmen. `publik/delning.png` är bilden som
  visas när sidan länkas.

## Var uppgifterna kommer ifrån

| Uppgift | Källa |
|---|---|
| Spåret och höjdprofilen | vår egen inmätning, inskriven i `rakna.js` |
| Pistmaskinen, spårat, snötemperatur | `/publikt` i Snökolls databas, som förarvyn skriver (`docs/rtk-datamodell.md`) |
| Anslagen | `/publikt/anslag`, som en administratör skriver i Snökoll |
| Öppettider och stängningar | `/publikt/oppet`, som en administratör skriver i Snökoll (Admin → Anslagstavlan) |
| Vädret | prognosen från Open-Meteo för spårets mittpunkt |
| Solen och månen | soltiderna från Open-Meteo, månen räknad i sidan (`vader.js`) |
| Kartan | OpenFreeMap (bygger på OpenStreetMap) |

## Skidvädret (utlagt 9 december)

Kristian såg förslaget på en förhandsvisningskanal i telefonen och bestämde
samma dag: prognosen fälls ut under rutorna (inte över kartan), 48 timmar,
med de värden som fanns i förslaget. Rutan **Väder
nu** blir en knapp när det finns en prognos, och fäller ut 48 timmar under
de tre rutorna: en mening i klartext, bästa stunden under öppettiden, en
remsa att dra i sidled och en rad om solen och månen. Tillbaka kommer man
med samma ruta, Stäng (överst och sist), Esc eller bakåtknappen. I `?demo`
finns fyra väderexempel och förslaget "Över kartan" att jämföra med.

Förhandsvisningskanalen `skidvader` på webbplatsen `skidspar-lidkoping`
ligger kvar till 8 januari 2027 med förslaget som det såg ut då. En kanal
läser samma databas som den riktiga sidan men räknas inte som besök, och är
vägen att visa nästa ändring innan den läggs ut:

    firebase hosting:channel:deploy skidvader --expires 30d --config firebase.publik.json

- **Samma hämtning som rutan.** `VADER_URL` har fått timvärden och soltider;
  det finns ingen andra väg och inget sparas i telefonen. Hämtningen görs i
  besökarens webbläsare som förut (vid start, var trettionde minut medan
  sidan syns), så Open-Meteos gräns på 10 000 anrop om dygnet gäller per
  besökare. Med tretton timvärden räknas en hämtning som ungefär två anrop.
  Gratisnivån är för icke-kommersiellt bruk.
- **`best_match` är MET Nordic** (1 km, uppdateras varje timme) i 2,5 dygn,
  alltså hela remsan. MET Nordic har ingen risk för nederbörd, ingen sikt
  och inga låga moln; de fylls i från grövre modeller (risken ur ECMWF:s
  ensemble, ungefär 25 km). Utan sikt ger Open-Meteo ingen dimkod, så
  **dimma läses ur sikten** (under 1 000 m), inte bara ur väderkoden.
- **Tider som sekunder** (`timeformat=unixtime`), aldrig som text: text utan
  tidszon tolkas som telefonens tid. Kommer tiderna ändå som text visas
  ingen prognos. Svensk tid, dygnsgräns och öppettid räknas ur sekunderna
  med `timmeSverige` och `dagSverige`, också natten då klockan ställs om.
- **Timmen före.** Nederbörd, snöfall, risk, byar och soltid gäller timmen
  *före* klockslaget hos Open-Meteo; temperatur, vind, moln och sikt gäller
  på slaget. `prognosUrSvar` flyttar de förra en rad, så att "kl. 14"
  betyder 14–15 för allt. Utan det hamnar snöfallet en timme för sent.
- **Snö i centimeter** är 0,7 cm per millimeter, Open-Meteos egen omräkning.
  Sorten (regn, snö, snöblandat) räknas ur hur stor del som är snö.
- **Månen räknas i sidan** med en kort formel, inget bibliotek. Kontrollerad
  mot 2026 års förmörkelser och mot Open-Meteos soltider. "Månsken" sägs
  bara när det är mörkt, klart, månen minst halv och en bit över horisonten.
- **Meningen** väljer det som betyder mest för skidåkaren i den del av dagen
  som pågår eller kommer närmast under öppettiden (`omdome`, i ordningen
  åska, regn, snöfall, blåst, sträng kyla, töväder, dimma …). Gränserna står
  i `GRANS`. **Bästa stunden** är tre öppna timmar i följd, och sägs bara
  när den är klart bättre än resten och vädret då faktiskt är bra (`BAST`).
- **Inget bärs av färg ensam.** Stängda timmar är nedtonade *och* märkta
  "Stängt 22–06"; regn är fyllda staplar, snö tomma, snöblandat randiga.
  Prognosen finns också som tabell under Förklaring.
- **Över kartan valdes bort** men finns kvar att se i `?demo`. Panelen är hög (750–900 px på en
  telefon) och skymmer då hela kartan, som är det gästerna kom för.
- **Källan** står med länk intill prognosen, som Open-Meteo (CC BY 4.0)
  kräver, och i sidfoten som förut.

**Pistmaskinen beskrivs utan avstånd** (3 december). Förut stod det "Den
är 2,1 km från starten", och under premiären läste en kollega det som att
maskinen var 2,1 km från spåret. I gatan, där spåret går åt båda hållen,
kunde siffran dessutom hoppa över en kilometer när läget bytte ben. Nu
står det "Den syns på kartan och i höjdprofilen. Ge den plats när den
kommer." Snökoll skickar inte heller längre ett läge som är osäkrare än
±5 m, och håller sig till rätt ben (`docs/rtk-livematning.md`).

Sidan läser `/publikt` med en enda öppen läsning (`EventSource` mot
databasens REST-adress): först kommer allt, sedan bara det som ändras. Ingen
inloggning, ingen nyckel, inget Firebase-bibliotek, och sidan skriver
ingenting. Läsningen stängs när sidan inte syns. Det enda undantaget är
notiserna: slår en besökare på dem sparas telefonens notisadress (se
"Notiser").

## Spårat, mot hela anläggningen

Utlagt 1 december 21:44 efter Kristians ja, kontrollerat utifrån på båda
adresserna: filerna är samma som i repot, sidan säger "Inget är spårat just
nu" mot den tomma publika delen, och Snökoll är orörd.

Vid den kontrollen var kartan för långt utzoomad: sidan hade öppnats i en
ruta som bytte storlek efteråt, och kartan passades bara in efter spåret
när den skapades. Nu passas den in igen när rutan ändrar storlek, tills
besökaren själv flyttat kartan. Rättningen lades ut 21:47 efter Kristians
ja, och i samma ruta där kartan var för långt utzoomad visar den nu hela
spåret.

Kristian, 1 december: vid premiären är kanske en kilometer spårad, och
sedan mer för varje kallperiod. Sidan ska visa det som går att åka på utan
att gömma resten av anläggningen. Pistningen redovisas inte för gästerna,
bara spårningen: rutan "Senast pistat" är borttagen.

- **På kartan** är hela anläggningen grå, och det som är spårat ritas blått
  och tjockt ovanpå. Förklaringen står under kartan.
- **I siffrorna** står "Spårat nu": "0,9 av 2,3 km", "Hela varvet" eller
  "Inget än".
- **Under profilen** går ett blått streck där det är spårat.
- **Rubriken** säger hur mycket som är spårat. **Är inget spårat står det
  "Inget är spårat just nu"**, vad klockan än är: före premiären ska sidan
  inte säga att spåret är öppet. Är hela spåret stängt står stängningen
  före det (se "Öppettider och stängningar").
- **Åkaren** följer hela varvet, så den visas bara när hela varvet är spårat.

**Bara den senaste omgången står som spårad** (16 december, Kristian:
"det som inte körs skall inte vara markerat … om ett nytt pass körts").
Varvet spåras alltid helt, så det som inte kördes i det senaste passet är
inte spårat längre. En omgång är det som gjordes inom sex timmar före den
senaste sträckan (`OMGANG_MS`), samma som rutan "Senast spårat", och
raden överst och rutan säger därför samma längd. Förut räknades varje
sträcka i sju dygn: 15 december spårades brunn 4–7, men varvet från
11 december stod kvar, och raden överst sa 0,9 km när rutan sa 0,5. Ett
kort pass som bara rättar till en bit gör nu resten grått: skriv då in
resten i Snökoll ("Samma som sist" eller från brunn till brunn).
Utlagt 16 december runt 07:55 (Kristians ja), kontrollerat utifrån:
samma filer som i arbetskopian på båda adresserna, och sidan sa "0,5 av
2,3 km är spårat" överst, som i rutan, utan fel i konsolen.

Efter **sju dygn** utan spårning (`SPARAT_MAX_MS`) vet sidan inte längre,
och allt blir grått. Det är en gissning om hur länge ett spår håller: vid
töväder ligger det kvar som spårat fast det är borta, och i kyla faller
det bort fast det ligger kvar. Sidan vet bara det förarvyn skrivit.

**Två vägar in.** Det som är spårat kommer antingen ur ett pass som körs
med förarvyn igång och uppdraget Spåra, eller skrivs in för hand i
Snökoll: vyn Pist, rutan **Skriv in en spårning** (byggd 1 december,
utlagd 22:26 samma kväll, kontrollerad utifrån, inte provad inloggad). Där
väljer den som får mäta "Hela varvet" eller från en brunn till en annan,
och när det var klart. Sedan 5 december finns också **"Samma som sist"**
(Kristian: de spårade samma spår som förra gången men startade inte
passet). Det tar sträckorna i den senaste omgången som står som spårad:
den senaste spårade sträckan och allt som spårades inom sex timmar före
den (`pubSenast`, `PUB_OMGANG_MS`, samma omgång som gästsidans "hela
varvet / x km"). Pistning räknas inte. Tiden står på nu och ändras om det
gjordes tidigare, som i Damm-koll. Reglerna är desamma som för passen: bara den som
får mäta skriver, och en tid kan bara gå framåt.

- "Från brunn 4 till brunn 9" är gatan mellan brunnarna, **åt båda hållen**.
  Varje brunn läggs på vart håll för sig, eftersom de två hållen inte är
  lika långa och inte alltid ligger mitt emot varandra.
- Brunn 1 ligger i vändslingan i söder: väljs den följer slingan med.
  Brunn 17–19 ligger i öglan i norr: väljs någon av dem följer hela öglan
  med, från brunn 16.
- Det senaste gäller. En sträcka som redan har en nyare tid rörs inte, och
  rutan säger hur många det var.
- Två tryck, och frågan gäller det som står i fälten just då.
- **En felskriven spårning går inte att ta bort sträcka för sträcka.** En
  administratör kan ta bort allt som står som spårat (knappen längst ner i
  rutan), och sedan skrivs det rätta in igen.

Det finns fortfarande inget sätt att säga att spåret är stängt, annat än
ett meddelande på anslagstavlan.

## På hemskärmen

Kristian, 1 december: fungerar sidan bra vill man titta in ofta, och då
ska den gå att lägga på telefonen som en app. Länken i ett Facebookinlägg
såg han samma kväll fungera, med bilden och rubriken.

- `publik/manifest.json` ger namnet ("Sparbanksspåret", under ikonen
  "Skidspår"), att sidan öppnas utan webbläsarens ram, och ikonerna.
- Ikonen är en tecknad längdåkare över ett spår, i samma blå som bilden
  för länken. Den ritas av `node test/ikoner.mjs`, i fyra storlekar.
  **Byts utseendet måste filerna byta namn**, annars ligger den gamla
  bilden kvar i telefonerna.
- **Ingen service worker som sparar sidan.** En sparad sida kunde visa
  gamla uppgifter som färska, och sidan visar ändå inget utan nät. Android
  och iPhone låter sidan läggas på hemskärmen ändå. Sedan 5 december finns
  `sw.js`, men bara för notiserna: den har ingen `fetch`-hanterare och
  sparar ingenting, och ett prov vakar över det.
- Sidfoten säger hur man gör: Lägg till på hemskärmen (iPhone, under Dela)
  eller Installera app (Android, i webbläsarens meny).

Utlagt 1 december 22:04. Inte provat på en telefon.

## Anslagstavlan

Byggd 1 december efter Kristians "Ja, bygg", och utlagd 22:02–22:04 efter
hans ja: reglerna först, sedan appen, sedan den publika sidan.
Kontrollerat utifrån: tavlan går att läsa men inte skriva eller ta bort i
utan inloggning, alla andra grenar ger 401 som förut, bryggan skrev
vidare, Snökoll och den publika sidan är samma filer som i repot på alla
adresserna, och den publika sidan öppnas utan fel i konsolen. **Kristian
satte upp de två första meddelandena samma kväll** (22:08 och 22:11:
säsongsöppningen torsdag 06:00, och kaffe och lussekatt i värmestugan
18–20), och de står i den publika delen. Rutan fick först inte plats på
bredden i mobilen: listan bröt inte rad, och ett långt meddelande tryckte ut
hela Pist-vyn. Det rättades och lades ut 22:50, och Kristian såg sedan att
vyn ser bra ut igen. Korta meddelanden från
snögruppen visas överst på sidan, under rubriken "Från snögruppen", från
den tid de börjar gälla tills de tas ned. Sedan försvinner de av sig
själva: sidan ritar om tavlan varje halvminut.

- De skrivs i Snökoll, vyn Pist, rutan **Anslagstavlan**, som bara
  administratörer ser: meddelande (högst 240 tecken), "Visas från" (tomt
  betyder nu) och "Tas ned". Listan under visar vad som visas nu, vad som
  kommer och vad som tagits ned, med Ändra och Ta bort.
- Kortet "Det allmänheten ser" visar de meddelanden som gäller just nu,
  för alla medlemmar.
- Texten visas som text, aldrig som kod, både på sidan och i Snökoll.
  Radbrytningar behålls.
- **Det som skrivs kan vem som helst läsa**, också innan det börjar visas
  och efter att det tagits ned (det ligger kvar i databasen tills någon
  tar bort det). Skriv inga telefonnummer eller namn som inte ska vara
  offentliga.

Tavlan säger inte att spåret är öppet eller stängt: rubriken om läget
kommer fortfarande bara ur vad som är spårat.

## Notiser

Byggt 5 december efter Kristians önskan: en notis när det är nyspårat, med
vädret till nästa morgon, och en när ett meddelande sätts upp på
anslagstavlan. Kristians val samma dag:

- **Nyspårat, inte pistat.** Pistningen redovisas inte för gästerna.
- **Direkt när omgången är klar**, med prognosen för kl 06 nästa morgon
  (före kl 06 gäller det samma morgon). Klar betyder: ingen ny sträcka
  spårad på en halvtimme, och ingen maskin hörd med uppdraget Spåra den
  senaste halvtimmen. En omgång är, som på sidan, sträckorna inom sex
  timmar före den senaste. En spårning som blev klar för mer än tre
  timmar sedan ger ingen notis: skrivs gårdagskvällens spårning in i
  morse är den inga nyheter.
- **Stängningar av spåret** (13 december, förslag 9; utlagt samma dag,
  och den första notisen gick till 11 telefoner 13:53): en notis när en stängning börjar, aldrig när den läggs in.
  Igen om öppningstiden ändras medan det är stängt, och när spåret öppnas
  i förtid. En stängning som slutar när den skulle ger ingen notis, och
  inte heller en som bara ligger utanför de ordinarie öppettiderna
  (pistning på kvällen) eller en där administratören bockat ur valet.
  Texten är appens egen mening, samma som på sidan, med den egna raden
  efter. Notisen om nyspårat säger stängningen i stället för vädret när
  hela spåret är stängt nu eller den morgon vädret gäller.
- **Anslagstavlan: när meddelandet börjar visas** ("Visas från"), en gång.
  En ändrad text ger ingen ny notis, och ett meddelande som redan visats
  längre än två timmar när vakten ser det första gången ger ingen notis.
- **Prenumerationen bor hos oss** (inte hos någon notistjänst): telefonen
  loggar in anonymt i Firebase och sparar sin notisadress under
  `/publikNotis/{anonymt id}`. Ingen e-post, inget namn.

Så går det till:

1. Rutan "Notiser" på sidan (`notis.js`) frågar telefonen om lov, startar
   `sw.js`, får en notisadress från telefonens notistjänst (Google, Mozilla,
   Apple eller Microsoft) och sparar den med en anonym inloggning. Id:t
   och inloggningen ligger i telefonen (`skidsparNotis`), så att samma
   telefon kan stänga av igen.
2. Reglerna låter en anonym telefon skriva och ta bort **bara sin egen**
   adress, och bara en adress hos de fyra notistjänsterna (annars kunde
   någon få vakten att anropa vilken adress som helst). Ingen kan läsa
   adresserna utom vakten. En anonym telefon når inget annat i databasen,
   utom det `/publikt` som alla redan kan läsa.
3. Molnfunktionen **`gastvakt`** (`functions/gast.js`, kopplad i
   `functions/index.js`) körs var femte minut, skild från larmvakten. Den
   läser `/publikt`, sitt eget läge i `/gastlage` (som ingen annan kan läsa)
   och adresserna, och skickar notisen med Web Push direkt till
   notistjänsterna, signerad med sidans nyckelpar (VAPID). Läget och kön
   sparas i samma skrivning, och kön töms först när någon fått notisen,
   som i larmvakten. En adress som notistjänsten säger inte finns längre
   tas bort.
4. `sw.js` visar notisen, och ett tryck öppnar sidan.
5. **Att öppna sidan stänger notiserna som syns** (23 december,
   `stangNotiser` i `notis.js`). På Android följer bollen med siffran på
   ikonen de notiser som ligger kvar i telefonens lista, så den stod kvar
   när gästen öppnade sidan från ikonen i stället för att trycka på
   notisen (Kristian). Nu stängs sidans egna notiser när sidan öppnas och
   när den kommer fram på skärmen igen (`pageshow`, `visibilitychange`),
   och brickan nollas med `navigator.clearAppBadge` där den finns
   (iPhone). Ingen bekräftelse behövs. Varje adress har sin egen service
   worker, så Snökolls notiser rörs aldrig, och
   `skidspar.pettersson.app` och `karta.sparbankssparet.se` stänger bara
   var sina. Snökoll gör detsamma, men först efter inloggningen.
6. **Den lilla notisikonen** (`badge`) är `skidakare-notis-96.png`
   (23 december): åkaren i vitt på genomskinlig botten. Android ritar
   ikonen i statusraden och på notisen bara ur det som inte är
   genomskinligt, så sidans vanliga ikon, med blå botten, blev en vit
   fyrkant. Den ritas av `test/ikoner.mjs` med de andra, och ett prov
   kräver att den är genomskinlig i hörnen. Den stora ikonen på notisen
   är fortfarande `skidakare-192.png`.

Vädret hämtas från Open-Meteo för samma punkt som sidans väder, och kan det
inte hämtas går notisen ändå, utan väder. Exempel:

> **Nyspårat i Sparbanksspåret**
> Hela varvet är spårat, 2,3 km. I morgon kl 06: −6 °C, svag vind 3 m/s,
> snöfall.

**På iPhone** går notiser bara när sidan ligger på hemskärmen; rutan säger
det. I `?demo` slås inga notiser på.

Nyckelparet: den öppna halvan står i `notis.js` och `index.js` (ett prov
håller dem lika). **Den hemliga halvan finns bara som hemlighet i Firebase**
(`GAST_VAPID_PRIVAT`), aldrig i repot. Byts nyckelparet slutar alla
prenumerationer att fungera, och gästerna får slå på notiserna igen.

Att utläggningen kräver, i den här ordningen (varje steg efter Kristians
ja):

1. Firebase-konsolen → Authentication → Sign-in method → **Anonymous** på.
   Det påverkar inte Snökoll: reglerna där kräver Google-inloggning.
2. Google Cloud → API-nyckeln → webbplatslistan: lägg till
   `https://skidspar.pettersson.app/*` och
   `https://skidspar-lidkoping.web.app/*` (den anonyma inloggningen går
   genom samma nyckel).
3. Hemligheten: `firebase functions:secrets:set GAST_VAPID_PRIVAT
   --data-file <filen>`, och sedan tas filen bort.
4. `firebase deploy --only database` (reglerna), sedan
   `firebase deploy --only functions`, sedan
   `firebase deploy --only hosting --config firebase.publik.json`.

**Läget 5 december:** steg 3 och 4 utom sidan är gjorda, 09:49–09:53
efter Kristians ja. Kontrollerat utifrån: `/publikNotis` och `/gastlage`
ger 401 utan inloggning (läsa och skriva), `/publikt` går att läsa som
förut, bryggan skrev vidare, och `gastvakt` körde första gången 09:59
utan fel (inget att skicka). Kristian gjorde sedan steg 1 och 2, och
sidan lades ut 14:20. Kontrollerat utifrån: API-nyckeln
släpper in båda skidspar-adresserna men inte andra (en ofarlig fråga,
`accounts:lookup` med sidans `Referer`, svarar `INVALID_ID_TOKEN` och
inte "Permission denied on the service"), sidans filer är desamma som i
repot på båda adresserna, spärrlistan står i svaret, sidan öppnas utan
fel i konsolen, och Snökoll är orörd. Kristian slog samma eftermiddag på
notiserna på en Android och en iPhone (på hemskärmen): det fungerade, och
två adresser står i `/publikNotis`. **Inte sett än: en notis från
vakten** (ett nytt meddelande på anslagstavlan, eller en spårning).

Risk: anonyma konton kan skapas av vem som helst, så någon kan fylla
`/publikNotis` med adresser. Varje adress måste vara hos en riktig
notistjänst, och felaktiga tas bort vid första sändningen; det värsta är
att vakten tar längre tid. Missbrukas det stängs den anonyma inloggningen
av, och då slutar bara gästernas notiser att gå att slå på.

## Öppettider och stängningar

Utlagt 13 december 13:27, efter reglerna och Snökoll (förslag 9,
`docs/forslag-oppettider.md`; etapp 4 av bygget), kontrollerat utifrån:
samma filer som i repot på båda adresserna, och sidan visade "Öppet till
22" utan fel i konsolen. Förut var öppettiden ett
fast tal i sidans kod (`OPPET`, 06–22). Nu läser sidan de ordinarie tiderna
och stängningarna ur `/publikt/oppet`, där en administratör skriver dem i
Snökoll, och räknar fram läget med samma räkning som Snökoll
(`publik/oppet.js`, en kopia av `functions/oppet.js`; ett prov håller
kopiorna lika, tecken för tecken). Raden gästen ser är därför ord för ord
den som administratören såg innan stängningen sparades.

- **Raden om läget står först på sidan**, före meddelandena från
  snögruppen (förut stod meddelandena först). Den har en prick i färg:
  grön för öppet, gul när spåret stänger i dag, grön och gul när delar är
  stängda, röd när hela spåret är stängt, grå för natt och säsongens slut,
  och streckad när läget inte är känt.
- **Ordningen i raden** (`lageText` i `rakna.js`): en stängning av hela
  spåret står först, före pistmaskinen och före "Inget är spårat just nu"
  (de står då på en rad under). Är spåret öppet går pistmaskinen först,
  som förut ("Ge den plats när den kommer"), och det räkningen säger om en
  stängning som kommer eller gäller delar av spåret står på raden under.
- **Under raden**: raden administratören själv skrev till stängningen, och
  "Ordinarie öppettider 06–22, alla dagar." (inte när säsongen är slut).
- **Finns inget under `/publikt/oppet` gäller 06–22** och ingenting är
  stängt. Det som inte går att tolka hoppas över: en trasig rad blir
  aldrig en stängning.
- **Går den publika delen inte att läsa står det "Okänt just nu"**, aldrig
  "Öppet": sidan vet då varken om spåret är stängt eller om maskinen är
  ute. Innan första svaret har kommit står det "Hämtar läget …". Också när
  kontakten tappas efter att något lästs blir det "Okänt": en stängning
  kan ha lagts in sedan dess.
- **Rutan Öppet** bland siffrorna visar de ordinarie tiderna, "Stängt"
  medan hela spåret är stängt och "Okänt" när läget inte är känt.
- **Åkaren** visas inte när hela spåret är stängt eller läget är okänt. Är
  bara delar stängda räknas spåret som öppet.
- **Skidvädret** följer stängningarna av hela spåret: timmarna tonas ned
  och märks "Stängt" (en vanlig natt "Stängt 22–06"), meningarna gäller
  bara öppna timmar, och bästa stunden hamnar aldrig i en stängd timme. En
  timme räknas som öppen bara om spåret är öppet hela timmen. Har den
  publika delen aldrig gått att läsa räknar skidvädret med 06–22; raden
  överst säger då "Okänt".
- **Allt sätts som text** (`textContent`): den egna raden har en människa
  skrivit, och den får aldrig bli kod. Rutan Öppet skrivs som HTML men
  bara med det räkningen ger (siffror, kolon och streck, eller ett fast
  ord).
- **`?demo`** har en knapp för varje läge: Stänger i kväll, Stängt, Stängt
  tills vidare, Delar stängda och Säsongen slut. Knapparna låtsas att
  klockan är tolv (elva på kvällen för Natt), så att raden blir densamma
  när som helst på dygnet.

Sidan får bara läggas ut efter reglerna för `/publikt/oppet`, och helst
tillsammans med Snökoll (etapp 3): annars finns inget sätt att lägga in en
stängning. Läggs sidan ut först händer inget farligt: grenen saknas, och
sidan visar 06–22 som förut.

Inte gjort: notisen när spåret stängs och påminnelsen till
administratörerna (etapp 5).

## Gamla värden får aldrig se färska ut

- Maskinens ställe heter "sågs senast" efter en minut och visas inte efter
  en halvtimme.
- Går den publika delen inte att läsa säger raden överst "Okänt just nu",
  inte "Öppet", och rutan Öppet säger "Okänt".
- Går databasen inte att läsa står det **"Okänt"** i rutorna, inte "Inget
  registrerat". Tappas kontakten efter att något lästs sägs det under
  rutorna att uppgifterna kan vara gamla.
- Senast spårat säger hur mycket av varvet som gjordes ("Hela varvet"
  eller "0,6 av 2,3 km"), varnar efter två dygn och visar ingen tid efter en
  vecka.
- Snötemperaturen visas bara om den är mätt senaste dygnet.
- Tiderna i databasen är dess egen klocka. Går besökarens klocka efter
  godtas upp till fem minuter (`KLOCKFEL_MS`).
- Åkaren på kartan är en illustration, och sidan säger det.

`?demo` i adressen visar påhittade värden, märkta "Exempeldata", med
knapparna från förslaget. Då läses inte databasen.

## Att lägga ut den

Webbplatsen skapades 1 december med
`firebase hosting:sites:create skidspar-lidkoping --project snoprognos`
(id:t går inte att byta), och id:t står i `firebase.publik.json` ("site").
**Utan den raden hamnar utläggningen på Snökolls webbplats och skriver över
den.** Ett prov vakar över att den står kvar.

En ny utgåva läggs ut så här, från repots rot, efter proven:

    firebase deploy --only hosting --config firebase.publik.json

Kontrollerat utifrån efter den första utläggningen: alla fem filerna är
samma som i repot, säkerhetshuvudena finns, ingenting annat ur repot går
att hämta där, kartan och läsningen av den publika delen fungerar utan fel
i konsolen, och Snökoll är orörd (samma sida som lades ut 17:40).

Två saker till hör till utläggningen, och båda är gjorda:

- **Den egna adressen** (Kristian, 1 december): i Firebase-konsolen, Hosting
  → webbplatsen `skidspar-lidkoping` → Add custom domain →
  `skidspar.pettersson.app`. Hos Cloudflare en CNAME `skidspar` →
  `skidspar-lidkoping.web.app`, **grått moln**, som för `snow`.
  Inloggningens fyra ställen behövs inte: sidan loggar inte in.
  Certifikatet tog drygt en halvtimme.
- **Länkens bild i Facebook**: `publik/delning.png` (slingan och
  höjdprofilen), ritad av `node test/delningsbild.mjs`. Adressen står hel
  i `og:url` och `og:image`. Har Facebook hunnit spara en äldre bild går
  den att hämta om i Facebooks "Sharing Debugger".

När klubbens webbfolk är med kan de länka hit, eller peka en adress under
klubbens domän mot samma webbplats. Båda adresserna kan gälla samtidigt.

## Sökmotorer

Sökmotorer får hitta sidan (Kristian, 2 december). Till dess stod `noindex`
både i sidan och i `firebase.publik.json`; ett prov i `test/sw.test.mjs`
vakar över att det inte kommer tillbaka av misstag. Utlagt 2 december 06:20
och kontrollerat utifrån på båda adresserna: ingen spärr i sidan eller i
svaret, `robots.txt` svarar, och Snökoll var orörd.

- Rubriken och beskrivningen i sidans huvud är det en sökträff visar. De
  säger vad sidan är och var spåret ligger.
- `publik/robots.txt` håller exempelläget `?demo` utanför: påhittade
  uppgifter ska inte gå att söka fram.
- `canonical` pekar på `skidspar.pettersson.app`, så att
  `skidspar-lidkoping.web.app` inte blir en egen träff.
- Det tar dagar till veckor innan en sökmotor visar sidan. Den är inte
  anmäld till Google Search Console; det kan Kristian göra om det går för
  långsamt.
- **Flyttar sidan till klubbens webb** ska den gamla adressen peka vidare en
  tid, annars leder sökträffarna fel.

## Säkerhetsläget (genomgång 2 december)

Kontrollerat utifrån och i koden, på Kristians fråga:

- Utan inloggning går bara `/publikt` att läsa i databasen. Allt annat,
  också reglerna, svarar nej. Att skriva utan inloggning provades utifrån
  1 december och har prov mot emulatorn; det provades inte om 2 december.
- Sidan tar inte emot något från besökaren: ingen inloggning, inga
  formulär, inga kakor, inget sparas i telefonen. (Undantaget sedan
  5 december, inte utlagt: den som slår på notiser sparar sin notisadress
  under ett anonymt id, se "Notiser".)
- Text ur databasen (anslagstavlan) sätts in som text. Det sidan bygger som
  HTML är dess egna tal och fasta ord.
- http skickas vidare till https, inga filer utanför `publik/` ligger ute,
  och mappen innehåller inga nycklar. `/__/firebase/init.json` visar
  projektets webbnyckel, som Firebase gör på varje webbplats; det är samma
  nyckel som står i Snökolls sida, och den ger ingen åtkomst i sig.
- Värsta fallet: ett konto som får mäta kapas, och någon markerar sträckor
  som spårade eller anger en snötemperatur. Ett kapat administratörskonto
  kan sätta upp falska meddelanden, och kommer också åt Snökoll.

Skärpt samma dag (Kristian sa ja), utlagt 2 december 06:39 och kontrollerat
utifrån på båda adresserna: filerna är de i repot, biblioteket har rätt
kontrollsumma, spärrlistan står i svaret, och Snökoll var orörd. Den riktiga
sidan öppnad i en webbläsare efteråt: kartan laddas, databasen läses, och
konsolen har inga fel.

- **Kartbiblioteket ligger hos oss**, i `publik/maplibre-gl-4.7.1.min.js`
  och `.css`, med licensen i `maplibre-LICENSE.txt`. Förut hämtades det
  från cdnjs, och sidan tillät skript från hela cdnjs: en känd väg runt
  spärrlistan om någon hittar ett sätt att föra in HTML (inget sådant sätt
  hittades). Nu får bara sidans egna skript köras (`script-src 'self'`).
  Filerna är byte för byte de som cdnjs lämnar ut; sidan kontrollerar dem
  mot samma kontrollsummor som förut, och ett prov har summorna inskrivna.
  **Git får inte göra om radsluten i dem** (`.gitattributes`, `-text`):
  då stämmer inte summan och kartan laddas inte. En ny version av
  biblioteket hämtas från cdnjs, kontrolleras mot deras summa och får ett
  nytt filnamn.
- **Spärrlistan (CSP) står i serverns svar** (`firebase.publik.json`), inte
  bara i sidan. Den i sidan finns kvar för lokalt prov. Ett prov håller dem
  lika; ändra alltid båda.

Kvar, inte gjort:

- Det bara Kristian ser: tvåstegsinloggning på Google-kontot, Cloudflare och
  GitHub; att budgetlarmet finns; att webbnyckeln bara får användas för de
  tjänster appen behöver.
- **Tas webbplatsen bort i Firebase ska CNAME-raden hos Cloudflare bort
  samtidigt**, annars kan någon annan ta över adressen.

## Att bestämma (Kristian)

- **Avsändaren.** Rubriken säger "Lidköpings VSK · Sparbanksspåret" och
  sidfoten "Sidan sköts av snögruppen".
- **Flygbilden** är borttagen: Esris villkor för en publik sida är inte
  kontrollerade.
- **Om sidan ska få bäddas in** på klubbens sida. Nu tillåts bara den egna
  adressen (`frame-ancestors 'self'` i `firebase.publik.json`).
- **Vilken snötemperatur som visas** när flera finns: nu den senast mätta.
- **Hur länge en spårning gäller.** Nu sju dygn, och bara den senaste
  omgången (16 december).
- **Vem som får skriva på anslagstavlan.** Nu administratörer.

## Inte provat

Sidan är provad lokalt med inmatade händelser, och utlagd mot den riktiga
publika delen på den egna adressen. Kristian har sett länken i ett privat
Facebookinlägg (bilden och rubriken kom med) och satt upp två meddelanden
på anslagstavlan.

Inte provat: att öppna sidan i Facebooks inbyggda webbläsare, att lägga den
på hemskärmen på en telefon, och allt som kräver ett riktigt pass:
maskinens sträcka, det spårade på kartan och en spårning inskriven för hand.
Notiserna är provade på datorn (vakten, reglerna i emulatorn, rutan och
`sw.js` med en låtsaswebbläsare, och rutan i telefonbredd) men inte mot
riktiga notistjänster eller på en telefon.

Öppettiderna och stängningarna (13 december) är provade med prov, också
baklänges, och i förhandsvisningen i telefonbredderna i `?demo`. Utan
`?demo` läste den lokala sidan den riktiga publika delen, där grenen
`oppet` inte finns än, och visade "Öppet till 22". Inte provat: en riktig
stängning hela vägen från Snökoll till sidan (grenen `oppet` var tom när
sidan lades ut), och ingenting på en telefon.
