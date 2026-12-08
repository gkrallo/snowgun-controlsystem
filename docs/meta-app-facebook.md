# Meta-appen för Facebook-inloggning i Snökoll

Skriven 8 december 2026. För dem som ska skapa och sköta appen hos Meta.
Ingen programmering behövs. Hör ihop med
[`plan-utbyggnad.md`](plan-utbyggnad.md), avsnitt 4.

## Vilka som gör vad

| Person | Roll hos Meta | Gör |
|---|---|---|
| Kristian Pettersson | äger appen (skapar den, och blir då administratör) | Del 1–7 |
| Fredrik Holmdal | administratör | Del 1, tackar ja till inbjudan i Del 6, och delar på den årliga skötseln |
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
blir inte administratör av sig själv.

**Metas sidor byter utseende ofta.** Namnen på knappar och menyer nedan kan
ha flyttat. Leta efter saken, inte efter exakt den knappen. Står det något
om granskning ("App Review") eller verifiering av företag ("Business
Verification") som inte går att hoppa över: stanna där, skriv av vad det
står och hör av dig till Kristian.

## Det här behöver du

- Ett eget Facebook-konto med tvåstegsinloggning påslagen.
- Kontaktadressen för appen: **info@pettersson.app**, samma som står i
  integritetstexten. Det är dit Meta skriver, så någon måste läsa den.
- Snökolls ikon som bild, minst 512 × 512 punkter. Den finns i projektet:
  `app/kanon-512.png`.
- De två adresserna till integritetssidan:

  | Vad | Adress |
  |---|---|
  | Integritetstexten | `https://snow.pettersson.app/integritet.html` |
  | Hur man får sina uppgifter raderade | `https://snow.pettersson.app/integritet.html#radera` |

## Ordningen

1. **Del 1 och 2 går att göra när som helst.**
2. **Före Del 3:** Snökoll måste vara utlagd med integritetssidan. Prova
   genom att öppna båda adresserna ovan i ett privat fönster, utan att vara
   inloggad. Syns texten är det klart. Meta kontrollerar adresserna, och en
   adress som inte går att öppna stoppar allt.
3. **Del 3–6** hos Meta och i Firebase.
4. **Efter Del 5:** Facebook-knappen i Snökoll är gömd tills den slås på i
   koden (`FACEBOOK_PA` i `app/index.html` sätts till `true`, och appen
   läggs ut). Det gör Kristian. Före det går inloggningen inte att prova.
5. **Del 7** när inloggningen är provad.

---

## Del 1 — Bli utvecklare hos Meta (alla tre)

1. Gå till **developers.facebook.com** och logga in med ditt vanliga
   Facebook-konto.
2. Välj **Get Started** (eller **Kom igång**) och följ stegen: godkänn
   villkoren, bekräfta telefonnummer och e-postadress.
3. Har du inte tvåstegsinloggning på Facebook-kontot ber Meta dig slå på
   det. Gör det.

Det kostar inget.

## Del 2 — Skapa appen (Kristian)

1. Välj **My Apps** → **Create App**.
2. **Namn:** `Snökoll`. Det är namnet folk ser i rutan "Snökoll vill få
   tillgång till ditt namn och din e-postadress". Namnet får inte innehålla
   "Facebook", "FB" eller "Meta".
3. **Kontaktadress:** `info@pettersson.app`.
4. **Vad appen ska göra (use case):** välj den som handlar om att logga in
   med Facebook — *Authenticate and request data from users with Facebook
   Login*.
5. **Business portfolio:** frågar Meta om appen ska kopplas till ett
   företagskonto, välj att inte koppla något nu (*I don't want to connect a
   business portfolio yet*). Det behövs inte för namn och e-post, och det
   går att göra senare.
6. Skapa appen. Den hamnar i **utvecklingsläge** (Development): bara de som
   har en roll i appen kan logga in med den. Så ska det vara tills allt är
   provat.

## Del 3 — Grunduppgifterna (Kristian)

Under **App settings → Basic**:

| Fält | Värde |
|---|---|
| App domains | `snow.pettersson.app` |
| Privacy Policy URL | `https://snow.pettersson.app/integritet.html` |
| User data deletion | välj *Data deletion instructions URL* och fyll i `https://snow.pettersson.app/integritet.html#radera` |
| Category | något i stil med *Utility* eller *Sports* |
| App icon | Snökolls ikon (`app/kanon-512.png`) |

Längst ner på samma sida: **Add platform → Website**, med adressen
`https://snow.pettersson.app`.

Spara.

Båda adresserna måste gå att öppna utan inloggning. Meta kontrollerar dem
då och då, och en trasig länk räknas som ett fel som kan stänga
inloggningen.

## Del 4 — Inställningarna för inloggningen (Kristian)

1. Under appens **Use cases**, öppna Facebook Login → **Permissions**
   (eller **Customize**). Där ska stå två saker, och inga fler:
   - `public_profile` (namnet) — finns från början
   - `email` — tryck **Add** om den inte redan är tillagd
2. Under Facebook Login → **Settings**:
   - **Client OAuth login:** på
   - **Web OAuth login:** på
   - **Enforce HTTPS:** på
   - **Valid OAuth Redirect URIs** — lägg in båda raderna, exakt så här:

         https://snow.pettersson.app/__/auth/handler
         https://snoprognos.firebaseapp.com/__/auth/handler

3. Spara.

Lägg inte till fler behörigheter än de två. Allt utöver namn och e-post
kräver att Meta granskar appen.

## Del 5 — Koppla ihop med Firebase (Kristian)

1. Hos Meta, **App settings → Basic**: där står **App ID** och **App
   secret**. Tryck **Show** vid hemligheten (Meta frågar efter ditt
   lösenord).
2. I Firebase-konsolen, projektet `snoprognos`: **Authentication → Sign-in
   method → Add new provider → Facebook**. Klistra in App ID och App
   secret, slå på, spara.

**Hemligheten klistras bara in där.** Inte i ett mejl, inte i en chatt,
inte till en AI-assistent och inte i projektets filer. Kommer den på
avvägar: tryck **Reset** vid hemligheten hos Meta och klistra in den nya i
Firebase.

## Del 6 — Lägg till administratörerna, och prova

1. Hos Meta, **App roles → Roles → Add People**: Kristian lägger till
   Fredrik Holmdal och Fredrik Rapp som **Administrator**. De måste först
   ha gjort Del 1, och sedan tacka ja till inbjudan (den kommer som en
   avisering hos Meta).
2. Vill ni att fler ska kunna prova innan appen är öppen för alla: lägg
   till dem som **Testers**. De måste också tacka ja.
3. När Facebook-knappen är påslagen i Snökoll (se Ordningen, punkt 4):
   prova att logga in med Facebook, från en telefon och från en dator, och
   gärna från en länk som öppnas inifrån Messenger.
4. Prova också med någon som redan loggat in i Snökoll med Google på samma
   e-postadress. Då ska appen säga att man ska logga in med Google.

Så länge appen är i utvecklingsläge får alla andra ett fel från Facebook
när de försöker. Det är som det ska.

## Del 7 — Öppna för alla (Kristian)

När inloggningen är provad:

1. Hos Meta, överst i appens panel: byt **App Mode** från *Development*
   till *Live* (på nyare sidor heter det **Publish**).
2. Enligt Metas sidor (lästa i december 2026) behöver en app som bara ber
   om namn och e-post ingen granskning för det. Säger panelen något annat:
   stanna och skriv av vad den kräver.
3. Prova med ett Facebook-konto som inte har någon roll i appen.

Den som loggar in med Facebook kommer inte in i Snökoll direkt. Hen får
sidan Sök behörighet, och en administratör i Snökoll godkänner ansökan. Att
vara administratör hos Meta ger ingen åtkomst i Snökoll, och tvärtom.

## Skötsel, varje år

- **Metas årliga genomgång** (*Data Use Checkup*): en gång om året mejlar
  Meta appens administratörer och ber er intyga att appen bara använder
  namn och e-post, som förut. Det tar ett par minuter, och en av er tre gör
  det. Görs det inte inom tiden (brukar vara 60 dagar) stängs inloggningen
  av.
- **Byter integritetssidan adress:** ändra den hos Meta samma dag.
- **Slutar en administratör:** lägg till en ny innan den gamla tas bort.
- **Ändras vad Snökoll sparar om en person:** integritetstexten ändras
  först. Ska Snökoll be Facebook om något mer än namn och e-post krävs
  Metas granskning.

## Avprickning

- [ ] Del 1: alla tre är utvecklare hos Meta
- [ ] Del 2: appen `Snökoll` skapad, i utvecklingsläge
- [ ] Snökoll utlagd med integritetssidan; båda adresserna öppnas utan
      inloggning
- [ ] Del 3: domän, integritetsadress, raderingsadress, ikon, webbplats
- [ ] Del 4: bara `public_profile` och `email`; två återvändsadresser
- [ ] Del 5: App ID och hemlighet inklistrade i Firebase, ingen annanstans
- [ ] Facebook-knappen påslagen i Snökoll (`FACEBOOK_PA`) och appen utlagd
- [ ] Del 6: tre administratörer; inloggningen provad
- [ ] Del 7: appen Live; provad med ett konto utan roll
- [ ] Påminnelse i kalendern om Metas årliga genomgång

## Källor

- Firebase om Facebook-inloggning:
  https://firebase.google.com/docs/auth/web/facebook-login
- Meta om när granskning behövs:
  https://developers.facebook.com/documentation/facebook-login/guides/permissions/review
- Meta om integritetstexten:
  https://developers.facebook.com/docs/development/terms-and-policies/privacy-policy/
- Meta om radering av uppgifter:
  https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
