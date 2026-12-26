# Roller och åtkomst

Vem som får se och göra vad i Snökoll, hur någon kommer in och tas bort, var
mobilnumren ligger, och i vilken ordning det nya läggs ut. Hör ihop med
[`anvandarhantering.md`](anvandarhantering.md), som beskriver medlemslistan
och adresserna.

**Läget 9 december 2026: utlagt runt 06:35.** Reglerna, molnfunktionerna och
appens del (inloggningen, Sök behörighet, Admin, Min profil, volontärens
läsläge) gäller i den riktiga appen. Vad som kontrollerades och vad
Kristian provade står under "Utläggningen" sist, och det som inte är
provat på riktigt står där också.

Beslutade av Kristian 8 december 2026: volontären som en egen, lägre roll;
Facebook vid sidan av Google för volontärer och medlemmar; administratörer
bara med Google; vem som helst får söka behörighet; mobilnumret är frivilligt
och bara det egna; larmen är ett val per person; rensning efter tolv månader
utan användning.

## Rollerna

| Roll | Loggar in med | Står i | Ser | Får göra |
|---|---|---|---|---|
| Gäst | ingenting | — | den publika sidan, skidspar.pettersson.app | — |
| Sökande | Google, eller e-post och lösenord | `/ansokan` | bara sin egen ansökan | skicka, ändra och ta tillbaka sin ansökan |
| **Volontär** | Google, eller e-post och lösenord | `/atkomst`, roll `volontar` | driftdatan, larmlistan, körfönstret, dammen, snödjupet, och följer pistmaskinen (`folj`) | **ingenting som ändrar**: bara sitt eget nummer, sina egna notiser, och lämna |
| Medlem (snögruppen) | Google, eller e-post och lösenord | `/members` (som i dag, bara Google) eller `/atkomst`, roll `medlem` | som volontären | dammens avläsningar och mätningar, kvittera larm, kontrollpunkter med pucken |
| Förare | som medlem | dessutom `/pist/konton` | som medlem | mäta med pistmaskinen, snötemperatur, spårning, **anslagstavlan** |
| Administratör | **bara Google** | `/members`, roll `admin` | allt, också ansökningar och mobilnummer | släppa in och ta bort folk, maskinen och förarna, rätta andras rader |

**E-post och lösenord i stället för Facebook (Kristian, 13 december
2026).** Tabellen ovan säger det som är byggt den dagen. Facebook står kvar
i reglerna och i texten nedan som det bestämdes 8 december, men är inte
påslaget någonstans; se "E-post och lösenord" längre ner och
[`meta-app-facebook.md`](meta-app-facebook.md).

Det som är nytt mot förut:

- **Volontären** är dagens medlem minus allt som skriver. Hen ser samma
  siffror och samma larmlista, men det finns ingen knapp som ändrar något, och
  reglerna i databasen säger nej även om någon skulle försöka utan knapp.
- **En medlem kan stå på två ställen.** Dagens medlemmar står kvar i
  medlemslistan (`/members`, på e-postadressen) och märker ingenting. Nya
  medlemmar som godkänns ur en ansökan hamnar i `/atkomst`, på kontots id, och
  får precis samma rätt. Det behövs för Facebook: ett Facebook-konto kan sakna
  e-postadress, och Firebase räknar inte adressen från Facebook som bekräftad.
- **Administratörer finns bara i medlemslistan och loggar bara in med
  Google.** Det går inte att bli administratör via `/atkomst`, och ett
  Facebook-konto blir aldrig administratör, vilken adress det än har. Den som
  ska bli administratör och har loggat in med Facebook loggar i stället in med
  Google och läggs in i medlemslistan som förut.
- **Förare får skriva på anslagstavlan** (den som gästerna ser), inte bara
  administratörer.

Maskinens eget konto och bryggans konto är oförändrade. De loggar in med
lösenord och når ingenting av det nya.

### Vem läser vad

| Gren i databasen | Vad | Läser |
|---|---|---|
| `/publikt` | det gästerna ser | **alla, utan inloggning. Det enda.** |
| `/live`, `/hist`, `/vattenTimme`, `/larmlage`, `/damm`, `/pist/…` | driftdatan | volontärer, medlemmar, administratörer |
| `/members` | medlemslistan med namn och adresser | administratörer; en medlem sin egen rad |
| `/atkomst` | vilka konton som släppts in, med namn och roll | administratörer; var och en sin egen rad |
| `/ansokan` | ansökningarna | administratörer; var och en sin egen |
| `/kontakt` | mobilnumren | administratörer; var och en sitt eget |
| `/notis` | telefonernas notisadresser och val | bara kontot självt |
| `/ansokanlage`, `/rensningslage` | molnfunktionernas egna anteckningar | ingen |
| `/prognosLogg` | yr:s, SMHI:s och Open-Meteos prognoser för spåret (`docs/prognoslogg.md`) | ingen |

## Så går en ansökan till

1. Någon öppnar snow.pettersson.app och loggar in med Google, eller med
   e-post och lösenord (då ska adressen först bekräftas med länken i
   mejlet). Den som inte har åtkomst ser knappen **Sök behörighet**.
2. Hen fyller i namn, en rad om vem hen är, och om det gäller volontär eller
   snögruppen. Ansökan sparas under `/ansokan/{kontots id}`. Var och en kan
   bara skriva sin egen, och bara med Google, Facebook eller lösenord med
   bekräftad adress (aldrig anonymt).
3. Inom fem minuter får administratörerna en notis: **"Anna Andersson söker
   behörighet"**. Ett tryck öppnar appen på ansökningarna. Notisen går till de
   administratörer som har notiser påslagna, också om de stängt av
   systemlarmen.
4. Administratören väljer **Godkänn som volontär**, **Godkänn som medlem**
   eller **Avslå**. Ett godkännande skriver en rad under `/atkomst` (roll,
   namn, när, hur personen loggade in, och vilken administratör som
   godkände) och tar bort ansökan. Ett avslag tar bara bort ansökan.
5. Den som godkänts kommer in av sig själv: appen ser att raden finns.

**Namnet, texten och adressen i en ansökan är personens egna uppgifter.**
Ingenting av det är kontrollerat, och vem som helst med ett Google- eller
Facebook-konto kan skicka en. Godkänn bara den du vet vem det är. Det är
administratörerna som har koll på vilka som släpps in (Kristians beslut).

Spärrar mot onödiga plingar: en ansökan ger en notis, också om den ändras.
Samma konto ger högst en notis per dygn, också om ansökan tas bort och
skrivs på nytt. Sammanlagt går högst tolv notiser om ansökningar per dygn;
kommer det fler står de kvar i appen utan att plinga. Flera ansökningar
samtidigt blir en notis ("3 söker behörighet").

### Byta roll

En volontär som ska bli medlem: administratören ändrar rollen i vyn Åtkomst
(raden under `/atkomst` skrivs om). En medlem som bara ska vara volontär:
samma sak åt andra hållet. Det gäller direkt.

## Ta bort någon

- **Volontär, eller medlem som står i `/atkomst`:** Admin → Åtkomst → Ta
  bort. Raden under `/atkomst` tas bort, och det gäller direkt: reglerna
  prövas vid varje läsning, och en öppen app tappar sin koppling.
  Ta bort numret under `/kontakt` samtidigt (administratören får det).
- **Medlem som står i medlemslistan:** som förut, i vyn Medlemmar.
- **Förare:** står kontot dessutom under maskinen (`/pist/konton`) ligger
  den raden kvar, men den ger ingenting utan åtkomst. Ta bort den också för
  ordningens skull.
- **Lämna själv:** var och en kan ta bort sin egen rad under `/atkomst`, sitt
  nummer, sin ansökan och sina notiser (Min profil → Ta bort mina uppgifter).
  Ingen kan ändra sin egen rad, bara ta bort den.

Det som blir kvar efter en borttagning:

- Telefonens notisadress under `/notis` kan ligga kvar. Den används inte:
  funktionerna skickar bara till den som har åtkomst just då. Den som tappat
  sin åtkomst kan själv ta bort den, och rensningen tar den till slut.
- Inloggningskontot hos Firebase (Authentication → Users) finns kvar tills
  personen själv tar bort det i appen eller en administratör tar bort det i
  konsolen. Ett konto utan åtkomst kan inte läsa något.
- Namnet vid dammavläsningar, kvitterade larm och kontrollpunkter står kvar:
  det är loggen över vad som gjorts.

Stegen för hand i Firebase-konsolen, om appen inte går att nå: Realtime
Database → Data → `atkomst` → ta bort raden med kontots id. Kontots id står
under Authentication → Users, kolumnen User UID. Att lägga till för hand går
också: `roll` (`volontar` eller `medlem`), `namn`, `sedan` (tid i
millisekunder), `via` (`google.com`, `facebook.com` eller `password`) och
`av`.

## E-post och lösenord (13 december 2026)

Kristians beslut 13 december: "Problemet jag hade velat lösa som är det
viktigaste är att de som saknar google konto kan ha ett annat sätt att
verifiera sig", och "bygg för epost och lösenord, vi skippar facebook och
apple". Det är främst iPhone-användare som saknar Google-konto.

**Utlagt 13 december 2026 på kvällen**, av Kristian: reglerna runt 20:35,
funktionerna 20:38 och appen 20:46. Kontrollerat utifrån efter varje steg:
de utlagda reglerna är samma som filen i repot, utan inloggning ger allt
utom `/publikt` 401 (och `/publikt` går inte att skriva), bryggans
hjärtslag gick framåt, `vakt` gick varje minut utan fel efter
funktionerna, och de utlagda filerna är samma som i repot på
`snow.pettersson.app` och `snoprognos.web.app`. Inloggningssidan visar
knappen och formuläret. `snoprognos.firebaseapp.com` gick inte att nå från
datorn den kvällen och är inte sedd.

**Provat på riktigt 14 december 2026**, av Kristian: skapa konto, mejlet
med länken, bekräftelsen, ansökan, godkännandet och inloggningen fungerar.
Ett provkonto står i Admin → Åtkomst som medlem med vägen "E-post och
lösenord", och det kunde spara sitt mobilnummer. Det första mejlet hamnade
i Gmails skräppost och kallade appen "project-726097160825"; se
"Avsändaren för mejlen" nedan. Det som inte är provat står under "Inte
provat".

### Så går det till för den som loggar in

1. På inloggningssidan, under Google-knappen: **Logga in med e-post**. Där
   finns Logga in, **Skapa konto** och **Glömt lösenordet**.
2. Skapa konto: namn, e-postadress och ett lösenord på minst åtta tecken.
   Ett mejl med en länk går till adressen (från Firebase, sedan
   14 december med avsändarnamnet Snökoll och en adress på
   `pettersson.app`; det kan ändå hamna i skräpposten).
3. Sidan **Bekräfta din e-postadress** visas tills länken är tryckt. Länken
   öppnas i telefonens webbläsare; när man kommer tillbaka till Snökoll ser
   sidan efter själv, och knappen **Jag har tryckt på länken** gör detsamma.
   Där finns också Skicka mejlet igen, Logga ut och Ta bort mitt konto.
4. Sedan är det som för alla andra: Sök behörighet, och en administratör
   godkänner. I ansökan står vägen som "E-post och lösenord" och adressen
   som "Bekräftad adress".
5. Glömt lösenordet skickar en länk där man väljer ett nytt. Beskedet är
   detsamma vare sig adressen har ett konto eller inte.

### Det som gäller i reglerna

- **Ett lösenordskonto med bekräftad adress är en person.** Det kommer in
  bara via en rad i `/atkomst`, som volontär eller medlem, och får då
  precis det som Google ger där.
- **Ett lösenordskonto utan bekräftad adress får ingenting**: inte läsa,
  inte ansöka. Det kan bara ta bort sig självt. Annars kunde vem som helst
  skapa ett konto i någon annans adress och söka behörighet i dens namn.
- **Ett lösenordskonto kommer aldrig in via medlemslistan**, vilken adress
  det än har. Medlemslistan och administratörerna är bara Google, som förut.
- **Fasta enheter** (pistmaskinens eget konto under `pist/konton`, basens
  under `bas/konton`) är lösenordskonton *utan* bekräftad adress, och
  reglerna för dem kräver nu just det. Bryggan känns igen på sitt uid och
  berörs inte. **Bekräfta aldrig adressen på ett sådant konto**: då räknas
  det som en person och tappar maskinens rätt.
- Molnfunktionerna har samma fråga (`harVag` i `functions/atkomst.js`):
  larm och rensning räknar ett lösenordskonto bara med bekräftad adress.

### Samma adress hos Google och hos lösenordet

Firebase tillåter ett konto per adress.

- Den som har ett Google-konto och försöker **skapa** ett lösenordskonto med
  samma adress får "Den adressen har redan ett konto", med rådet att
  använda Google-knappen.
- Den som har ett Google-konto och använder **Glömt lösenordet** får ett
  lösenord till *samma* konto. Står hen i medlemslistan och loggar in med
  lösenordet kommer hen ändå inte in den vägen (medlemslistan är bara
  Google), utan hamnar på Sök behörighet. Rådet är detsamma som står bakom
  frågetecknet: logga in på samma sätt varje gång.
- Den som har ett lösenordskonto och sedan trycker på Google med samma
  adress: är adressen en @gmail.com tar Google över kontot (samma id, så
  raden i `/atkomst` gäller fortfarande). Annars säger appen att adressen
  redan har ett konto med e-post och lösenord. Det här är Firebases
  beteende som det är beskrivet, inte provat här.

### Varför inte en länk i mejlet i stället för lösenord

Firebase kan logga in med bara en länk i mejlet ("passwordless"). Det
valdes bort: länken öppnas i Safari och loggar in *där*, medan Snökoll på
hemskärmen på en iPhone har sitt eget minne och förblir utloggad. Med
lösenord sker inloggningen i appen själv. Reglaget **Email link
(passwordless sign-in)** i Firebase-konsolen ska stå av.

### Det Kristian gör i Firebase-konsolen

Inget av det görs i repot, och inget lösenord skrivs någon annanstans än i
appen.

1. Authentication → Sign-in method → **Email/Password**: på (det är det
   redan, bryggan loggar in så). **Email link** av.
2. Authentication → Settings → User account linking: **Link accounts that
   use the same email address** (förvalet). User actions: **Enable create
   (sign-up)** på, annars går inga konton att skapa i appen.
3. Authentication → Settings → Authorized domains: `snow.pettersson.app`
   ska stå där (den gör det för Google-inloggningen), annars skickas mejlet
   utan vägen tillbaka till appen.
4. Authentication → Templates: avsändarnamn, avsändardomän och text för
   mejlen (se "Avsändaren för mejlen"). Appen ber om svenska mejl
   (`languageCode`).
5. Authentication → Users: se efter om något lösenordskonto för
   pistmaskinen finns, och om dess adress står som bekräftad (se ovan).

### Avsändaren för mejlen (14 december 2026)

Firebases förval är avsändaren `noreply@snoprognos.firebaseapp.com`. Det
första provmejlet hamnade i Gmails skräppost (Gmails skäl: tidigare mejl
från `firebaseapp.bounces.google.com` har märkts som skräp), och ett till
en jobbadress syntes inte alls. Kristian satte därför upp en egen
avsändardomän, `pettersson.app`:

- Firebase-konsolen → Authentication → Templates → pennan → **Customize
  domain**. Firebase visar fyra DNS-rader, som läggs in hos Cloudflare
  (pettersson.app → DNS → Records), inte i Firebase.
- **Domänen har en enda SPF-rad, och den täcker två avsändare**: Cloudflare
  Email Routing, som fanns förut, och Firebase:
  `v=spf1 include:_spf.mx.cloudflare.net include:_spf.firebasemail.com ~all`.
  Lägg aldrig in en andra rad som börjar med `v=spf1`; då gäller ingen av
  dem. En ny avsändare läggs till i samma rad.
- TXT `firebase=snoprognos` på domänen, och två CNAME-rader,
  `firebase1._domainkey` och `firebase2._domainkey`, mot
  `mail-pettersson-app.dkim1…` och `…dkim2._domainkey.firebasemail.com`,
  med grått moln (DNS only).
- Firebase godkände domänen samma dag, och raderna är avlästa utifrån på
  två namnservrar. Avsändarnamnet är Snökoll. I fältet From står bara
  delen före `@`.
- Domänen har ingen DMARC-rad (`_dmarc.pettersson.app` finns inte). Det är
  nästa steg om mejlen fortsätter att hamna i skräpposten.
- Namnet i mejlets text (`%APP_NAME%`) kommer från Project settings →
  General → **Public-facing name**. Det är inte sett om det är ändrat från
  "project-726097160825".
- Länken i mejlet går fortfarande till
  `snoprognos.firebaseapp.com/__/auth/action` och leder sedan tillbaka
  till `snow.pettersson.app`. Den går att byta under Customize action URL;
  det är inte gjort.

**Inte sett:** var ett mejl från den nya avsändaren hamnar hos en adress
som aldrig fått mejl från Snökoll förut.

### Inte provat

Glömt lösenordet, installerad app på en iPhone, Safari på en iPhone,
inifrån Messenger, att ta bort ett lösenordskonto, och hur det går när
samma adress finns hos både Google och lösenordet (se ovan). Att databasen
tar det nya intyget direkt efter bekräftelsen gick bra i Kristians prov
14 december; går det ändå snett någon gång hjälper Logga ut och in igen.

## Mobilnumren

- **Önskat, men inget krav, och bara det egna numret.** Ingen anhörigs.
  Till 14 december stod det "Frivilligt" i Min profil. Kristian samma dag:
  numret "kommer vara önskvärt för alla då alla kommer vara inbjudna att
  vara med i bemanning", för att kunna ringa den som saknas på ett pass,
  informera dem som kommer eller fråga dem som varit, och av säkerhetsskäl.
  Texten i Min profil, bakom frågetecknet och på integritetssidan säger nu
  det. **Vilka som ser numret är inte ändrat** (nästa punkter gäller).
- **Inte bestämt: vilka fler som ska se numren.** Två vägar (Kristian,
  14 december): den försiktiga, där numret syns för dem som står på samma
  pass (väntande och bekräftade), och den offensiva, en förteckning som
  alla ser. Den första går att bygga först när bemanningen finns
  (`docs/forslag-bemanning.md`). Kristian 14 december: alla som har lämnat
  sitt nummer har redan sina nummer utlagda på andra ställen och är med på
  att löftet "Bara du och administratörerna ser det" ändras. När det
  ändras ska reglerna för `/kontakt`, texten i Min profil och
  integritetssidan (med datum) ändras i samma utgåva: texten får aldrig
  lova mindre än reglerna släpper.
- Ligger under `/kontakt/{kontots id}`: numret och när det sparades. Inte i
  medlemslistan, inte under `/atkomst`, aldrig under `/publikt`, aldrig i en
  notistext, aldrig i loggar och aldrig i appens fil.
- **Läses av personen själv och av administratörerna.** Ingen annan: inte
  medlemmar, inte volontärer, inte förare.
- Skrivs bara av personen själv, och bara av den som har åtkomst. En
  administratör kan ta bort ett nummer men inte skriva eller ändra någon
  annans.
- Tas bort av personen själv (Min profil → Ta bort mitt nummer), av en
  administratör, eller av rensningen.

## Notiserna och larmen

Varje telefon som slagit på notiser har en rad under `/notis`. Där finns tre
val, som personen själv sätter under Min profil:

- **Systemlarm** (`larm`): på för medlemmar och administratörer tills de
  stänger av det, **av för volontärer** tills de slår på det. Ingen som fick
  larm före 8 december tappar dem när detta läggs ut: den som inte gjort
  något val räknas som förut.
- **Pistmaskinen** (`pist`, 26 december): notisen när spårningen börjar. På
  för alla roller, också volontärer, tills de stänger av det. Aldrig
  22:30–06:00. Se `docs/rtk-livematning.md`, "Nytt flöde, omgång 3".
- **Bemanning** (`bem`): förberett för bemanningsnotiserna, som inte är
  byggda än. Fältet sparas men används inte av någon funktion.

Det ändrar beslutet från 26 november att alla medlemmar får alla larm:
larmen är nu ett val per person och telefon.

Provnotisen går till den egna telefonen oavsett valet. Notisen om en
ansökan går till administratörernas telefoner oavsett valet för systemlarm.

## Rensningen

En molnfunktion (`rensning`) körs klockan 04 den första i varje månad. Den
tittar på när varje konto senast **använde appen** (när inloggningen senast
förnyades, enligt Firebase; en installerad app förnyar den varje gång den
öppnas). Har det gått mer än tolv månader:

| Konto | Tas bort | Rörs inte |
|---|---|---|
| Volontär | numret, åtkomsten, notisadresserna, en ansökan som ligger kvar | — |
| Sökande som aldrig släpptes in | ansökan (och nummer och notisadress om de finns) | — |
| Medlem via `/atkomst` | numret | åtkomsten, notiserna |
| Medlem eller administratör i medlemslistan | numret | medlemslistan, åtkomsten, notiserna |

Samma sak gäller ett konto som inte längre finns hos inloggningen.

Rensningen är försiktig:

- Går det inte att avgöra när ett konto användes rörs det inte.
- Svarar inte Google den natten tas ingenting bort; nästa försök är nästa
  månad.
- Saknas misstänkt många konton på en gång (fler än tre och mer än hälften)
  avbryts rensningen utan att ta bort något, och det står som fel i loggen.
- Medlemslistan rörs aldrig.
- Inloggningskontot hos Firebase tas inte bort av rensningen (se "Kvar att
  bestämma").

I funktionens logg och under `/rensningslage` står bara antal: hur många
konton som gicks igenom och hur många nummer, åtkomster, notisadresser och
ansökningar som togs bort. Aldrig namn, adresser eller nummer.

Första gången någon kan beröras är hösten 2027: appen fick inloggning 16
november 2026, så inget konto är tolv månader gammalt före det.

## Molnfunktionerna

| Funktion | Går | Gör |
|---|---|---|
| `vakt` | varje minut | larmen, som förut. Nytt: vilka som får dem (se ovan) |
| `gastvakt` | var femte minut | gästernas notiser. Oförändrad |
| `ansokanvakt` | var femte minut | notisen om en ny ansökan |
| `oppetvakt` | var 30:e minut | påminnelsen till administratörerna om en stängning utan öppningstid (13 december, `functions/paminn.js`) |
| `rensning` | 04:00 den 1:a varje månad | rensningen |

Logiken står för sig i `functions/atkomst.js` (roller och mottagare),
`functions/ansokan.js` och `functions/rensning.js`, utan Firebase, med prov
(`npm test` i `functions/`). `functions/index.js` är bara kopplingen, och
`functions/index.test.js` provar den med en låtsas-Firebase.

`ansokanvakt` går på klocka som de andra vakterna och inte på en händelse i
databasen. Då behövs inga nya tjänster eller roller i projektet, och en
notis som inte gått fram provas igen av sig själv (i upp till sex timmar).

Inga funktioner styr något, och ingen av dem har en väg till anläggningen.

## I appen (byggt och utlagt 9 december)

Det som beskrivs ovan har en skärm i appen. Allt ligger på grenen
`claude/utb-panel-b79141`.

- **Inloggningssidan** har Google som förut, och sedan 13 december Logga
  in med e-post under den. Facebook-knappen finns i koden
  men visas först när `FACEBOOK_PA` är `true` (överst i skriptet i
  `app/index.html`). Längst ner finns en länk till integritetssidan och till
  spårkartan för gäster.
- **Sök behörighet** visas för den som är inloggad utan åtkomst: namn,
  volontär eller medlem, och en valfri rad. Efteråt står "Ansökan skickad",
  och sidan öppnar appen av sig själv när en administratör godkänt. Där går
  det att ta tillbaka ansökan, logga ut och ta bort kontot.
- **Admin → Ansökningar** (först i raden, och dit notisen om en ansökan
  leder): godkänn som volontär eller medlem med ett tryck, avslå med två.
  Knappen för det personen själv valt är framhävd, men administratören
  bestämmer rollen.
- **Admin → Åtkomst**: de som släppts in, med roll, inloggningsväg och
  nummer. Byt roll och ta bort kräver två tryck. Under listan står nummer
  som lämnats av konton i medlemslistan, utan namn (se "Inte gjort").
- **Min profil**: mobilnummer, notiser för telefonen (Systemlarm,
  Pistmaskinen och Bemanning), länk till integritetssidan och "Ta bort mina uppgifter och
  mitt konto".
- **Volontären** ser Snösystem med larmlistan och Snöplanering. Rutan
  Pistmaskin öppnar följ-vyn, och inget annat i den avdelningen går att nå
  (26 december). Admin finns inte, och inga knappar som skriver: inga fält
  i Damm, inget "Jag tar det", ingen Mätprov, ingen anslagstavla.

Tre saker att känna till:

- **Kontot går bara att ta bort strax efter en inloggning.** Firebase kräver
  det. Appen kontrollerar det först (fyra minuter) och ber annars personen
  logga ut och in igen, så att ingenting blir halvgjort. Integritetssidan
  säger det.
- **Reglaget Systemlarm visar rollens förval** när personen inte valt
  själv: på för medlemmar och administratörer, av för volontärer. Appen
  skriver valet först när någon trycker.
- **"Stäng av" på larmkortet** tar bort telefonens notisadress helt, som
  förut. Den som bara vill slippa systemlarmen men ha kvar andra notiser
  använder reglaget i Min profil.

### Se det utan att röra något riktigt

`?demo` visar exemplet som en vald roll. Starta en lokal server i
arbetsträdet (`python -m http.server 8000 --bind 127.0.0.1 --directory app`),
öppna `http://localhost:8000/?demo` och logga in. Under **Min profil** finns
kortet "Exemplet visas som": Medlem, Volontär, Administratör, och knappen
"Visa sidan Sök behörighet". Adresserna `?demo=volontar`, `?demo=admin` och
`?demo=sok` öppnar exemplet direkt i det läget. Namnen heter "Exempel Ett"
och så vidare, numret är ur den serie som aldrig delas ut, och ingenting
skickas.

### Inte gjort i appen

- **Numret från en medlem i medlemslistan visas utan namn** för
  administratören. Medlemslistan har adressen som nyckel och numret kontots
  id, och appen kan inte para ihop dem. Ska namnet synas behöver numrets
  post ett namn, och det är en ändring i reglerna.
- **Ingen notis till den som godkänts**, som det står under "Kvar att
  bestämma".
- **Inloggningen med Facebook är inte provad på riktigt**: Meta-appen finns
  inte än.

## Utläggningen: ordningen, och vad Kristian gör själv

**Utlagt 9 december 2026 runt 06:35**, av Kristian, från `main` på
`d311c63`: reglerna, funktionerna och appen, i den ordningen. Steg 4
(Facebook) är inte gjort.

Kontrollerat utifrån strax efteråt:

- Utan inloggning ger `/live`, `/hist`, `/members`, `/damm`, `/pist`,
  `/notis`, `/atkomst`, `/ansokan` och `/kontakt` 401. `/publikt` går
  att läsa, och en skrivning dit ger 401.
- `index.html`, `integritet.html`, `sw.js`, `manifest.json` och
  `barmark.json` är byte för byte samma som i repot, på både
  `snow.pettersson.app` och `snoprognos.firebaseapp.com`. Startsidan `/`
  har `no-cache`, säkerhetshuvudena finns kvar och förslagssidorna svarar
  404. Den publika sidan på `skidspar.pettersson.app` är orörd.
- `ansokanvakt` gick 06:40 och 06:45 utan fel, och `vakt` och `gastvakt`
  gick vidare utan fel. `rensning` är skapad och går första gången
  1 januari.

Kristian provade samma morgon:

- Det står "Live" i appen och klockan går, alltså skriver bryggan med de
  nya reglerna.
- En ansökan som volontär kom fram, notisen till administratören kom och
  öppnade appen, och godkännandet fungerade.
- En provnotis kom fram, så larmvakten hittar mottagarna med den nya koden.

Inte provat på riktigt: inloggning med Facebook, att ta bort sitt nummer
och sitt konto, rensningen, och ett avslag eller ett rollbyte.

Stegen nedan står kvar för nästa gång något av det läggs ut. Ordningen är
viktig: reglerna först, sedan funktionerna, sedan appen. Varje steg fungerar
med det som redan ligger ute, så det går att stanna efter vilket steg som
helst.

### Före

1. Grenarna slås ihop och gås igenom (den sista sessionen gör det, Kristian
   läser).
2. Alla prov, från repots rot (se `CLAUDE.md`, "Mönster efter
   kodgranskningen"):

       node --test test/app.test.mjs test/sw.test.mjs test/sparkarta.test.mjs test/notis.test.mjs
       firebase emulators:exec --only database --project demo-snokoll "node --test test/regler.test.mjs"
       cd functions; npm test
       powershell -ExecutionPolicy Bypass -File bridge\brygga.ps1 -Sjalvtest

### Steg 1: reglerna

    firebase deploy --only database

De nya reglerna släpper in precis dem som de gamla gjorde, plus dem som
står under `/atkomst`, och där står ingen än. Dagens app, bryggan och
maskinen märker ingenting.

Kontrollera efteråt: att bryggan fortfarande hörs ("Live" i appen), att
inloggningen fungerar, och utifrån att `/live` ger 401 utan inloggning och
att `/publikt` går att läsa.

### Steg 2: funktionerna

    firebase deploy --only functions

Två nya funktioner skapas: `ansokanvakt` och `rensning`. `vakt` får det nya
urvalet av mottagare. **Inga nya roller behövs** för funktionernas konto
(`726097160825-compute@…`): de nya funktionerna använder samma tre saker som
`vakt` redan gör (läsa och skriva i databasen, slå upp konton, skicka med
FCM). Rensningen tar bara bort i databasen, inte inloggningskonton.

Kontrollera efteråt:

- Firebase-konsolen → Functions: fyra funktioner, och `ansokanvakt` har en
  första körning utan fel inom fem minuter.
- **En provnotis från appen kommer fram** (Larm → Skicka en provnotis). Det
  visar att larmvakten hittar mottagarna med den nya koden.
- `rensning` körs först den 1:a nästa månad. Den som vill se den gå kan
  starta den för hand i Google Cloud → Cloud Scheduler → Kör nu. Det är
  ofarligt: inget konto är tolv månader gammalt.

Skulle `vakt` krångla efter utläggningen: lägg ut den förra versionen igen
(`git checkout` på commiten före, `firebase deploy --only functions`).
Reglerna behöver inte backas för det.

### Steg 3: appen

    firebase deploy --only hosting

Med `FACEBOOK_PA = false` i appen syns ingen Facebook-knapp, så det här
steget väntar inte på Meta. Prova: logga in som vanligt; logga in med ett
Google-konto som inte är medlem och skicka en ansökan; se att notisen kommer
till en administratör och att trycket öppnar ansökningarna; godkänn som
volontär och se att kontot kommer in och att inga knappar som skriver syns.

### Steg 4, när Meta-appen finns: Facebook

Det här kan bara Kristian göra, och inget av det görs i repot:

1. Meta-appen enligt `docs/meta-app-facebook.md` (instruktionen från 8
   december, omskriven 13 december som en guide i sex etapper; där står
   också hur inloggningen beter sig för den som redan loggar in med Google).
2. Firebase-konsolen → Authentication → Sign-in method → Facebook: på, med
   app-id och apphemlighet från Meta. Hemligheten skrivs bara där.
3. `FACEBOOK_PA = true` i appen, och en ny utläggning av appen.

Reglerna och funktionerna är redan förberedda för Facebook och behöver inte
läggas ut igen.

### Kvar att bestämma (Kristian)

- **Inloggningskontot efter tolv månader.** Rensningen tar bort det som
  ligger i databasen, men kontot hos Firebase (namn och adress från Google
  eller Facebook) ligger kvar tills personen eller en administratör tar bort
  det. Ska rensningen ta bort det också behöver funktionernas konto en
  starkare roll (Firebase Authentication Admin i stället för Viewer).
  Integritetstexten ska säga det som faktiskt görs.
- **Notis till den som godkänts** finns inte: appen öppnas av sig själv när
  raden finns, men ingen pling går till den sökande.
- **Bemanningen** (listor, anmälan, notiserna) byggs när den är beskriven.
  Förslaget står i [`forslag-bemanning.md`](forslag-bemanning.md) (13 december).
  Bara fältet `bem` är förberett.

## Prov

- Reglerna: `test/regler.test.mjs`, avsnittet "Roller och åtkomst", i
  emulatorn. Varje roll för sig: utan inloggning, anonym, inloggad utan
  åtkomst (Google och Facebook), sökande, volontär (Google, Facebook och
  Facebook utan adress), medlem via `/atkomst`, medlem via `/members`,
  förare, administratör, bryggan och maskinens konto. De gamla proven går
  igenom oförändrade, utom en rad: provet av anslagstavlan sa att en förare
  inte får skriva där, och det är just det som ändrats.
- De nya reglerna är dessutom provade baklänges: tjugo regler försämrades med
  flit, en i taget (till exempel "en volontär får skriva i dammloggen" och
  "Facebook duger som administratör"). Nitton fälldes av proven. Den
  tjugonde, "en anonym får söka behörighet", fälldes inte, eftersom reglerna
  har två spärrar där och den andra håller ensam.
- Funktionerna: `npm test` i `functions/`.
- Inte provat: något av detta mot den riktiga databasen, en riktig
  Facebook-inloggning, och en riktig notis om en ansökan.
