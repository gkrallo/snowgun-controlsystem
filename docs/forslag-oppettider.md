# Öppettider och stängningar – beskrivning av förslaget (förslag 9)

Förslag från 13 december 2026. Hör ihop med den klickbara skissen
`forslag/oppettider.html`, som nås från förslagens startsida
(`forslag/forslag.html`) och läggs ut på förhandslänken, aldrig under `app/`
(se [`forslag-forarvy.md`](forslag-forarvy.md), "Dela förslagen med
förarna"). Skissen visar hur det är tänkt att se ut och kännas; ingenting i
den sparas eller skickas, och all data i den är påhittad.

**Samma avsnitt står i skissen, bakom "Om förslaget"**, där utan filnamn och
kodord. Ändras den ena ska den andra ändras; ett prov i `test/sw.test.mjs`
jämför rubrikerna.

Ingenting i `app/`, `publik/`, reglerna eller funktionerna är ändrat för
förslaget.

## Varför

Spåret stängs ibland utanför de ordinarie tiderna: för snöproduktion,
snöbrist, ett evenemang eller pistning. Exemplet i skissen är ett sådant
fall: stängt från lördag 20:00 till tisdag 06:00 för snöproduktion.

I dag går det bara att säga på Spårkartan genom att skriva ett meddelande på
anslagstavlan. Då säger sidan emot sig själv: meddelandet säger stängt,
medan raden under fortfarande säger "Öppettid nu · 06–22" och skidvädret
föreslår bästa tiden att åka.

## Så fungerar det i dag

Kontrollerat i koden 13 december 2026.

- **Öppettiden är ett fast tal i Spårkartans kod**, 06–22
  (`OPPET={fran:6, till:22}` i `publik/rakna.js`). Den går bara att ändra
  genom att ändra koden och lägga ut sidan igen.
- **Talet styr fyra saker på Spårkartan**: raden om läget ("Öppettid nu ·
  06–22" eller "Stängt för natten", `lageText`), rutan Öppet under kartan
  (`ritaFakta` i `sida.js`), skidvädret (timmarna utanför märks som stängda,
  dagens delar räknas från öppning till stängning och bästa tiden föreslås
  aldrig då; `vader.js` och `prognos.js`) och åkaren på kartan.
- **Snökoll vet ingenting om öppettider.** Det finns ingen inställning i
  appen, i databasens regler eller i funktionerna som skickar notiser.
  Planeringsförslaget (förslag 3) har egna, påhittade tider, 08–21.
- **Anslagstavlan** (Admin → Anslagstavlan, och Efter passet för den som får
  mäta) är korta meddelanden, högst 240 tecken, med en tid då de börjar
  visas och en då de tas ned (`/publikt/anslag/{id}`: `text`, `fran`,
  `till`, `t`). De står överst på Spårkartan under "Från snögruppen", högst
  fem åt gången med det äldsta först, och försvinner av sig själva.
  Administratörer och de som får mäta med pistmaskinen kan skriva (reglerna
  sedan 9 december). Gäster som slagit på notiser får en notis när ett
  meddelande börjar visas, en gång (`gastvakt`), och en administratör kan
  dela det till Facebook.
- **En stängning är alltså ett meddelande som någon skriver för hand**, och
  inget annat på sidan känner till den.

Två saker i bilden före kontrollen stämde inte: öppettiderna finns, men som
ett fast tal i gästsidans kod och inte som en inställning, och gästsidan är
`publik/index.html` (med `rakna.js` och `sida.js`), inte en fil under `app/`.

## Grundtanken

- **Ordinarie tider** ställs in en gång, till exempel 06–22 alla dagar.
- **En stängning** är en avvikelse från dem: en anledning, om den gäller
  hela spåret eller delar av det, när den börjar och när spåret öppnar igen.
  Fallet i exemplet är en enda stängning av hela spåret, lördag 20:00 till
  tisdag 06:00.
- **Raden överst på Spårkartan räknas fram** ur de två. Ingen skriver
  "stängt" för hand: appen skriver texten, och stängningen går ut av sig
  själv när tiden är inne.

Allt ligger på anslagstavlan, där meddelandena till gästerna redan skrivs,
och inte i en ny flik.

## Det administratören gör

- **Spåret just nu** står överst på anslagstavlan: samma rad som gästerna
  ser, ord för ord.
- **Stäng spåret** är en ruta med fyra val: *Anledning* (Snöproduktion,
  Snöbrist, Evenemang, Pistning, Annat eller Säsongen är slut), *Gäller*
  (hela spåret eller
  delar av spåret), *Stänger* (nu, eller en dag och ett klockslag) och
  *Öppnar igen* (en dag och ett klockslag, eller Vet inte än).
- **Hela spåret eller delar av spåret.** Vilka delar behöver inte anges; den
  som vill säga det skriver det i den egna raden. Pistning gäller alltid
  hela spåret, och där finns inget val.
- **Säsongen är slut** är en egen anledning: hela spåret och ingen
  öppningstid. Spåret står som stängt för säsongen tills någon trycker Öppna
  spåret igen.
- **Appen skriver texten**: "Stängt för snöproduktion från lördag 20:00.
  Öppnar tisdag 06:00.", eller "Delar av spåret stängda för ett evenemang
  från lördag 10:00. Hela spåret öppet igen lördag 14:00." Administratören
  kan lägga till en egen rad, högst
  120 tecken. Rutan visar hur raden på Spårkartan kommer att se ut, före och
  under stängningen, innan något sparas.
- **Öppna nu** avslutar en stängning i förtid, med två tryck (Öppna hela
  nu när delar är stängda). **Förläng**
  flyttar öppningen, ett dygn i taget eller till en vald tid. En stängning
  utan öppningstid har i stället Sätt öppningstid.
- **Stängningar**: listan med den som pågår och de som kommer. En kommande
  går att ändra eller ta bort. De som varit ligger kvar under "Tidigare".
- **Ordinarie öppettider** är en rad med knappen Ändra.
- **Meddelanden** fungerar som i dag, för sådant som inte är en stängning.

## Det gästen ser

En rad överst på Spårkartan, med en prick i färg:

| Läge | Prick | Raden | Under raden |
|---|---|---|---|
| Öppet | grön | Öppet till 22 | – |
| Stänger snart (samma dag som en stängning börjar) | gul | Stänger 20 i kväll – snöproduktion | Öppnar igen tisdag 06:00. Sista timmen också "45 minuter kvar." |
| Stängt | röd | Stängt – öppnar tisdag 06 | Snöproduktion pågår. Sedan den egna raden. |
| Stängt utan öppningstid | röd | Stängt tills vidare | Vi säger till här när spåret öppnar igen. |
| Delvis öppet (delar av spåret är stängda) | grön och gul | Delvis öppet till 22 | Delar av spåret stängda för ett evenemang. Hela spåret öppet igen lördag 14:00. Sedan den egna raden. |
| Natt | grå | Stängt för natten – öppnar 06 | – |
| Säsongen är slut | grå | Stängt för säsongen | Vi säger till här när spåret öppnar igen. Sedan den egna raden. De ordinarie tiderna visas inte. |

- **Förvarning**: en stängning som börjar inom sju dygn står under raden
  redan dagarna innan, med appens text.
- **De ordinarie tiderna** står alltid under raden.
- **När inget är spårat** står stängningen först, och "Inget är spårat just
  nu" efter den.
- **Är delar stängda räknas spåret som öppet.** Bara en stängning av hela
  spåret ger "Stängt".

## Finesser

- **Stängningen går ut av sig själv.** Ingen behöver komma ihåg att ta ned
  något.
- **Öppningen följer de ordinarie tiderna.** Slutar en stängning mitt i
  natten öppnar spåret vid nästa ordinarie öppning, och det är den tiden
  gästen får se.
- **Förvalen passar det vanliga fallet**: öppnar igen nästa morgon, och vid
  snöbrist "Vet inte än".
- **Administratören ser gästens rad** innan stängningen sparas, och hela
  tiden överst på anslagstavlan.
- **Ångra** finns i kvittensen efter varje ändring, och Öppna nu och Ta bort
  kräver två tryck.
- **Delar av spåret kan stängas utan att säga vilka.** Raden säger att
  delar är stängda, och spåret står kvar som öppet.
- **Flera stängningar** kan ligga inlagda samtidigt, men inte över varandra.
- **Notis till gästerna** när spåret stängs, alltså när stängningen börjar,
  och igen om öppningstiden ändras medan det är stängt, för dem som slagit
  på notiser på Spårkartan. En kryssruta stänger av det. I förväg upplyser
  man med ett vanligt meddelande på anslagstavlan.
- **Dela till Facebook** med appens text, på samma sätt som meddelandena
  delas i dag.
- **Påminnelse till administratörerna** när en stängning utan öppningstid
  har legat tre dygn, så att "Stängt tills vidare" inte blir stående av
  glömska. Den upphör när administratören har sagt att säsongen är slut.
- **Tidigare stängningar sparas**, så att det i efterhand går att se hur
  många dagar spåret var stängt och varför.
- **Förklaringarna ligger bakom frågetecken**, inte som text i vyn.

## Beslutat

- **Förslaget görs först som en klickbar skiss**, bland de andra förslagen,
  och ingenting byggs in i den riktiga appen i det här steget (Kristian,
  13 december 2026).
- **En stängning gäller hela spåret eller delar av det**, och det är ett val
  när stängningen läggs in. Vilka delar som är stängda, och hur mycket,
  varierar och behöver inte anges: det räcker som upplysning (Kristian,
  13 december 2026).
- **Evenemang har båda fallen**: ibland är delar av spåret öppna, ibland
  stängs hela. Detsamma kan gälla snöproduktion (Kristian, 13 december
  2026).
- **Pistning gäller hela spåret** när den läggs in. Den görs i stort sett
  alltid efter stängning, så den behövs sällan (Kristian, 13 december 2026).
- **Är delar stängda står det "Delvis öppet till 22"** på Spårkartan
  (Kristian, 13 december 2026: "Delvis öppet till 22 är bra, behåll det").
  Pricken i grönt och gult är skissens val; den nämnde han inte.
- **Valet "Delar av spåret" finns för alla anledningar utom pistning**,
  alltså också för snöbrist och annat (Kristian, 13 december 2026: "Valet
  delar av spåret för alla utom pistning är bra").
- **Bara administratörer får stänga spåret** (Kristian, 13 december 2026:
  "Bara administratörer ska få stänga spåret"). De som får mäta med
  pistmaskinen skriver meddelanden på anslagstavlan som i dag, men lägger
  inte in stängningar.
- **Också de ordinarie öppettiderna ändras bara av administratörer**
  (Kristian, 13 december 2026: "ja även ordinarie öppettider gäller bara för
  admin").
- **En notis när spåret stängs** (Kristian, 13 december 2026: "En notis när
  spåret stängs"). Den går när stängningen börjar, inte när den läggs in.
- **Ingen notis går när en stängning läggs in i förväg** (Kristian,
  13 december 2026: på frågan om det stämmer svarade han "Ja, stämmer").
  Det ersätter det tidigare svaret samma dag, att notisen skulle gå både
  när stängningen läggs in och när den börjar.
- **I förväg upplyser man med ett vanligt meddelande på anslagstavlan**
  (Kristian, 13 december 2026: "Om man vill upplysa i förväg så kan en
  vanlig anteckning användas"). Gäster med notiser får en notis när
  meddelandet börjar visas, som i dag.
- **Raden på Spårkartan förvarnar fortfarande** (Kristian, 13 december 2026:
  "Raden förvarnar fortfarande"): den säger upp till sju dygn i förväg att
  spåret stänger. Det är ingen notis.
- **En notis går också när en pågående stängning förlängs och när spåret öppnas igen**
  (Kristian, 13 december 2026: "notis vid förlängning och öppning är bra").
- **Stängningen står först när inget är spårat**, före "Inget är spårat just
  nu" (Kristian, 13 december 2026: "Stängningen ska stå först när inget är
  spårat").
- **En stängning utan öppningstid påminner administratörerna efter några
  dygn**, men påminnelserna ska upphöra när säsongen är slut (Kristian,
  13 december 2026: "En påminnelse efter några dygn kan vara bra, dock
  behöver det ju upphöra när säsongen är slut").
- **Administratören säger när säsongen är slut** (Kristian, 13 december
  2026: "Administratören säger när säsongen är slut"). Appen gissar inte
  efter datum eller väder.
- **Påminnelsen kommer efter tre dygn** (Kristian, 13 december 2026: "tre
  dygn är bra").
- **Påminnelsen kommer igen var tredje dygn** (Kristian, 13 december 2026:
  "Påminnelsen var tredje dygn är bra"), tills någon sätter en tid, öppnar
  spåret eller säger att säsongen är slut.
- **"Säsongen är slut" är en egen anledning i rutan Stäng spåret**
  (Kristian, 13 december 2026, efter att ha fått den inritad i skissen:
  "Säsongen är slut som egen anledning är bra"). Så säger administratören
  det. Skissen visar den utan öppningstid och med raden "Stängt för
  säsongen", och säsongen börjar igen när någon öppnar spåret; de delarna
  nämnde han inte särskilt. Ingenting i Snökoll vet i dag när säsongen
  slutar; bryggan räknar bara säsongens vatten från 1 augusti.

Kristians svar på de tre frågorna skissen först visade som öppna, i hans
egna ord (skiljetecken tillagda och ett stavfel rättat): "Vid evenemang så
har vi faktiskt båda fallen, ibland är delar av
spåret öppet, vilket kan variera hur mycket så det behöver inte specas bara
som info. Ibland stänger vi dock hela så kanske ett val hela eller delar.
Det samma kanske kan gälla även snöproduktion där vi kanske stänger vissa
delar (utan att vilja precisera). Pistning gäller hela spåret om det
inträffar, det görs dock i stort sett alltid efter stängning."

## Begränsningar i skissen

Det här är sådant som ser ut att fungera i skissen men inte gör det.

- **Inget sparas.** Laddar man om sidan är allt tillbaka. Två personer ser
  inte varandras ändringar.
- **Ingen inloggning.** Knappen överst växlar mellan administratören och
  gästen.
- **Inga notiser skickas och inget delas.** Kvittenserna säger "(exempel)".
- **Klockan är skissens egen.** Den börjar lördag 12 december 14:00, flyttas
  med knapparna överst och går inte av sig själv.
- **Spårkartan är en förenklad bild.** Kartan, vädret, spårningen och
  snötemperaturen är påhittade rutor. Pistmaskinen och läget "Inget är
  spårat just nu" visas inte.
- **Meddelanden**: "+ Nytt meddelande" visar bara en text. Den delen finns
  redan i Snökoll.
- **Tiderna väljs i halvtimmar**, och dagarna två veckor framåt.
- **Skissen är en egen sida**, inte en del av Snökoll. Knappen Meny leder
  till de andra förslagen, och telefonens bakåtknapp lämnar sidan i stället
  för att stänga rutan som är öppen.
- **Exempeldatan är påhittad**: stängningen för snöproduktion, evenemangen
  6 och 19 december och meddelandet om kaffe i värmestugan.
- **Påminnelsen visas inte** i skissen.

## Begränsningar i själva förslaget

Sådant som inte går, eller som förslaget medvetet låter bli.

- **Vilka delar som är stängda visas inte.** Raden säger bara att delar är
  stängda. Kartan visar det inte, och det som står i den egna raden är det
  enda gästen får veta.
- **Är delar stängda räknas spåret som öppet** i allt annat på sidan:
  öppettiden, skidvädret och bästa tiden att åka.
- **Samma ordinarie tider alla dagar.** Andra tider på helgen finns inte.
- **Raden säger vad klubben har bestämt, inte om det går att åka.** Om
  spåret är spårat visas för sig, som i dag.
- **Sidan stoppar ingen.** Den som inte tittar på Spårkartan märker
  ingenting, och notiser når bara dem som slagit på dem. En skylt vid spåret
  behövs fortfarande.
- **Någon måste lägga in stängningen.** Appen vet inte själv att kanonerna
  ska gå.
- **"Vet inte än" ligger kvar** tills någon öppnar spåret eller sätter en
  tid. Påminnelsen hjälper minnet, men öppnar ingenting själv.

## Inte bestämt än

Ingenting just nu. Alla frågor som skissen har ställt är besvarade och står
under Beslutat. Det som behöver bestämmas när förslaget byggs står under Om
förslaget antas.

## Om förslaget antas

Skrivet innan bygget började. Sedan 13 december 2026 finns data, regler,
räkningen, Snökoll och Spårkartan i repot, och de är utlagda;
notiserna och påminnelsen är byggda men inte utlagda. Läget står i `CLAUDE.md`. Det
här är vad som behöver ändras i de riktiga delarna, och i vilken ordning
det hänger ihop.

- **Data.** De ordinarie tiderna och stängningarna måste ligga i den öppna
  delen av databasen, bredvid meddelandena, eftersom Spårkartan läser utan
  inloggning. Ett tänkbart utseende:

      /publikt/oppet/ord              { fran: 360, till: 1320, t }
      /publikt/oppet/stangning/{id}   { orsak, omf, fran, till, rad, t }

  `ord` är minuter från midnatt i svensk tid. `fran` och `till` på en
  stängning är ögonblick; saknas `till` betyder det "vet inte än". `orsak`
  är ett av fem ord, `omf` är `hela` eller `delar` (pistning bara `hela`),
  och `rad` är den egna raden, högst 120 tecken. Vilka delar som är stängda
  sparas inte. **Aldrig
  vem som stängde, och inget annat om en person**: det som står här kan vem
  som helst läsa. Det blir en femte sak under `/publikt`, så hård regel 6 i
  `CLAUDE.md` och "Den publika delen" i `rtk-datamodell.md` ska skrivas om
  samtidigt. Det handlar om några hundra byte.
- **Regler** (`firebase/database.rules.json`): bara administratörer skriver
  (se "Beslutat"; anslagen bredvid skrivs också av dem som får mäta, så
  regeln kan inte kopieras därifrån), nyckeln enligt samma mönster som för
  anslagen, vilka
  anledningar som finns, att `omf` är ett av två ord och `hela` för
  pistning, att öppningen ligger efter stängningen, radens
  längd och `$annat: false`. Prov i `test/regler.test.mjs`, också "det appen
  själv skriver", och baklänges. Provet som kräver att `/publikt` är det
  enda som går att läsa utan inloggning ska gå igenom oförändrat.
- **Snökoll** (`app/index.html`): kortet Spåret just nu och rutan Stäng
  spåret i vyn `anslag` (`anslagHTML`), `window.pubSkriv` måste släppa
  igenom de nya adresserna, två tryck med `tvaTryck`, förklaringarna i
  `HJALP`, rutan anmäld till historiken (`arkIn`, `arkUt`), data i
  `onclick` genom `jsArg()`, exempel i `?demo` och allt mätt i telefonbredd.
  Vem som ser och får skriva avgörs i `farSe()` och `farSkriva()`: bara
  administratörer. I Efter passet, där de som får mäta skriver meddelanden
  (`farAnsla`), ska rutan Stäng spåret inte finnas.
- **Spårkartan** (`publik/`): det fasta talet `OPPET` byts mot det som står
  i databasen, med 06–22 kvar som reserv tills något är inställt. Raden om
  läget, rutan Öppet, skidvädret (stängda timmar och bästa tiden) och åkaren
  ska alla följa stängningarna av hela spåret. Är bara delar stängda ändras
  raden om läget, och resten står kvar som öppet. Går databasen inte att
  läsa ska det stå
  "Okänt", inte "Öppet": gamla eller saknade uppgifter får aldrig se färska
  ut. Nya knappar i `?demo`, och prov i `test/sparkarta.test.mjs` och
  `test/vader.test.mjs`.
- **Överst på Spårkartan.** I dag går "Inget är spårat just nu" före
  öppettiden i raden om läget (`lageText` i `publik/rakna.js`). Stängningen
  ska stå före det.
- **Räkningen på ett ställe.** Vad som gäller en viss tid (öppet, stänger
  snart, stängt, när det öppnar) behövs på tre ställen: i appen, på
  Spårkartan och i funktionen som skickar notiser. De tre måste räkna lika,
  i svensk tid också över bytet till sommartid, och ett prov ska jämföra
  dem.
- **Notiser** (`functions/gast.js`, `gastvakt`): en ny sorts notis för
  stängningar, med appens text (notiser rymmer 180 tecken i dag). Den går
  när stängningen börjar, inte när den läggs in. Vakten går var femte minut
  och måste minnas vilka stängningar den har skickat för, som den minns
  anslagen i dag, så att ingen notis går två gånger. En stängning som tas
  bort eller flyttas innan den börjat får inte ge en notis vid den gamla
  tiden. Notisen om
  nyspårat spår, som nämner vädret klockan 06 nästa morgon, ska inte bjuda
  in till en morgon då spåret är stängt.
- **Påminnelsen**: en notis till administratörerna, som den som går när
  någon söker behörighet (`ansokanvakt` i `functions/`), när en stängning
  utan öppningstid har legat tre dygn, och sedan var tredje dygn.
  Funktionen måste minnas när den
  senast påminde. Den upphör när administratören har sagt att säsongen är
  slut. Det sägs med anledningen "Säsongen är slut", som sparas som en
  stängning bland de andra: ett sjätte ord i `orsak`, och ingen ny gren
  behövs. Påminnelsen går till
  administratörer, aldrig till gästerna.
- **Integritetssidan** (`app/integritet.html`) behöver inte ändras så länge
  ingenting om en person sparas. Sparas vem som stängde ska texten ändras i
  samma utgåva.
- **Ordningen**: reglerna först, sedan funktionerna och appen, och
  Spårkartan sist, så att den aldrig läser något som inte finns.
- **Senare, inte nu**: en arbetsperiod för snöproduktion i Bemanning
  (förslag 8) kan fråga "Ska spåret stängas under tiden?" och lägga in
  stängningen.

## För den som ändrar skissen

Det här avsnittet står bara här, inte i skissen.

- **Inga namn och inga texter ur gruppen i `forslag/oppettider.html`.**
  Filen ligger öppet på förhandslänken. Skissen nämner inga personer alls,
  och den egna raden och meddelandet om kaffe är påhittade.
- **Exemplets dag** är lördag 12 december 20:00 till tisdag 15 december
  06:00. Skissen hade först söndag 20:00: Kristian skrev "igår" söndag
  13 december, och uppdraget läste det som söndagen. Rättat samma dag.
  Dagen står på tre ställen i skissen (`START`, `STUNDER` och stängningen i
  `STANG`), i beskrivningens exempel och i proven.
- **Utseendet**: administratörens del har Snökolls färger, kort och ruta
  nerifrån, och gästens del Spårkartans, ljus eller mörk efter telefonens
  inställning som den riktiga sidan. Stilarna är kopierade in i filen; den
  har inga beroenden och delar ingenting med `app/index.html` eller
  `publik/`.
- **Räkningen** står i fyra funktioner: `nastaOppning`, `nastaStangning`,
  `status` (raden) och `mening` (appens text). Förhandsvisningen i rutan
  räknar med samma funktioner på en låtsad lista (`medLista`).
- **Hela eller delar** (13 december, efter Kristians svar): varje stängning
  har `omf`, och `hel()` avgör. Bara en stängning av hela spåret räknas i
  `stangdAv`, `nastaOppning` och `nastaStangning`; en som gäller delar
  hittas av `delvisAv` och ger läget `delvis`. Pistning har `baraHela` i
  `ORSAKER`, och `omfNu()` tvingar då `hela`. Exemplet har ett evenemang
  lördag 19 december 10–14 där delar är stängda, och skissens klocka en
  knapp dit ("lör 19/12").
- **Säsongen är slut** (13 december, beslutat av Kristian som egen
  anledning): anledningen `sasong` i `ORSAKER`, alltid hela spåret och utan
  öppningstid. `sasongAv` går före alla andra stängningar i `status`, som då
  ger läget `sasong` ("Stängt för säsongen", grå prick, utan raden om
  ordinarie tider). Den krockar inte med stängningar som redan är inlagda,
  och avslutas med Öppna spåret igen.
- **Knappen i kortet Spåret just nu** beror på läget: Stäng spåret när inget
  är inlagt i dag, Ändra stängningen när en börjar senare samma dag (annars
  lägger man en ny ovanpå och får nej), och Öppna nu och Förläng när det är
  stängt. På natten heter Öppna nu "Avsluta stängningen", eftersom spåret
  ändå inte öppnar förrän på morgonen.
- **Provat 13 december** i förhandsvisningen på datorn, i 320, 360, 375 och
  412 punkters bredd: båda delarna klickade igenom (skissens klocka, ny
  stängning med alla anledningar, nu och senare, vet inte än, en öppning på
  natten, egen rad med 120 tecken utan mellanslag, ändra, ta bort och ångra,
  dela, förläng, öppna nu och ångra, avsluta på natten, ordinarie tider,
  alla frågetecken och Om förslaget). Inget sticker ut och konsolen är tom.
  Gästens del sedd i ljust och mörkt. Inte provat i en riktig telefon.
- **Provat igen 13 december**, efter valet hela eller delar, i samma fyra
  bredder: skissens klocka på lördag 19/12 (delvis öppet, hos
  administratören och gästen), en ny stängning med Evenemang och Delar av
  spåret, Pistning (inget val), Snöproduktion med delar sparad, Öppna hela
  nu, de två frågetecknen och Om förslaget med alla avsnitt öppna. Inget
  sticker ut och konsolen är tom. De nya proven är provade baklänges (åtta
  försämringar, alla fälls). Resten av klickgenomgången från första varvet
  gjordes inte om.
- **Utlagt på förhandslänken 13 december 10:44** (Kristians ja), med valet
  hela eller delar. Kontrollerat utifrån: skissen, förslagslistan och två
  av de äldre förslagen är samma filer som i repot, roten leder till
  förslagslistan, och Snökoll är orört (samma fil före och efter, och
  skissen svarar 404 på Snökolls och Spårkartans adresser). Inte sett i en
  riktig telefon.
- **Utlagt på nytt efter varje senare beslut 13 december** (Kristians ja
  varje gång), från huvudmappen så att det utlagda är samma filer som i
  main, och kontrollerat utifrån på samma sätt. Anledningen "Säsongen är
  slut" och kvittensen om notisen är klickade igenom i telefonbredderna
  och provade baklänges; påminnelsen visas inte i skissen.
