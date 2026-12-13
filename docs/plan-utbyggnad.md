# Snökolls utbyggnad: förarpanel, startmeny, roller, mobilnummer och bemanning

Planen togs fram 8 december 2026, och besluten i den är Kristians från samma
dag. Den beskriver vad Snökoll ska bli när appen öppnas för fler än
snögruppen: förarna får en egen panel, appen får en startmeny, volontärer
kan släppas in, man kan logga in med Facebook, och den som vill kan lämna
sitt mobilnummer.

Dokumentet har två delar. **Del A** är planen: vad som ska göras, varför och
i vilken ordning. **Del B** är kontraktet: datamodellen, reglerna,
molnfunktionerna och vyerna så som de ska byggas, så noga att regler och app
kan byggas var för sig och ändå passa ihop.

Bygget av steg 1–6 påbörjades natten 8–9 december 2026. **Vad som faktiskt är
byggt, provat och utlagt står i `CLAUDE.md`, under "Läget"**, inte här.
Hör ihop med [`anvandarhantering.md`](anvandarhantering.md),
[`forslag-forarvy.md`](forslag-forarvy.md),
[`rtk-livematning.md`](rtk-livematning.md),
[`rtk-datamodell.md`](rtk-datamodell.md) och
[`meta-app-facebook.md`](meta-app-facebook.md).

---

# Del A — Planen

## 1. Det här ska bli, i korthet

| Steg | Vad | Rör |
|---|---|---|
| 1 | **Förarpanelen** som provvy bredvid gamla Pist. Förarna provar och tycker till | bara appen |
| 1b | Vid sidan om, när basen står på plats: fast läge i basen, validering hos onocoy, kontrollpunkter, rättning. Då visar panelen djupet medan man kör | basen, pucken, Kristians beslut |
| 2 | **Startmenyn.** Pist-vyns hög delas upp, och panelen hamnar under Pistmaskin | bara appen |
| 3 | **Integritetstexten** som öppen sida, och **Min profil** (se och ta bort sina uppgifter) | appen |
| 4 | **Sök behörighet**, med notis till administratörerna | regler, en liten molnfunktion, appen |
| 5 | **Volontärer och Facebook-inloggning** | regler, Meta-appen, appen |
| 6 | **Mobilnummer** | regler, appen |
| 7 | **Bemanning**, när Kristian beskrivit funktionen | regler, appen |
| 8 | **Kanonplanen** (förslag 7) under Snöplanering, när snödjupet mäts live | appen |

Steg 3 måste komma före 5 och 6: Meta kräver en öppen integritetstext innan
Facebook-inloggningen får slås på, och inga mobilnummer ska samlas in innan
texten finns. Steg 1 och 2 är oberoende av resten.

För varje steg gäller: proven först, reglerna läggs ut före appen, och
ingenting läggs ut utan Kristians ja. Den skarpa appen ska fungera hela
vägen.

### Intrycket

Kristian, 8 december: appen ska behålla det proffsiga intrycket och vara lätt
att förstå. Behövs det mycket förklaring läggs den bakom ett litet
frågetecken där man kan behöva hjälp, så att vyerna inte blir grötiga.

- Nya vyer ska gå att förstå utan att läsa. Inga nya textblock i vyerna.
- Förklaringar läggs bakom en liten **?**-knapp som öppnar en hjälpruta: ett
  gemensamt mönster, en funktion, samma utseende överallt.
- Samma färger, typsnitt, kort och knappar som appen redan har. Det enda nya
  formspråket är förarpanelens, som följer förslag 6.

---

## 2. Förarpanelen

### Utgångsläget

Vyn Pist gör redan hela mätjobbet, och det är provat med den riktiga pucken
(utom RTK-fix): pucken över Bluetooth, passet, kön i telefonen, djupet under
maskinen, spärrarna (60 m från spårlinjen, ±5 m i sidled, benet i gatan),
barmarken med framräknad mark, ytan mellan dragen, det publika, och reglerna
för `/pist` och `/publikt`.

Förslag 6 (`forslag/pist-panel.html`) bidrar med utseendet och räkningen runt
det: kartan som fyller skärmen med rutor per kvadratmeter, mätaren, profilen,
uppdragsknapparna, lampan, väderarket, tipset vid schaktning och valet av
lägeskälla. Allt som rör sig i förslaget är påhittat.

### Beslutet

**Panelen byggs in i Snökoll som en provvy bredvid den gamla Pist-vyn.**
Mätmotorn rörs inte (`pistStarta`, `pistStoppa`, `pistTick`, kön och
sändningarna): det som skickas till databasen är detsamma som i dag. Då
behövs inga nya regler och ingen ny molnfunktion — bara en utläggning av
appen. Gamla Pist ligger kvar hela säsongen som reserv och för efterarbetet.

- **Stående mobil först.** Liggande och platta ska inte gå sönder; platta
  kanske senare.
- **Uppdragsknapparna startar passet.** Byte av uppdrag avslutar passet och
  startar ett nytt: man stannar, fäller ner spårsläden och trycker Spåra. Det
  löser också det som hände 6 december, då Spåra stod på hela kvällen fast
  det mesta var schaktning. Stoppa och byta kräver två tryck.
- **Kartan** visar rutor per kvadratmeter ur `pist/yta` minus barmarken,
  hämtat en gång när vyn öppnas, **med det framräknade mellan dragen**
  (`snoFyll`). Gamla rutor är nedtonade, och passets egna mätningar ligger
  ovanpå. **Mätaren visar bara det pucken mäter just då.**
- **Markera-knappen är gömd** i första provet. Delade markeringar kräver en
  ny gren med regler och prov, och tas som ett eget steg.
- **Telefonens GPS är reserv**, bara när pucken är tyst under ett pass.
  Telefonens läge skickas aldrig, så det kräver inga regler.
- **Utanför 60 m från spåret** visas läget på den egna skärmen med texten
  "inte vid spåret". Inget skickas och inga rutor sparas, som i dag.
- **Utan RTK-fix** säger mätaren "inget djup mäts". Kartan, profilen och
  tipset visar det som mätts förut.
- **Tipset vid schaktning** räknas på riktig yta, men gränserna (spill, fyra
  femtedelar, 40 eller 70 cm) är gissningar och aldrig körda på uppmätt snö.

Panelen ligger under Pistmaskin i startmenyn (9 december; "Förarpanel
(prov)" i raden och i sidomenyn) och går att välja som startvy per telefon.
De stora knapparna överst på Översikt och i gamla Pist, som fanns under
det första provet, är borta.

Zoomknapparna räknas sedan 9 december i brunnar ("1" en brunn fram, "3"
tre), inte i fasta meter, och utan läge lyser "Hela" med valet inringat.
Utlagt 08:27 och provat av Kristian i `?demo`. Se
`docs/forslag-forarvy.md`, "Zoomknapparna räknas i brunnar".

### Utan basen fungerar det mesta ändå

Pucken ger ett läge på några decimeter i sidled utan korrektioner
(premiären 2 december: ±0,2 m). Panelen visar då var maskinen är, kartan
med det snödjup som redan är mätt, profilen och tipset. Det som saknas utan
RTK-fix är djupet *medan man kör*: det syns dagen efter, när passet
efterberäknats. Förarna kan alltså prova orienteringen och knapparna direkt,
och livedjupet när basen går.

### Prova utan att störa den skarpa appen

1. Hemma: `?demo` med låtsaspucken, och gärna en uppspelning av ett riktigt
   pass ur en .pos-fil som användaren själv väljer. Filen får aldrig in i
   repot.
2. Alla prov som vanligt, och mätt i telefonbredd.
3. Utläggning av bara appen på Kristians ja. Går något fel går den förra
   utgåvan att ta tillbaka i Firebase-konsolen (Hosting → tidigare utgåvor).
4. Först Kristians egen telefon längs spåret (bil, fyrhjuling), sedan
   telefonen i maskinen.

Förhandslänken för förslagen duger inte för riktig data: inloggningen
fungerar inte där, och länken löper ut. En egen sida under `app/` är också
fel väg (delad lagring och service worker var skälet att förslagen flyttades
ut 28 november).

### Öppet kring mätningen

- **Basen** mäter om sitt läge vid varje start (upp till ett par meter
  mellan starterna). Den måste få ett fast läge, räknat mot Swepos som
  barmarken och i samma ram som valet hos onocoy (ETRS89). Före det är inga
  kontrollpunkter värda att mäta. **Kristian för in det fasta läget.**
- **onocoy validerar stationen där den står**, så den valideras om i
  Lidköping.
- **Kontrollpunkterna** (Mätprov, 3–5 av varje sort) och rättningen (`dh`,
  `dn`, `de`), som Kristian bestämmer. Ingen rättning läggs på av sig själv.
- **RTK-fix och riktiga rutor i realtid är aldrig provade.** Allt uppmätt
  till och med 8 december är efterberäknat.
- **Spärren 60 m:** om garaget och snöupplaget ligger utanför är inte
  kontrollerat.
- **Fräsens bredd och puckens läge i sidled** mäter Kristian. Antennhöjden
  är 2,59 m, pucken sitter över höger band, och det finns ingen
  lutningsgivare.
- **Puckens batteri**, och om den loggar rådata, syns bara på puckens skärm.
- **Telefonens GPS i hytten** är inte mätt.

---

## 3. Startmenyn

### Varför

Appen har vuxit till fjorton vyer. Telefonens rad längst ner rymmer sex;
resten nås via Översikt eller Vatten. Vyn Pist är i sig en hög: mätningen,
Var du är, Det allmänheten ser, Skriv in en spårning, Snötemperatur,
Efterberäknat pass, Den här telefonen, Anslagstavlan och maskinens
inställningar. När volontärer och förare kommer in behöver var och en hitta
sitt utan att leta.

### Så blir den

**Appen öppnas med kartan, och menyn ligger över kartans nederkant.** Inget
ska behöva rullas i 320–412 punkters bredd.

```
┌────────────────────────────────────┐
│ Läget nu: Kör · 6 av 8 går          │  en rad, går att trycka på
│ ⚠ 1 larm · Kanon 5 har stannat      │  syns bara när det finns larm
│                                    │
│            (kartan)                │
│                                    │
├──────────────────┬─────────────────┤
│  SNÖSYSTEM       │  PISTMASKIN      │
├──────────────────┼─────────────────┤
│  SNÖPLANERING    │  BEMANNING       │
├──────────────────┴─────────────────┤
│  Admin (bara administratörer)       │
│  Min profil                         │
└────────────────────────────────────┘
```

Tre tankar bakom uppdelningen:

1. **Larm hör inte hemma under en rubrik.** De syns på startmenyn och nås
   från varje del. En larmnotis öppnar larmen direkt, som i dag.
2. **Bemanning och Admin är två olika saker för två olika grupper.**
   Bemanning ska alla se. Admin ser bara administratörer.
3. **Körfönstret är planering, inte nuläge**, och ligger under Snöplanering.
   Genvägen från Översikt står kvar.

| Del | Vyer | Kommer från |
|---|---|---|
| **Snösystem** | Karta, Översikt, Vatten (med Vattenråd), Damm, Enheter, Larm | dagens rad längst ner, oförändrad |
| **Pistmaskin** | Förarpanel, Pist (den gamla, kvar som reserv), Efter passet (skriv in spårning, snötemperatur, efterberäknat pass), Inställningar (Den här telefonen, Mätprov, och för administratörer maskinen och vilka som får mäta) | vyn Pist, uppdelad; Mätprov |
| **Snöplanering** | Körfönster, Snödjup (kartan med djupet), 3D. Senare Kanonplan (förslag 7) och När ska vi schakta (förslag 3) | Körfönster, 3D-vyn, förslagen |
| **Bemanning** | En lugn sida som säger att funktionen kommer | nytt |
| **Admin** | Ansökningar, Åtkomst, Medlemmar, Anslagstavlan | Medlemmar, rutan i Pist |
| **Min profil** | Namn, inloggning, mobilnummer, notiser, integritetstexten, ta bort mina uppgifter, Logga ut | nytt |

Inne i en del leder en Meny-knapp uppe till vänster hem, och raden längst
ner visar delens vyer. **På datorn behövs ingen startsida:** sidomenyn får
rubrikerna med vyerna under.

Omflyttningen är bara utseende. Inga regler, ingen data och ingen
molnfunktion ändras, och varje vy fungerar som förut.

### Vad var och en ser först

- **Föraren i maskinen:** förarpanelen direkt. Maskinens telefon öppnar i
  den (valet "Den här telefonen"). På en egen telefon är det ett tryck på
  rutan Pistmaskin.
- **Snöläggaren:** kartan med raden "Läget nu" och larmen, ett tryck till
  Snösystem.
- **Volontären:** samma startmeny, utan rutan Pistmaskin och utan knappar
  som skriver.
- **Inloggad utan åtkomst:** sidan Sök behörighet.
- **Gästen** loggar aldrig in. Inloggningssidan pekar till
  skidspar.pettersson.app.

Per telefon går det att välja vad appen öppnas i: Startmenyn (förval),
Kartan, Förarpanelen eller Pist.

### Så blev det (utlagt 9 december)

Byggt på grenen `claude/utb-panel-b79141`, provat i `?demo` och med
påhittad data, inte inloggad och inte i en telefon. Mot skissen:

- **Meny-knappen står i rubrikraden**, uppe till vänster, i varje vy utom
  startmenyn och förarpanelen (som har "Till Snökoll" i sin egen meny).
- **Rutan Pistmaskin öppnar förarpanelen.** Pist, Efter passet och
  Inställningar nås från raden och från panelens meny.
- **Maskinen och vilka som får mäta ligger under Admin** ("Pistmaskinen"),
  med en länk från Pistmaskin → Inställningar för administratörer.
- **Anslagstavlan** ligger under Admin och, för den som får mäta, under
  Efter passet.
- **Larmen** står på startmenyn och som en klocka med antalet i
  rubrikraden i varje del utom Snösystem, som har Larm i sin rad.
- **Bemanning och Min profil har ingen rad längst ner** (de har en vy var).
- **Snödjup** är kartan utan enheterna, med djupets förklaring under.
- **Vem som ser vad avgörs i `farSe()`** i `app/index.html` och ingen
  annanstans. Rollen volontär läggs till där.
- Ansökningar, Åtkomst, mobilnummer, notisval och borttagning är inte
  byggda: det är nästa steg (roller).

---

## 4. Roller och inloggning

### Nivåerna

| Nivå | Loggar in med | Åtkomsten står i | Ser | Får göra |
|---|---|---|---|---|
| Gäst | ingenting | — | den publika sidan | — |
| Sökande | Google eller Facebook | `/ansokan/{uid}` | bara sin egen ansökan | söka behörighet |
| **Volontär** | Google eller Facebook | `/atkomst/{uid}`, roll `volontar` | driftdatan, larmlistan, körfönstret, bemanningen | inget som ändrar något. Sitt eget nummer och sina egna notisval |
| **Medlem** (snögruppen) | Google eller Facebook | `/members` (som förut, Google) eller `/atkomst/{uid}`, roll `medlem` | som volontären | dammens avläsningar och mätningar, ta hand om larm, kontrollpunkter |
| Förare | som medlem | dessutom `/pist/konton/{uid}` | som medlem | mäta med maskinen, skriva det publika, anslagstavlan |
| **Administratör** | **bara Google** | `/members`, roll `admin` | allt, också ansökningar, konton och mobilnummer | släppa in och ta bort, maskinen och kontona |

**Volontären ser driftdatan och körfönstret, men ändrar ingenting.** Det är
dagens medlem minus kvittering, dammavläsningar, kontrollpunkter och rutan
Pistmaskin. Volontären ser larmlistan i appen. Larmnotiser är avslagna som
förval, men volontären ser reglaget och kan slå på dem.

### Åtkomst per konto

Förut stod all åtkomst på e-postadressen, i `/members`, och reglerna krävde
Google och bekräftad adress. Skälet (kodgranskningen 28 november) var att
bara Google ger en adress som säkert är personens. Facebook-konton kan
sakna adress, och Firebase räknar normalt inte en adress från Facebook som
bekräftad.

Därför får den nya åtkomsten en egen lista **på kontots id**:
`/atkomst/{uid}`, som en administratör skriver när en ansökan godkänns.
Reglerna som läser driftdata får ett tillägg: det gamla villkoret **eller**
att kontot finns i `/atkomst`. Reglerna som skriver får tillägget bara för
rollen `medlem`. **Den gamla vägen står kvar ordagrant**, så dagens
medlemmar och bryggan märker ingenting och ingen flytt behövs. Det är den
största regeländringen sedan granskningen, cirka 30 rader, alla med prov i
emulatorn.

**Administratörer loggar bara in med Google och står kvar i `/members`**
(Kristian: "Ja, bara Google"). De är få, har redan Google, och är de som
kan ändra listorna och läsa mobilnumren. Den som ska bli administratör och
har loggat in med Facebook loggar alltså in med Google och läggs in i
`/members`. Ett Facebook-konto kan aldrig bli administratör.

### Facebook-inloggning

Firebase har Facebook som färdig inloggningsväg. Den slås på i
Firebase-konsolen med ett app-id och en apphemlighet från Meta. Det kräver
en "app" hos Meta, som bara Kristian kan skapa: stegen står i
[`meta-app-facebook.md`](meta-app-facebook.md). Snökoll ber bara om namn och
e-postadress (`public_profile` och `email`), som inte kräver Metas
granskning.

I appen styrs knappen av `FACEBOOK_PA`, som är `false` tills Meta-appen
finns och leverantören är påslagen i Firebase. Då kan allt annat läggas ut
utan att vänta på Meta.

Att tänka på:

- **Samma adress hos Google och Facebook:** Firebase tillåter ett konto per
  adress. Den som redan loggat in med Google och provar Facebook får ett
  fel, och appen säger då "Du har redan loggat in med Google med den
  adressen. Logga in med Google." Vad som händer åt andra hållet (Facebook
  först, Google sedan) ska provas innan det läggs ut.
- **Messenger och Facebook:** länkar som öppnas där hamnar i deras inbyggda
  webbläsare, där Google vägrar logga in. Facebook-inloggning bör fungera
  där. Ska provas.
- **Metas årliga genomgång** måste göras av en administratör för Meta-appen,
  annars slutar inloggningen fungera. Därför två administratörer där.
- Ett alternativ utan Meta fanns: inloggning med en länk till e-posten. Det
  valdes bort, eftersom många volontärer lever i Facebook.

### Sök behörighet

1. Den som loggat in utan åtkomst får sidan **Sök behörighet**: namnet
   (förifyllt), en rad om vem man är, och vad man söker (volontär eller
   snögruppen).
2. Ansökan sparas under `/ansokan/{uid}`. Var och en skriver bara sin egen,
   och bara administratörer läser.
3. En liten molnfunktion skickar en notis till de administratörer som har
   notiser påslagna: "Anna Andersson söker behörighet". En gång per
   ansökan. Ett tryck öppnar appen på ansökningarna.
4. Under Admin → Ansökningar: Godkänn som volontär, Godkänn som medlem,
   Avslå. Den sökande kommer in av sig själv när raden finns.

**Vem som helst får söka** (Kristian): administratörerna har koll på vilka
som släpps in. Ingen kod från en inbjudan krävs. Det kan bli skräp, men det
är en liten post per konto, och texten visas alltid som text.

---

## 5. Mobilnummer och personuppgifter

### Besluten

- **Frivilligt för alla, rekommenderat, och bara det egna numret.** Ingen
  anhörigs nummer: det är en tredje persons uppgift.
- **Numret ser personen själv och administratörerna.** Ska en passansvarig
  se numren för sitt pass kan det läggas till när bemanningen finns.
- **Rensning efter tolv månader utan användning**, inte ett fast datum på
  våren, så att sommar- och uppstartsinsatser inte tappar folk. Rensningen
  tar bort numret, och för volontärer också åtkomsten.
- **Kristian godkänner integritetstexten.** Kontaktadressen är
  info@pettersson.app.

### Tekniken

- Numret ligger i en egen gren, `/kontakt/{uid}`. Aldrig i `/members`,
  aldrig i bemanningslistorna, aldrig under `/publikt`, aldrig i en
  notistext och aldrig i `app/index.html`.
- Personen tar själv bort det under Min profil (bara numret, eller alla
  sina uppgifter och kontot).
- Rensningen är en schemalagd molnfunktion, en gång i månaden. Den läser
  när kontot senast användes hos Firebase. "Använde appen", inte "loggade
  in": en installerad app är inloggad i månader.

### Integritetstexten

Snökoll hade ingen text om personuppgifter. Den ligger nu på en öppen sida,
`app/integritet.html`, med två delar: hur uppgifterna hanteras, och hur man
får dem borttagna (ankaret `#radera`). Meta kräver adresserna till båda.

Texten säger vem som ansvarar (Lidköpings Vintersportklubb, snögruppen), vad
som sparas, varför, vilka som ser vad, hur länge, var det ligger (Google
Firebase: databasen i Belgien; inloggningstjänsten går inte att välja land
för; den som loggar in med Facebook lämnar till Meta uppgiften att hen
använt Snökoll), rättigheterna och Integritetsskyddsmyndigheten.

**Texten får bara säga det som faktiskt görs.** Ändras vad som sparas, vilka
som ser det eller hur länge, ska texten ändras i samma utgåva.

Kvar att bestämma i klubben: vilken rättslig grund som anges (samtycke
eller berättigat intresse; texten säger i dag bara att man själv väljer att
lämna uppgifterna och kan ta tillbaka dem), och hur texten ska hänga ihop
med klubbens egen integritetspolicy.

---

## 6. Notiser: ett val per person

Beslutet 26 november var att alla medlemmar får alla larm. Det ändras:
**larmen blir ett val per person.**

Under Min profil → Notiser finns ett reglage för notiser på telefonen, och
under det två val: **Systemlarm** och **Bemanning**. Den som inte vill ha
larm ska kunna slippa dem utan att stänga av allt.

| | Systemlarm, förval | Bemanning |
|---|---|---|
| Medlemmar och administratörer | på, som förut, så att ingen tappar larmen vid utläggningen | när funktionen finns |
| Volontärer | av, men reglaget syns | när funktionen finns |

Bemanningens notiser är tänkta att bli två: när en lista öppnas ("dags att
skriva upp sig") och en påminnelse 30 minuter före ett eget pass. De byggs
med bemanningen.

---

## 7. Bemanning — bara det som förbereds

Funktionen väntar på Kristians beskrivning. Det som finns från början är
rutan på startmenyn, volontärnivån och notisvalet.

**13 december:** det finns nu ett förslag, förslag 8, som klickbar skiss
(`forslag/bemanning.html`) med beskrivning i
[`forslag-bemanning.md`](forslag-bemanning.md). Det säger "arbetsperiod" där
det här avsnittet säger "tillfälle", och loggen är en per arbetsperiod
(Kristian, 12 december). Grenarna nedan är äldre än förslaget och inte
bestämda.

Tänkt form, som underlag när den ska byggas:

- `/bemanning/tillfallen/{id}`: typ (arrangemang eller snötillverkning),
  rubrik, tid, plats, text
- `/bemanning/pass/{tillfälle}/{pass}`: uppgift, tid, hur många som behövs
- `/bemanning/anmalan/{tillfälle}/{pass}/{uid}`: namn och tid; var och en
  skriver sin egen, administratörer alla

Mobilnummer står aldrig i listan; de slås upp av den som får. Möjligen
behövs en bemanningsansvarig som får sköta listor utan att vara
administratör för driftdatan.

**Snötillverkning bestäms av vädret.** Ett pass kan behöva skapas med kort
varsel ur Körfönstret ("kyla natt mot torsdag — vilka kan?"), med en notis
till volontärerna. Det hör ihop med "i tjänst", som sköts upp 26 november.

---

# Del B — Kontraktet

Det här är vad regler, molnfunktioner och app ska göra, så att de passar
ihop. Mönstren i `CLAUDE.md` ("Mönster efter kodgranskningen") gäller allt
nedan.

Allt nytt är tillägg. **De villkor som fanns före utbyggnaden står kvar
ordagrant.**

## 8. Regler och datamodell

### Begrepp i reglerna

- `ADMIN` = Google, bekräftad adress, raden i `/members` har
  `role === 'admin'`. Oförändrat.
- `GAMMAL` = det gamla medlemsvillkoret: Google, bekräftad adress, raden
  finns i `/members`.
- `KONTO` = inloggad, `sign_in_provider` är `google.com` eller
  `facebook.com`, och `/atkomst/{auth.uid}` finns. Inget krav på bekräftad
  adress: åtkomsten är knuten till kontot en administratör godkänt.
- `LASA` = `GAMMAL || KONTO`. Volontärer ingår.
- `SKRIVA` = `GAMMAL || (KONTO && roll === 'medlem')`. Volontärer ingår
  inte.

### Ändringar i grenar som fanns

- **Läsa** (`/live`, `/hist`, `/vattenTimme`, `/larmlage`, `/damm`,
  `/pist/kontroll`, `/pist/maskiner`, `/pist/nu`, `/pist/yta`,
  `/pist/strack`, `/pist/pass`, `/pist/passdata`): medlemsdelen av villkoret
  byts mot `LASA`. Maskinkontot med lösenord står kvar.
- **Skriva som medlem** (`/damm/avlas`, `/damm/kalib`, `/pist/kontroll`,
  `/larmlage/aktiva/$id/kvitt`): medlemsdelen byts mot `SKRIVA`. Villkoren
  om egna rader och administratörens rätt står kvar.
- **Mäta åt maskinen** (allt som kräver `/pist/konton/{uid}` plus medlem,
  under `/pist` och `/publikt`): medlemsdelen byts mot `SKRIVA`. En medlem
  som godkänts via Facebook kan alltså läggas till som förare.
- **`/publikt/anslag/$id`**: också ett konto som får mäta (finns under
  `/pist/konton`, maskinen aktiv, `SKRIVA`) får skriva och ta bort, inte
  bara administratörer. Förare får skriva på anslagstavlan.
- **`/notis/{uid}/{enhet}`**: läsa och skriva sin egen om `LASA`. Två nya
  valfria fält, båda boolean: `larm` (systemlarm) och `bem`
  (bemanningsnotiser). Inga andra fält.
- `/members`, `/pist/konton`, `/pist/maskiner/$maskin` (skriva) och
  rensningarna: **oförändrade, `ADMIN`**.

### Nya grenar

```
/atkomst/{uid}   { roll: "volontar" | "medlem", namn (1–80), sedan (ms),
                   via: "google.com" | "facebook.com", av (admin-uid) }
   läsa:   sitt eget uid; ADMIN hela listan
   skriva: ADMIN. Dessutom får kontot självt ta bort sin rad (lämna).

/ansokan/{uid}   { namn (1–80), text (0–240), vill: "volontar" | "medlem",
                   via: "google.com" | "facebook.com", epost (0–120, valfri),
                   ts === now }
   läsa:   sitt eget uid; ADMIN hela listan
   skriva: sitt eget uid, inloggad med Google eller Facebook (aldrig anonym,
           aldrig lösenord); `via` måste stämma med inloggningen.
           Ta bort: sitt eget, eller ADMIN.

/kontakt/{uid}   { tel: /^\+?[0-9 ()-]{6,20}$/, ts === now }
   läsa:   sitt eget uid; ADMIN hela listan
   skriva: sitt eget uid om LASA. Ta bort: sitt eget, eller ADMIN.

/ansokanlage, /rensningslage   molnfunktionernas egna lägen. Ingen kan läsa
                               eller skriva utifrån.
```

Alla nya grenar har längdkontroller och släpper inte igenom okända fält.

Prov i emulatorn för varje roll: oinloggad, anonym, inloggad utan åtkomst
(Google och Facebook), sökande, volontär (Google och Facebook), medlem via
`/atkomst`, medlem via `/members`, förare, administratör, bryggan och
maskinkontot. Särskilt: **en volontär får aldrig skriva något annat än sin
egen ansökan, sin kontakt, sin notis och sitt eget lämnande**, och ett
Facebook-konto kan aldrig bli `ADMIN`.

## 9. Molnfunktioner

Samma mönster som `vakt` och `gastvakt`: logiken för sig i en fil utan
Firebase, med prov; `index.js` är bara kopplingen. Larmvaktens ordning (kö,
omförsök) rörs inte mer än nödvändigt.

- **Vilka som får larm (`mottagare`):** en telefon får systemlarm om kontot
  är medlem eller administratör (via `/members`, eller `/atkomst` med roll
  `medlem`) och `larm !== false`, eller är volontär och `larm === true`.
  Den som saknar åtkomst får inget.
- **Notis om ansökan:** när `/ansokan/{uid}` skapas får administratörerna
  (roll `admin` i `/members`, notiser påslagna) en notis. En gång per
  ansökan. Ett tryck öppnar appen på ansökningarna (`#admin`). Texten
  kommer från en användare: den är data, aldrig HTML, och kapas.
- **Rensning:** en gång i månaden. Ett konto som inte använt appen på tolv
  månader (Firebase Auth: senaste tokenförnyelse, annars senaste
  inloggning) får sitt nummer i `/kontakt` borttaget. Är det en volontär
  tas också `/atkomst`, `/notis` och `/ansokan` för kontot bort. Medlemmar
  via `/members` och deras åtkomst rörs inte. Funktionens logg säger hur
  många som togs bort, utan namn.

## 10. Appen

### Rollen

`roll` är `'admin'`, `'medlem'` eller `'volontar'`. Ordningen när någon
loggat in: raden i `/members` (som förut, bara Google) → annars
`/atkomst/{uid}` → annars sidan Sök behörighet. `isAdmin` finns kvar.

En volontär ser driftdatan, larmlistan och körfönstret, men **inga knappar
som skriver** (dammens avläsningar och mätningar, "Jag tar det",
kontrollpunkter i Mätprov, mätning i Pist) och inte rutan Pistmaskin.
Knapparna är gömda för tydlighetens skull; skyddet är reglerna.

### Inloggningen

- Två knappar: Google och Facebook (`FacebookAuthProvider`, bara
  `public_profile` och `email`). Facebook-knappen visas när `FACEBOOK_PA`
  är `true`.
- Inloggad utan åtkomst: **Sök behörighet**. Efter skickat: "Ansökan
  skickad — du kommer in när en administratör godkänt", och appen öppnas av
  sig själv när raden finns.
- En rad om gästernas sida, skidspar.pettersson.app.
- Längst ner en länk till `integritet.html`.

### Startmenyn

Som i avsnitt 3. Dessutom:

- **Admin:** Ansökningar, Åtkomst (kontona i `/atkomst`), Medlemmar (den
  gamla vyn) och Anslagstavlan (flyttad från Pist; förare som får mäta når
  den också, från Pistmaskin → Efter passet).
- **Min profil:** namn, hur man är inloggad, mobilnummer (frivilligt,
  "rekommenderas", bara det egna), notiser (reglaget "Notiser på den här
  telefonen"; under det "Bemanning" och "Systemlarm"), länk till
  integritetstexten, "Ta bort mitt nummer", "Ta bort mina uppgifter och
  mitt konto" (två tryck) och Logga ut.
- En larmnotis öppnar larmen; `#admin` öppnar ansökningarna.
- `?demo` ska gå igenom alla delar, och rör aldrig riktig data.

### Så blev rollerna (utlagt 9 december)

Byggt som ovan, med de här skillnaderna:

- Admin har fem vyer i raden: Ansökningar, Åtkomst, Medlemmar,
  Anslagstavlan och Pistmaskinen.
- Kontot går bara att ta bort strax efter en inloggning (Firebase kräver
  det). Appen kontrollerar det först och ber annars personen logga in på
  nytt. Knappen finns också på väntesidan, för den som aldrig släppts in.
- Mobilnumret "rekommenderas" inte i texten: det står "Frivilligt. Bara du
  och administratörerna ser det."
- `?demo` väljer roll under Min profil, eller med `?demo=volontar`,
  `?demo=admin` och `?demo=sok` i adressen.

Skärmarna och det som inte är gjort står i
[`roller-och-atkomst.md`](roller-och-atkomst.md), "I appen".

### Förarpanelen

Som i avsnitt 2. Se också `forslag/pist-panel.html` (kommentaren
INKOPPLINGEN SENARE) och [`forslag-forarvy.md`](forslag-forarvy.md).
Panelens sändningar ska vara exakt Pist-vyns: provet i
`test/regler.test.mjs` som skickar appens egna sändningar mot reglerna ska
gå igenom för båda.

## 11. Integritetssidan

`app/integritet.html`: öppen, fristående, utan skript, i samma utseende som
appens inloggningssida.

- Adresserna som står hos Meta är
  `https://snow.pettersson.app/integritet.html` och
  `https://snow.pettersson.app/integritet.html#radera`. **Byter filen namn
  eller ankaret id måste det ändras hos Meta samma dag.**
- Inga namn på personer på sidan, och inget som låter som juridik klubben
  inte kan stå för.
- `sw.js` sparar den under sitt eget namn, aldrig som appens startsida.
  Prov för sidan finns i `test/sw.test.mjs`.

## 12. Det här byggs inte i den här omgången

- Bemanningen — bara rutan och fältet `bem`.
- Kanonplanen (förslag 7) under Snöplanering — när snödjupet mäts live.
- Delade markeringar i förarpanelen.

## 13. Det bara Kristian kan göra

- Skapa Meta-appen och slå på Facebook i Firebase-konsolen
  ([`meta-app-facebook.md`](meta-app-facebook.md)), och sedan sätta
  `FACEBOOK_PA` till `true`.
- Läsa och godkänna integritetstexten.
- Säga ja till varje utläggning. Ordningen är reglerna, sedan
  funktionerna, sedan appen.
- Basens fasta läge, kontrollpunkterna och rättningen.
- Beskriva bemanningen.

## Källor för det som kontrollerades på nätet (december 2026)

- Metas sidor om Facebook Login och granskning:
  https://developers.facebook.com/documentation/facebook-login/guides/permissions/review
  och https://developers.facebook.com/docs/graph-api/overview/access-levels/
- Firebase om flera inloggningsvägar på samma adress:
  https://docs.cloud.google.com/identity-platform/docs/link-accounts
- Firebase om integritet och var data behandlas:
  https://firebase.google.com/support/privacy och
  https://firebase.google.com/docs/projects/locations
