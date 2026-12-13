# Meta-appen för Facebook-inloggning i Snökoll

Skriven 8 december 2026, omskriven 13 december 2026 som en guide i etapper.
För dem som ska skapa och sköta appen hos Meta. Ingen programmering behövs.
Hör ihop med [`plan-utbyggnad.md`](plan-utbyggnad.md), avsnitt 4, och
[`roller-och-atkomst.md`](roller-och-atkomst.md).

**Facebook-inloggningen är lagd åt sidan (Kristians beslut 13 december
2026, sent):** "bygg för epost och lösenord, vi skippar facebook och apple".
Skälet står under "Vad publiceringen kräver": för att öppna appen för andra
än dem som har en roll i den kräver Meta mycket sannolikt verifiering av
klubben som organisation och en granskning av appen, och det Kristian ville
lösa var att den som saknar Google-konto ska kunna logga in. Det löses med
e-post och lösenord, se [`roller-och-atkomst.md`](roller-och-atkomst.md),
"E-post och lösenord". Så här står det nu:

- Meta-appen `Snökoll` finns kvar, **opublicerad**, med etapp 1 och 2
  gjorda. Den gör ingenting så länge Facebook inte är påslaget i Firebase.
  Om den ska ligga kvar eller tas bort är Kristians sak.
- Etapp 3–6 är **inte gjorda och ska inte göras** utan ett nytt beslut.
  Facebook är inte påslaget i Firebase-konsolen.
- Provlänken `?prova=facebook` är borttagen ur appen. `FACEBOOK_PA` är
  `false`, och knappen syns inte för någon.
- Sidorna `integritet.html` och `villkor.html` gäller ändå, och deras
  adresser står kvar hos Meta.

Resten av dokumentet är guiden som den skrevs, kvar som underlag om frågan
kommer tillbaka.

**Läget tidigare 13 december 2026:** guiden är skriven och avstämd mot Firebases och
Metas sidor samma dag. **Etapp 1 är gjord av Kristian samma kväll:** appen
`Snökoll` finns hos Meta och står som Opublicerat. **Etapp 2 är också
gjord.** Inget är gjort i Firebase-konsolen. Provlänken i etapp 4 är byggd i grenen
`claude/facebook-inloggning-3062d1` men inte utlagd. Etapperna bockas
av sist i dokumentet, och det som visar sig se annorlunda ut hos Meta rättas
här efter hand.

### Så ser Metas panel ut (Kristians skärmbild 13 december)

Panelen är delvis på svenska. Vänstermenyn: **Översikt**, **Required
actions**, **Användningsfall** (i Metas texter "Use cases"), **Review**,
**Publicera** (med märket **Opublicerat**), **App settings**, **App roles**
och **Aviseringsinkorg**. På Översikt står rutan "Appanpassning och krav"
med fem rader: *Customize the Authenticate and request data from users with
Facebook Login use case*, *Review and complete testing requirements*,
*Business verification*, *App Review* och *Check that all requirements are
met, then publish your app*. Raderna Business verification och App Review
finns alltså i panelen också för en app som bara ber om namn och e-post; vad
de kräver står när man öppnar dem (etapp 2, först).

## Vilka som gör vad

| Person | Roll hos Meta | Gör |
|---|---|---|
| Kristian Pettersson | äger appen (skapar den, och blir då administratör) | etapp 1–6 |
| Fredrik Holmdal | administratör | blir utvecklare hos Meta (etapp 1, steg 1–4), tackar ja till inbjudan i etapp 5, och delar på den årliga skötseln |
| Fredrik Rapp | administratör | som ovan |

Tre administratörer är med flit. En app utan administratör går inte att
sköta, och Metas årliga genomgång (sist i dokumentet) måste göras av någon
av dem.

## Vad det här är

För att folk ska kunna logga in i Snökoll med sitt Facebook-konto kräver
Meta att Snökoll finns registrerad hos dem som en "app". Det är inte en app
man laddar ner, utan en rad i Metas register som säger vem som står bakom
inloggningen, vad den ber om (namn och e-postadress, inget annat) och var
integritetstexten finns.

Appen hör inte ihop med klubbens Facebook-sida, och den som sköter sidan
blir inte administratör av sig själv. Att publicera på klubbens sida från
Snökoll är en annan sak och ingår inte här.

## Hur säkert det som står här är

Metas sidor för utvecklare gick att läsa 13 december 2026, men deras
kontrollpanel syns bara inloggad, och den byter utseende ofta. Därför tre
sorter i guiden:

- **Läst hos Meta eller Firebase 13 december:** står utan märkning.
- **(ur minnet)**: så har det sett ut, men det är inte läst i dag.
- **(syns bara inloggad)**: ingen sida säger det; Kristian ser det i panelen.

Leta efter saken, inte efter exakt den knappen. **Står det något om
verifiering av företag ("Business verification", "Verification required")
eller granskning ("App Review") som inte går att hoppa över: stanna, skriv av
vad det står, och gör inget mer hos Meta innan det är utrett.**

### Det som kan ta tid, sagt i förväg

- **Verifiering och granskning.** Att öppna appen för folk utan roll i den
  kräver med stor sannolikhet att en registrerad organisation verifieras
  hos Meta, och att appen skickas in för granskning. Se "Vad publiceringen
  kräver" före etapp 5. Det tar veckor, inte dagar, och det är klubben som
  verifieras, inte Kristian.
- **Telefonnummer och e-post** bekräftas med en kod när man blir utvecklare.
- **Kontaktadressen `info@pettersson.app`** måste gå att läsa: dit skriver
  Meta, också den årliga påminnelsen.
- **Ikonen.** `app/kanon-512.png` är 512 × 512 punkter. Vill Meta ha
  1024 × 1024 (ur minnet står det så vid fältet) görs en större.
- **Användarvillkor.** Metas sida om grunduppgifterna säger att en adress
  till användarvillkor ("Terms of Service URL") krävs för att öppna appen.
  Sidan är skriven 13 december, `app/villkor.html`, och adressen blir
  `https://snow.pettersson.app/villkor.html`. Den finns först när appen
  lagts ut (etapp 4), och fylls i hos Meta då. Texten talar för klubben och
  är Kristians att godkänna.

## Så beter sig inloggningen i Snökoll

Läst i koden (`app/index.html`), reglerna och Firebases sidor 13 december.
Inget av det är sett med en riktig Facebook-inloggning än.

- **En ny person** som loggar in med Facebook får ett konto hos Firebase men
  kommer inte in. Hen ser sidan Sök behörighet, skickar en ansökan, och en
  administratör godkänner den som volontär eller medlem (Admin →
  Ansökningar). Då hamnar kontot under `/atkomst` och appen öppnas av sig
  själv. Att bli administratör går aldrig med Facebook.
- **Den som redan loggat in med Google och trycker på Facebook med samma
  e-postadress** kommer inte in den vägen. Firebase svarar att adressen
  redan har ett konto, och Snökoll säger "Du har redan loggat in med Google
  med den adressen. Logga in med Google." Kontona slås aldrig ihop, med
  flit. Google-kontot och medlemskapet påverkas inte. **Det betyder att
  dagens medlemmar inte får någon nytta av Facebook-knappen inifrån
  Messenger**, om deras Facebook har samma adress som deras Google: de måste
  fortfarande öppna Safari eller Chrome. Facebook-knappen är till för nya
  personer.
- **Har Facebook-kontot en annan adress än Google-kontot** blir det två
  olika konton i Snökoll. Facebook-kontot har ingen åtkomst förrän det sökt
  och godkänts för sig.
- **Åt andra hållet:** den som först kommit in med Facebook och senare
  loggar in med Google på samma adress. Är adressen en @gmail.com tar Google
  över kontot: Facebook kopplas bort från det, och nästa försök med
  Facebook ger samma besked som ovan. Kontot ska vara detsamma och
  behörigheten finnas kvar (ur minnet; Firebases sida säger inte uttryckligen
  att kontots id behålls, så det provas i etapp 4). Är adressen inte en
  @gmail.com nekas Google-inloggningen i stället, och personen fortsätter
  med Facebook.
- **Facebook-konto utan e-postadress**, eller den som bockar ur e-post i
  Facebooks ruta: inloggningen går ändå (ur minnet; Firebases sidor säger
  inget om det). Kontot saknar adress, ansökan visar bara namnet, och
  åtkomsten sitter på kontots id, inte på adressen. Reglerna och proven har
  det fallet.
- **Adressen från Facebook räknas aldrig som bekräftad** av Firebase.
  Medlemslistan (`/members`) kräver Google och bekräftad adress, så en rad
  där hjälper aldrig ett Facebook-konto.
- **Fönster eller samma flik:** på telefon går inloggningen i samma flik
  (omdirigering), på dator i ett eget fönster. På `snow.pettersson.app` går
  den via appens egen adress, `https://snow.pettersson.app/__/auth/handler`,
  som Firebase rekommenderar för att det ska fungera i dagens webbläsare.
  Därför måste just den adressen stå hos Meta (etapp 2).
- **Messengers, Instagrams och Facebooks inbyggda webbläsare:** Google
  vägrar logga in där. Att Facebooks egen inloggning fungerar där är rimligt,
  och samma flik är det sätt som brukar fungera, men Meta säger inget
  officiellt om sina egna inbyggda webbläsare. **Det är inte känt förrän det
  är provat på en telefon** (etapp 4).

---

## Etapp 1 — Bli utvecklare hos Meta och skapa appen

Går att göra när som helst. Steg 1–4 gör alla tre, resten bara Kristian.

1. Logga in på Facebook i en webbläsare på datorn, med ditt vanliga konto.
2. Gå till `https://developers.facebook.com` och välj **Get Started** (eller
   **Kom igång**). Samma sak nås på
   `https://developers.facebook.com/async/registration`.
3. Följ stegen: godkänn Metas villkor för utvecklare (**Next**), bekräfta
   telefonnummer och e-postadress med koderna Meta skickar, och välj ett
   yrke i listan (vilket som passar bäst; det påverkar inget).
4. Ber Meta dig slå på tvåstegsinloggning på Facebook-kontot: gör det. (Ur
   minnet; Metas sida nämner det inte.) Det kostar inget att vara utvecklare.

   *Rätt när:* du ser en sida med **My Apps** (Mina appar) uppe till höger.

5. Välj **My Apps** → **Create App**.
6. **App name:** `Snökoll`. Det är namnet folk ser i Facebooks ruta när de
   loggar in. **App contact email:** `info@pettersson.app`.
7. **Use cases:** välj **Authenticate and request data from users with
   Facebook Login** (kan stå som bara "Facebook Login"). Välj inget annat:
   ett valt användningsområde går inte att ta bort efteråt.
8. **Business:** välj **I don't want to connect a business portfolio yet.**
   Det går att koppla ett företagskonto senare.
9. **Requirements:** läs vad som står. Står det något om granskning eller
   verifiering för namn och e-post: skriv av det.
10. **Overview** → skapa appen → **Go to dashboard**. Meta kan fråga efter
    ditt lösenord.

    *Rätt när:* du ser appens panel med namnet Snökoll och ett **App ID**
    (ett långt nummer) överst. Appen är opublicerad: bara de som har en roll
    i den kan logga in med den. Så ska det vara tills allt är provat.

Ingenting kopieras i den här etappen. App ID är inte hemligt.

## Etapp 2 — Uppgifterna hos Meta

Före den här etappen ska båda adresserna i tabellen gå att öppna i ett
privat fönster utan inloggning (kontrollerat utifrån 13 december: båda
svarar, och sidan är samma fil som i repot).

**Först, bara läsa:** öppna raderna **Business verification** och **App
Review** på Översikt och läs vad som står. Ändra och skicka inget där. Det
som står avgör om något måste ordnas med klubben innan appen kan öppnas, så
det är bra att veta tidigt.

Så såg de ut 13 december (Kristians skärmbilder). De ligger under **Review**
i vänstermenyn, som har tre rader: **Testar**, **Bekräftelse** och
**Apprecension**.

- **Bekräftelse** (Business verification) har rubriken "Verifiering" och
  texten "Meta kräver följande verifieringsprocesser för att hjälpa oss att
  förstå vem som skapar appar på den här plattformen", och ett kort
  "Företagsportfolio" med knappen **+ Business portfolio**. Sidan säger inte
  om det krävs för att publicera just den här appen.
- **Apprecension** (App Review submissions) står som "Not submitted", med
  `public_profile` under "New requests", "1 användningsfall" och knappen
  **Next**. Sidan säger inte heller om en inskickad granskning krävs för
  namn och e-post, eller om raden bara står där för att behörigheten finns i
  användningsfallet.

- **Publicera** har rubriken "Publish" och två kort. Det första heter
  "Business verification", med texten "Complete your business verification
  to help us verify your identity as a business entity, organization or as
  a person" och knappen **Start Verification**. Det andra listar
  användningsfallet. **Någon knapp för att publicera finns inte på sidan.**
  Det ser alltså ut som att verifiering krävs innan appen kan öppnas för
  alla, och att den går att göra som person och inte bara som företag eller
  förening. Det är inte bekräftat av någon sida hos Meta än, och inte
  utrett vad en verifiering som person kräver.

**Tryck inte på Start Verification, + Business portfolio, Next eller
papperskorgen förrän det är bestämt vem som ska verifieras** (Kristian som
person, eller klubben). Det hindrar inte etapp 2–4: medan appen är
opublicerad kan de som har en roll i den logga in och prova.

**A. Grunduppgifterna**, under **App settings → Basic**. Fälten heter som
i Kristians panel 13 december, med Metas engelska namn inom parentes:

| Fält | Värde |
|---|---|
| Visningsnamn (Display name) | `Snökoll` |
| Namn (Namespace) | lämnas tomt. Det är ett kort tekniskt namn för appar som körs inne i Facebook, och används inte för inloggning (ur minnet) |
| E-postadress för kontakt (Contact email) | `info@pettersson.app` |
| Appdomäner (App domains) | `snow.pettersson.app` |
| Webbadress till sekretesspolicy (Privacy Policy URL) | `https://snow.pettersson.app/integritet.html` |
| URL för användarvillkor (Terms of Service URL) | `https://snow.pettersson.app/villkor.html`, men först när sidan är utlagd (etapp 4). Tomt till dess |
| Borttagning av användardata (User data deletion) | välj **Webbadress till instruktioner för borttagning av data** och fyll i `https://snow.pettersson.app/integritet.html#radera` |
| App icon | `app/kanon-512.png` ur projektet (512 × 512 togs emot) |
| Kategori (Category) | det som passar bäst. Kristian valde *Livsstil* |
| App purpose (om fältet finns) | **Yourself or your own business** |

Högst upp på sidan står **Applikations-id** (App ID), `1868640957668494`.
Det är inte hemligt: det syns i adressen varje gång någon loggar in.

Längst ner på samma sida: **Add platform → Website**, Site URL
`https://snow.pettersson.app/`. Tryck **Save changes**.

*Rätt när:* sidan sparas utan röda rutor. Klagar Meta på en adress: öppna
den i ett privat fönster och se att den syns.

**B. Vad inloggningen ber om.** Öppna **Användningsfall** i vänstermenyn
(eller första raden på Översikt) och pennan vid Facebook Login. Sidan heter
"Anpassa användningsfall" och har till vänster **Permissions and features**,
**Settings**, **Quickstart** och **Webhooks**. Under Permissions and
features står en lång lista. Två saker ska vara med, och inga fler:

- `public_profile` (namnet): finns från början, med status **Beredd att
  testa** (Ready for testing). Menyn **Åtgärder** vid den har "Gå till
  appgranskning" och ett grått "Krävs för användningsfall" (den går inte att
  ta bort). Rör den inte.
- `email`: tryck **+ Lägg till**. Den ska då också få status Beredd att
  testa.

Lägg inte till något annat i listan (`user_birthday`, `user_friends` och
så vidare): allt utom de två kräver Metas granskning, och integritetstexten
säger att Snökoll bara får namn och e-post.

**C. Inställningarna för inloggningen.** På samma ställe, **Settings** för
Facebook Login:

| Inställning | Läge |
|---|---|
| Client OAuth login | på |
| Web OAuth login | på |
| Enforce HTTPS | på |
| Use Strict Mode for redirect URIs | på |
| Embedded Browser OAuth Login | av |
| Login with the JavaScript SDK | av |
| Login from Devices | av |

**Valid OAuth Redirect URIs:** lägg in båda raderna, exakt så här, utan
mellanslag och utan något efter `handler`:

    https://snow.pettersson.app/__/auth/handler
    https://snoprognos.firebaseapp.com/__/auth/handler

Den första är den som används. Den andra är Firebases egen adress, som
appen använder när den öppnas på den gamla adressen. Meta kräver exakt
likhet, tecken för tecken. Spara.

*Rätt när:* båda raderna står kvar som två "brickor" efter att du sparat och
laddat om sidan.

Lägg inte till fler behörigheter än de två. Allt utöver namn och e-post
kräver att Meta granskar appen.

## Etapp 3 — Koppla ihop med Firebase

Här går två saker från Metas sida till Firebase-konsolen, och ingen
annanstans. Ha två flikar öppna.

1. Flik 1, Meta: **App settings → Basic**. Där står **App ID** och **App
   secret**.
2. Flik 2, Firebase-konsolen, projektet `snoprognos`: **Authentication**
   (i menyn, kan ligga under **Security** eller **Build**) → **Sign-in
   method** → **Add new provider** → **Facebook**.
3. Slå på **Enable**. Kopiera **App ID** från flik 1 och klistra in.
4. I flik 1: tryck **Show** vid App secret (Meta frågar efter ditt
   lösenord), kopiera, och klistra in i fältet **App secret** i flik 2.
5. Under fälten visar Firebase en adress att lägga in hos Meta. Den ska vara
   `https://snoprognos.firebaseapp.com/__/auth/handler`, alltså den andra
   raden från etapp 2. Står det något annat: skriv av det.
6. **Save**.

   *Rätt när:* Facebook står i listan över inloggningar som **Enabled**,
   bredvid Google och E-post/lösenord.

7. Två kontroller i Firebase-konsolen, **Authentication → Settings**. Ändra
   inget, läs bara av:
   - **User account linking:** ska stå på **Link accounts that use the same
     email**. Det är det som gör att en Google-medlem inte får ett andra
     konto med Facebook.
   - **User actions:** **Enable create (sign-up)** ska vara på.
   - **Authorized domains:** `snow.pettersson.app` ska stå i listan.

**Hemligheten klistras bara in i Firebase-konsolen.** Inte i ett mejl, inte
i en chatt, inte till en AI-assistent, inte i ett kommando och inte i
projektets filer. Töm urklipp efteråt genom att kopiera något annat. Kommer
den på avvägar: tryck **Reset** vid hemligheten hos Meta och klistra in den
nya i Firebase.

## Etapp 4 — Prova, medan appen är opublicerad hos Meta

Facebook-knappen syns inte i Snökoll förrän `FACEBOOK_PA` är `true`. För att
kunna prova utan att alla ser en knapp som inte fungerar för dem finns en
provlänk, som visar knappen bara för den som öppnar just den:

    https://snow.pettersson.app/?prova=facebook

(Provlänken läggs ut i början av den här etappen. Den visar bara knappen;
den släpper inte in någon. Messenger lägger till ett eget id efter länken,
och det stör inte. Byggd 13 december med prov, mätt i telefonbredderna, och
provad lokalt så långt att knappen öppnar Facebooks inloggning; ingen
riktig inloggning är gjord.)

Med samma utgåva ändras två besked. Den som öppnar sidan inifrån Messenger
och ser Facebook-knappen får veta att Google inte loggar in där men att
Facebook gör det. Och beskedet när adressen redan har ett konto pekar på
den inloggning som redan gäller: Google för den som tryckte på Facebook,
Facebook för den som tryckte på Google.

Så länge appen är opublicerad hos Meta kan bara de som har en roll i den
logga in. Alla andra får en sida från Facebook om att appen inte är
tillgänglig. Det är som det ska.

Med samma utläggning kommer sidan med användarvillkor. När den svarar på
`https://snow.pettersson.app/villkor.html`: fyll i den adressen hos Meta,
**App settings → Basic → URL för användarvillkor**, och spara.

Prova, i den här ordningen:

1. **På datorn:** öppna provlänken, tryck Logga in med Facebook. Ett fönster
   från Facebook ska fråga om Snökoll får ditt namn och din e-postadress,
   och inget annat.
2. **Står din Facebook på samma e-postadress som du loggar in i Snökoll med
   hos Google** ska du nu få beskedet "Du har redan loggat in med Google med
   den adressen. Logga in med Google." Det är rätt, och det är provet av att
   en Google-medlem inte får problem: logga in med Google efteråt och se att
   allt är som förut.
3. **För att komma hela vägen in med Facebook** behövs ett Facebook-konto
   vars adress inte redan finns i Snökoll. Enklast: tryck på Facebook-knappen
   igen, välj **Redigera åtkomst** (Edit access) i Facebooks ruta och stäng
   av e-postadressen. Då ska du hamna på sidan Sök behörighet, inloggad med
   ditt namn. Tar Facebook inte upp rutan igen: ta bort Snökoll under
   Facebooks Inställningar → Appar och webbplatser och försök på nytt.
4. Skicka en ansökan som volontär från Facebook-kontot. Logga in med Google
   i en annan webbläsare, godkänn ansökan (Admin → Ansökningar), och se att
   Facebook-fönstret öppnar appen av sig självt, som volontär.
5. **På telefonen, i Chrome eller Safari:** öppna provlänken och logga in med
   Facebook. Här går inloggningen i samma flik.
6. **Inifrån Messenger:** skicka provlänken till dig själv i Messenger, tryck
   på den där, och logga in med Facebook. Det här är det viktigaste provet.
   Skriv upp vad som händer, också om det inte går.
7. Städa: i Facebook-kontots Snökoll, Min profil → **Ta bort mina uppgifter
   och mitt konto**. Det provar samtidigt borttagningen.

## Vad publiceringen kräver (läst 13 december, inte gjort)

Metas sidor säger emot varandra, och ingen säger i en mening vad som gäller
en app som bara har Facebook-inloggning med namn och e-post. Det här är
läget, med det säkraste först:

- **Opublicerad fungerar appen för dem som har en roll i den**
  (administratörer, utvecklare, testare), och `email` fungerar för dem när
  den är tillagd. Det räcker för etapp 4. Testare får vara högst 50, och
  Meta tillåter bara testare som provar på ens vägnar: rollen är inte ett
  sätt att släppa in snögruppen på riktigt.
- **För alla andra krävs granskning och utökad åtkomst.** Metas sida om
  publicering (maj 2025): en app som används av någon utan roll "must
  undergo App Review". Sidan om användningsfallet (oktober 2025):
  `public_profile` måste få utökad åtkomst för att appen ska kunna ta emot
  folk utan roll. Sidorna om Facebook-inloggning säger fortfarande att namn
  och e-post "do not require app review". Panelen går på den första linjen:
  `public_profile` står under "New requests" i granskningen.
- **Granskningen kräver en verifierad organisation.** Metas sida om vad
  granskningen innehåller (juni 2025): "Meta verifies that the organization
  associated with your app is a registered business", och är den inte
  verifierad görs det i Business Suite. Behörighetslistan (9 december 2026):
  "Business Verification is required for all apps making requests for
  Advanced Access". Två utvecklare med samma sorts app skrev i september
  2026 att panelen krävde verifiering av företag innan appen gick att
  publicera (andrahandsuppgift).
- **Verifiering som person finns inte beskriven någonstans i dag.** Den
  fanns 2018 (legitimation och ett avtal) och drogs tillbaka 2023. Vad
  panelens "or as a person" leder till syns bara på första skärmen efter
  Start Verification.

**Vad verifieringen av en förening kräver** (Metas hjälpsidor):

- En företagsportfolio i Meta Business Suite, som den som verifierar har
  full kontroll över. Verifieringen görs där, under Security Center, inte i
  appens panel.
- Föreningens juridiska namn, adress, telefonnummer och webbplats, exakt som
  de står i registret. Webbplatsen ska svara på https.
- Hittar Meta ingen post som stämmer begärs handlingar: registreringsbevis,
  skattehandling från myndighet, kontoutdrag för föreningens konto, eller en
  räkning för adress och telefon. **Svenska står inte bland språken Meta tar
  emot:** då krävs en översättning till engelska med stämpel från en
  översättningsbyrå. Om ett svenskt utdrag ändå godtas är inte känt.
- Kopplingen bekräftas med e-post, telefon, sms, WhatsApp eller domän.
- Beslut inom upp till 14 arbetsdagar. Ändras uppgifterna efteråt görs
  verifieringen om.
- Ingen sida nämner ideella föreningar för sig.

**Vad granskningen kräver** (Metas genomgång, juni 2026), om den krävs fullt
ut för namn och e-post, vilket inte är känt:

- Minst ett lyckat anrop per behörighet de senaste 30 dagarna. En
  inloggning i etapp 4 är ett sådant, och det syns under Review → Testar
  efter upp till två dygn.
- En beskrivning och en skärminspelning per behörighet, och en anvisning
  för Metas granskare om hur de kommer in. Snökoll släpper inte in någon
  utan godkännande, så granskaren ser bara sidan Sök behörighet; det får
  anvisningen säga.
- Ikon i 1024 × 1024, integritetsadress, kategori, kontaktadress och appens
  syfte. En sida säger också att en adress för radering krävs som en
  funktion Meta kan anropa ("Data Deletion Callback"), en annan att
  instruktionssidan räcker.
- Beslut brukar komma inom en vecka; hela vägen kan ta flera veckor.

**Inte känt, och syns bara i panelen:** vad första skärmen efter Start
Verification erbjuder; om Publicera får en knapp när `email` är tillagd och
provanropen gjorda; vad Review → Testar kräver för de två behörigheterna;
vad granskningsformuläret frågar efter för enbart `public_profile`.

**Ett annat sätt att lösa det som Facebook-inloggningen var till för.**
Skälet var att Google inte loggar in i Messengers inbyggda webbläsare. Det
går också att möta med en knapp som öppnar sidan i telefonens vanliga
webbläsare, där Google fungerar. Det hjälper både dagens medlemmar (som
Facebook-knappen inte hjälper) och nya, och kräver ingenting av Meta. Det
är inte byggt och inte provat; Kristian avgör.

## Etapp 5 — Administratörerna, och öppna för alla

Preliminär. Ordningen bestäms när etapp 4 är provad och Kristian valt väg.

1. Hos Meta, **App roles → Roles** → **Add People**: lägg till de två andra
   som **Administrator**. De måste först vara utvecklare hos Meta (etapp 1,
   steg 1–4). Inbjudan tackar de ja till på `developers.facebook.com`, under
   **My Apps** eller klockan med aviseringar (ur minnet; Metas sida säger
   inte var).

   *Rätt när:* båda står under Administrators utan "Pending".

2. Läs första skärmen efter **Start Verification** under Publicera, utan att
   skicka in något, och skriv av vad den erbjuder.
3. Verifiera organisationen (se ovan), om det är den vägen som väljs.
4. Skicka in granskningen under **Review → Apprecension**, om panelen kräver
   det.
5. **Publicera**: när kraven är uppfyllda ska det enligt Metas sida finnas en
   knapp **Go live** nere till höger.

   *Rätt när:* märket Opublicerat vid Publicera är borta.

6. Prova med ett Facebook-konto **utan roll** i appen, till exempel någon
   annan i snögruppen: provlänken, Logga in med Facebook, och hen ska hamna
   på Sök behörighet (eller få Google-beskedet, om hen redan loggar in med
   Google på samma adress).

## Etapp 6 — Knappen på för alla

1. `FACEBOOK_PA` sätts till `true` i `app/index.html`, proven körs, och appen
   läggs ut (`firebase deploy --only hosting`, efter Kristians ja).
2. Prova utan provlänk: `https://snow.pettersson.app` ska visa båda
   knapparna, också i ett privat fönster och inifrån Messenger.
3. En vanlig medlem med Google ska inte märka något annat än att det finns
   en knapp till.

Den som loggar in med Facebook kommer inte in i Snökoll direkt. Hen får
sidan Sök behörighet, och en administratör i Snökoll godkänner ansökan. Att
vara administratör hos Meta ger ingen åtkomst i Snökoll, och tvärtom.

---

## Skötsel

- **Metas årliga genomgång** (*Data Use Checkup*): en gång om året, för
  appar som är publicerade. Meta mejlar administratörerna och lägger en
  avisering i panelen 60 dagar före sista dag, och påminner flera gånger.
  Vilken administratör som helst intygar att appen bara använder namn och
  e-post, som förut. Görs det inte i tid stängs inloggningen av tills det är
  gjort.
- **Besked om radering.** Den som tar bort Snökoll i Facebooks
  inställningar kan samtidigt be att uppgifterna raderas. Med en adress till
  instruktioner (som här) skickar Meta då ett besked till administratörerna,
  enligt deras sida var 21:a dag, med de användare som ska tas bort. Meta
  kräver att det görs, men begär inget bevis. **Inte utrett:** hur en sådan
  användare hittas i Snökoll (Meta anger sitt eget id för personen), och om
  integritetstexten ska säga något annat än i dag. Görs när det första
  beskedet kommer, eller före om Kristian vill.
- **Prova Facebook-inloggningen varje höst** före säsongen. Meta räknar en
  app som inaktiv när ingen loggat in på 90 dagar, och Snökoll står still om
  sommaren. Vad det betyder för inloggningen är inte utrett.
- **Meta läser integritetssidan med en robot** då och då. En adress som inte
  svarar räknas som ett fel. Byter sidan adress: ändra den hos Meta samma
  dag.
- **Slutar en administratör:** lägg till en ny innan den gamla tas bort.
- **Ändras vad Snökoll sparar om en person:** integritetstexten ändras
  först. Ska Snökoll be Facebook om något mer än namn och e-post krävs
  Metas granskning.
- **En app som inte är kopplad till ett verifierat företagskonto** räknas in
  i en gräns på 15 appar per person. Det är inget problem här.

## Avprickning

- [x] Etapp 1: Kristian är utvecklare hos Meta; appen `Snökoll` skapad,
      opublicerad (13 december). De två andra är inte utvecklare än, vad
      som är känt.
- [x] Etapp 2: grunduppgifterna; bara `public_profile` och `email`;
      inställningarna; två återvändsadresser (13 december, enligt Kristian.
      Grunduppgifterna och listan med behörigheter är sedda på skärmbild,
      reglagen och adresserna inte. Adressen till användarvillkoren är
      inte ifylld än.)
- [ ] Etapp 3: App ID och hemlighet inklistrade i Firebase, ingen
      annanstans; de tre kontrollerna avlästa
- [ ] Etapp 4: provlänken utlagd; provat på dator, telefon och inifrån
      Messenger; Google-medlem oförändrad
- [ ] Etapp 5: tre administratörer; appen publicerad; provad med ett konto
      utan roll
- [ ] Etapp 6: `FACEBOOK_PA` är `true` och appen utlagd; provad utan
      provlänk
- [ ] Påminnelse i kalendern om Metas årliga genomgång och höstprovet

## Källor, lästa 13 december 2026

Meta flyttar sina sidor från `/docs/` till `/documentation/`; båda brukar
svara.

- Firebase om Facebook-inloggning:
  https://firebase.google.com/docs/auth/web/facebook-login
- Firebase om inloggning i samma flik och egen adress:
  https://firebase.google.com/docs/auth/web/redirect-best-practices
- Firebase om bekräftade adresser och vad som händer med samma adress hos
  två inloggningar: https://firebase.google.com/docs/auth/users
- Meta om att skapa en app:
  https://developers.facebook.com/docs/development/create-an-app/
- Meta om att bli utvecklare:
  https://developers.facebook.com/documentation/development/register
- Meta om Facebook-inloggning för webben, och att namn och e-post inte
  kräver granskning: https://developers.facebook.com/docs/facebook-login/web
  och https://developers.facebook.com/docs/facebook-login/guides/permissions/review
- Meta om inställningarna för inloggningen:
  https://developers.facebook.com/docs/facebook-login/security
- Meta om åtkomstnivåer (gäller uttryckligen äldre appar):
  https://developers.facebook.com/docs/graph-api/overview/access-levels
- Meta om verifiering av företag:
  https://developers.facebook.com/docs/development/release/business-verification
  och hjälpsidorna https://www.facebook.com/business/help/2058515294227817
  (hur man gör) och https://www.facebook.com/business/help/159334372093366
  (vilka handlingar)
- Meta om publicering: https://developers.facebook.com/documentation/development/release
- Meta om vad granskningen innehåller och hur den skickas in:
  https://developers.facebook.com/documentation/resp-plat-initiatives/appreview/content
  och https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/submission-guide
- Meta om användningsfallet Facebook Login:
  https://developers.facebook.com/documentation/development/create-an-app/facebook-login-use-case
- Meta om roller i appen:
  https://developers.facebook.com/docs/development/build-and-test/app-roles
- Meta om integritetstexten:
  https://developers.facebook.com/docs/development/terms-and-policies/privacy-policy/
- Meta om radering av uppgifter:
  https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
