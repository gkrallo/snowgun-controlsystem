# Bemanning – beskrivning av förslaget (förslag 8)

Förslag från 12 december 2026, inlagt bland förslagen 13 december. Hör ihop
med den klickbara skissen `forslag/bemanning.html`, som nås från förslagens
startsida (`forslag/forslag.html`) och läggs ut på förhandslänken, aldrig
under `app/` (se [`forslag-forarvy.md`](forslag-forarvy.md), "Dela förslagen
med förarna"). Skissen visar hur det är tänkt att se ut och kännas;
ingenting i den sparas eller skickas, och alla namn i den är påhittade.

**Samma text står i skissen, bakom "Om förslaget".** Ändras den ena ska den
andra ändras; ett prov i `test/sw.test.mjs` jämför rubrikerna.

Sidan Bemanning i den riktiga appen är fortfarande den lugna sidan som säger
att funktionen kommer. Ingenting i `app/`, reglerna eller funktionerna är
ändrat för förslaget.

## Varför

I dag bokas passen i Facebook-gruppen. En admin skriver ett inlägg med dagar
och klockslag, folk svarar "jag kan ta söndag 12–15" i kommentarerna, en tumme
upp från admin betyder bekräftat, och admin skriver sedan om listan för hand.

Det som fungerar bra med det ska vara kvar: alla ser hela schemat och luckorna
på en gång, och det krävs ingen inlärning. Det som är jobbigt ska bort:
handpåläggningen, att bekräftelsen inte syns i listan, och att viktiga besked
("kanon 8 har strulat") drunknar bland bokningarna.

## Grundtanken

Listan ser ut som den i Facebook – dagar, klockslag, namn – men tre saker är
utbytta:

| I Facebook | I förslaget |
|---|---|
| Kommentaren "jag kan ta söndag 12–15" | Ett tryck på **Jag tar det** på raden |
| Tumme upp från admin på kommentaren | En 👍-knapp bredvid namnet, som blir en grön bock |
| Prat och besked i samma kommentarsfält | En **logg** för perioden, skild från bokningarna |

## Orden

- **Arbetsperiod** – det som i dag är ett Facebook-inlägg: "Snöproduktion
  10–15 dec". Har en typ, en beskrivning, en början och ett slut.
- **Pass** – ett klockslag i perioden, till exempel söndag 21–00.
- **Syssla** – vad man gör under passet: kanonvakt, spårvärd, spårning,
  schakt och spårning. Admin ska kunna lägga till egna.
- **Loggen** – periodens anteckningar, det nästa person behöver veta.

## Det medlemmen ser

- **Dina pass** överst: nästa pass, vilken syssla, och om det är bekräftat
  eller väntar på tumme upp. Har man inget pass står det hur många som saknar
  folk.
- **Arbetsperioderna** som rutor i en rad, med antal lediga pass på var och en.
  Flera perioder kan pågå samtidigt (snöproduktion och en tävling). Ett tryck
  byter vilket schema som visas.
- **Periodens kort**: namn, beskrivning (två rader, ett tryck visar hela) och
  det senaste i loggen.
- **Schemat** dag för dag. Lediga pass är blå och har knappen på raden. Passet
  som pågår just nu är markerat. Gamla pass är hopfällda under "Visa tidigare
  pass". Varje dag visar hur många pass som är lediga, eller "Fullt".
- **Urval**: Alla pass, Lediga, Mina.
- **Anmäla sig**: ett tryck per pass, inget "skicka"-steg. Namnet står direkt
  på raden som "väntar på 👍". Ångra finns både i kvittensen och på raden.
  Flera pass tar man genom att trycka på flera.
- **Ett tryck på en rad** öppnar passet: vilka som har det, vad admin skrivit
  att man ska tänka på, och knappen **Jag kan inte längre** för den som har
  passet.
- **Fler än som behövs**: på ett fullt pass finns "Jag kan också vara med".
  Admin avgör med tummen om det behövs en till.
- **Loggen**: alla kan läsa och svara. Varje inlägg visar vem som skrev, när
  och under vilket pass.

## Det admin ser

Admin ser samma schema som alla andra. Verktygen ligger på plats i schemat,
inte i en egen avdelning.

- **Att göra** överst: hur många anmälningar som väntar på tumme upp (med
  "👍 Alla" när de är flera) och hur många pass som saknar folk (med Påminn).
- **Tumme upp** ges direkt på raden. Den anmälde får en notis.
- **Ett tryck på ett pass** ändrar passet: syssla, hur många som behövs, och
  "att tänka på under passet" (visas för alla med en nål, till exempel
  "Kanonerna flyttas och startas"). Här tas också en person bort.
- **Lägg in någon för hand**: för den som ringde, sa det i stugan eller skrev
  i Facebook. Blir bekräftad direkt.
- **Ny arbetsperiod** i tre steg:
  1. *Vad?* Snöproduktion, evenemang eller arbetsdag, och en beskrivning.
  2. *När?* Början, slut och passlängd (2, 3 eller 4 timmar, eller ett enda
     pass). För snöproduktion ett förslag ur prognosen. Appen räknar ut hur
     många pass det blir.
  3. *Vilka?* Syssla och antal personer för alla pass på en gång, och om
     notis och mejl ska gå ut när perioden läggs ut. Enskilda pass ändras
     efteråt.
- **Meddela**: till alla anmälda i perioden, till alla volontärer eller till
  en person, som notis och mejl.
- **Dela länk i Facebook-gruppen**, så att de som ännu bara är där hittar
  schemat.

## Beslutat

- **Loggen är en per arbetsperiod**, inte en per pass (Kristian, 12 december
  2026). Inläggen märks med vilket pass de skrevs under, så att nästa person
  ser dem utan att öppna förra passet. Admins "att tänka på" sitter däremot
  på själva passet.
- **Förslaget provas först som skiss**, bland de andra förslagen, inte i den
  riktiga appen (Kristian, 12 december 2026).

## Begränsningar i skissen

Det här är sådant som ser ut att fungera i skissen men inte gör det.

- **Inget sparas.** Laddar man om sidan är allt tillbaka. Två personer ser
  inte varandras ändringar.
- **Ingen inloggning.** Knappen överst växlar mellan medlem och admin.
  Medlemmen är alltid samma påhittade person och admin heter alltid likadant.
- **Inga notiser och inga mejl skickas.** Kvittenserna säger "(exempel)".
- **Förslaget ur prognosen är en påhittad text.** Det är inte kopplat till
  Körfönstret.
- **Klockan står still** på lördag 12 december 19:20, så att exemplet ser
  likadant ut varje gång.
- **"+ Ny syssla"** och **"En person …"** under Meddela visar bara vad som är
  tänkt.
- **Vem som får skriva i loggen** kontrolleras inte. Tanken är att den som har
  eller har haft ett pass får skriva, och att vem som helst får svara.
- **En period går inte att ändra eller ta bort** efter att den lagts ut, och
  det går inte att lägga till enstaka pass i efterhand.
- **Skissen är en egen sida**, inte en del av Snökoll. Knappen Meny leder
  till de andra förslagen, och telefonens bakåtknapp lämnar sidan i stället
  för att stänga rutan som är öppen.
- **Exempeldatan**: schemat har samma form som det som stod i Facebook-gruppen
  9–12 december (dagar, klockslag, luckor och en anmälan som väntar), men alla
  namn är påhittade. Periodens beskrivning, loggens inlägg, noteringarna på
  passen och tävlingen 19 december är också påhittade: ingen text är hämtad ur
  gruppen.

## Begränsningar i själva förslaget

Sådant som inte går, eller som förslaget medvetet låter bli.

- **Messenger.** Tanken var att också kunna skicka meddelanden i Messenger. Så
  vitt vi vet får en app bara skriva i Messenger till den som själv har
  skrivit till sidan först, och inte till en grupps medlemmar. Det är inte
  kontrollerat mot Facebooks regler. Förslaget har i stället knappen som delar
  länken i gruppen.
- **Notiser kräver att appen är installerad** och att man tackat ja till
  notiser. Mejl når alla som har en adress i sin profil, men någon tjänst
  måste skicka dem – det finns ingen sådan i Snökoll i dag.
- **Namnen syns för alla inloggade**, som i Facebook-gruppen i dag. Det bör
  stå på integritetssidan.
- **Pass som inte går jämnt upp**: en period på 39 timmar med tretimmarspass
  ger tretton pass; går det inte jämnt blir sista passet kortare. Pass med
  egen längd (fredagens 21–01 i exemplet) får admin ändra för hand, och det
  finns inte i skissen än.

## Inte bestämt än

- **Vem är admin** för bemanningen – samma som i resten av Snökoll, eller en
  egen roll för dem som i dag ger tumme upp?
- **Ska varje anmälan behöva tumme upp**, eller räcker det för pass med mer
  folk än som behövs? Skissen kräver tumme för alla, som i Facebook.
- **Avanmälan sent.** Vad händer när någon lämnar ett bekräftat pass en timme
  innan? Förslaget: admin får notis direkt och passet blir ledigt.
- **Påminnelse före passet**, till exempel en notis två timmar innan.
- **När kylan uteblir**: ställa in eller flytta pass, och säga till dem som är
  anmälda.
- **Byta pass** med varandra utan att gå via admin.
- **Statistik**: hur många pass var och en tagit under säsongen.

## Det som redan finns i Snökoll

- **Rutan Bemanning** finns i startmenyn och syns för alla roller: volontärer,
  medlemmar och administratörer. I dag leder den till en sida som säger att
  funktionen kommer.
- **Notisvalet Bemanning** finns under Min profil, avstängt tills man själv
  slår på det. Inga notiser skickas för det än.
- **Inget annat är byggt.** Hur passen sparas, vem som får skriva vad och
  vilka notiser som går ut bestäms först när förslaget är godkänt.

## För den som ändrar skissen

Det här avsnittet står bara här, inte i skissen.

- **Inga riktiga namn och inga texter ur gruppen i
  `forslag/bemanning.html`.** Den första skissen hade schemat ur
  Facebook-gruppen med riktiga personer, och flera texter stod ordagrant som i
  gruppen: periodens beskrivning, ett inlägg i loggen, påminnelsen under
  Meddela och noteringarna på passen. Filen ligger öppet på förhandslänken.
  Alla namn är därför utbytta mot påhittade (för- och efternamn med vinterord,
  så att det syns att de är påhittade), och texterna är skrivna om med egna
  ord. Schemats form är kvar. Lägg aldrig in ett riktigt namn eller ett
  riktigt inlägg. Namnen vakar ett prov över; texterna går inte att prova
  utan att skriva in dem, så de får läsas vid varje ändring.
- **Utseendet är Snökolls**: färgerna, korten, topplisten med Meny, rutan
  nerifrån, och linjeikoner i stället för emoji (utom 👍, som är själva
  bekräftelsen). Stilarna är kopierade in i filen; den har inga beroenden och
  delar ingenting med `app/index.html`.
- **Upplägget är oförändrat** mot den första skissen: listan dag för dag,
  "Jag tar det" på raden, 👍 för bekräftelse, Dina pass respektive Att göra
  överst, arbetsperioderna som rutor, loggen per period och ny arbetsperiod i
  tre steg.
- **Lediga pass räknas som pass, inte platser.** Den första skissen räknade
  ett pass som behöver två personer som två lediga, så att tävlingen med tre
  pass hade "5 lediga pass".
- **Orden i planen är äldre.** `plan-utbyggnad.md`, avsnitt 7, skissade
  grenar i databasen med ordet "tillfälle". Förslaget säger "arbetsperiod".
  Datamodellen och reglerna bestäms när förslaget är godkänt, och då ska
  orden bli desamma överallt.
- **Provat 13 december** i förhandsvisningen på datorn, i 320, 360, 375 och
  412 punkters bredd, liggande (844 × 390) och brett: båda rollerna klickade
  igenom (anmäla sig, ångra i kvittensen och på raden, tumme upp, 👍 Alla,
  öppna och ändra ett pass, lägga in och ta bort en person, loggen med
  inlägg och svar, Meddela, ny arbetsperiod i tre steg), också med långa ord
  utan mellanslag. Inget sticker ut och konsolen är tom. Inte provat i en
  riktig telefon.
- **Utlagt på förhandslänken 13 december 07:22**, efter Kristians ja:
  https://snoprognos--forslag-j8293s4x.web.app/bemanning.html (gäller till
  12 januari). Kontrollerat utifrån: samma fil som i repot, och Snökoll är
  orört.
