# Arkitektur, risker och beslut — livedata från styrsystemet

Levande beslutsdokument. Här står *hur* vi tänker bygga övervakningen, *vilka
risker* som måste respekteras, och *vilka val* vi redan gjort. Läs
[`granskning-gssystem.md`](granskning-gssystem.md) för de tekniska fynden om
själva styrsystemet.

---

## Beslut (2026-11-11)

1. **Bara läsning och övervakning.** Appen ska aldrig kunna styra anläggningen
   — inte starta/stoppa kanoner, inte ändra något. För de få gånger man
   verkligen måste styra finns **Google Remote Desktop** mot kontrollrums-PC:n
   (bökigt på mobil, men fungerar). Övervakning på håll är det vi bygger.
2. **Inloggning krävs.** Datan är **inte** för allmänheten. Bara snögruppen ska
   komma åt den. Undantaget, sedan 1 december 2026, är den publika delen
   `/publikt`: vilken sträcka pistmaskinen är på, när det spårades och
   pistades, och snötemperaturen. Inget från styrsystemet står där
   (`docs/rtk-datamodell.md`).
3. **Egen app, skild från den publika prognosappen.** Koden bor i det här
   privata repot, helt isär från det öppna `snowgun-forecast`. Motivering
   nedan.

---

## Arkitektur

```
  Kontrollrums-PC (pistmaskingaraget)
  ┌───────────────────────────────────────────┐
  │  GSSystem + SQL Server (Live_Snowstar)     │
  │              ▲                             │
  │              │  SELECT, read-only, var ~20s │
  │         ┌────┴─────┐                         │
  │         │  Bryggan │  (litet eget program)   │
  │         └────┬─────┘                         │
  └──────────────┼────────────────────────────┘
                 │  HTTPS, bara UTÅT
                 ▼
            Firebase (snoprognos)
              ├─ Realtime Database  → live mätvärden (kanon, väder, larm)
              └─ Firestore          → sällan ändrad data (säsongsstatistik)
                 │  kräver inloggning (Firebase Auth)
                 ▼
        Övervakningsappen (PWA, telefon/dator — hemma eller i spåret)
```

- **Bryggan** är ett litet eget program som kör på kontrollrums-PC:n. Den
  läser några få tabeller ur SQL-databasen, jämför med förra värdet och
  skickar bara ändringar vidare till Firebase.
- **Trafiken går bara utåt.** PC:n ringer upp molnet; inget öppnas in mot PC:n.
- **Appen** läser Firebase i realtid (`onSnapshot`) bakom inloggning.

---

## HÅRDA REGLER — får aldrig glömmas

Det här är de risker vi måste vara extra försiktiga med. Bryt dem inte utan att
medvetet tänka om hela säkerhetsbilden.

### Mot det skarpa styrsystemet (viktigast — det rör anläggningen)
1. **Skriv ALDRIG till SQL-databasen.** Använd ett konto med *enbart*
   läsrättighet (`db_datareader`). Inte det inbyggda `GSS_Login`, och framför
   allt aldrig `sa`.
2. **Läs med `WITH (NOLOCK)`** (eller läs-ögonblicksbild) så våra läsningar
   aldrig kan låsa eller blockera styrprogrammet — och tvärtom. För övervakning
   gör det inget om en läsning är en bråkdels sekund "smutsig".
3. **Läs bara de små nulägestabellerna.** Aldrig tunga JOIN:ar eller full
   genomsökning av de stora statistiktabellerna (de växer hela säsongen).
4. **Tung analys bara mot en återställd kopia** av backupen
   (`BdD\Live_Snowstar.dat`), aldrig mot den skarpa databasen.
5. **Bryggan ska vara lätt.** SQL Server Express har ett tak på sitt
   buffertminne, och 24 december 2022 tog det slut: två timmar av
   "insufficient system memory" och hundratals timeouts i GSSystems egna
   program. Det är den enda kvällen i loggarna, så datorn är inte kroniskt
   ansträngd — men det visar vad som händer när något läser för mycket.
   Liten minnesanvändning, inga tunga frågor. (Watchdog-raderna i loggen är
   däremot ofarliga: de faller varje år kl 03:00 natten till sommartid.)

### Mot nätet och säkerheten
6. **Bara utåtgående trafik.** Öppna aldrig en port *in* mot kontrollrums-PC:n.
   Kör bryggan på PC:n själv.
7. **Lösenord och nycklar aldrig i git.** Platshållare i spårbara filer, riktiga
   värden i `SECRETS.md` (gitignore-ad). Gäller både SQL-inloggningen och
   Firebase-nyckeln.
8. **Firebase-regler måste låsas och testas:** bara bryggan får *skriva*
   driftdata, bara inloggade medlemmar får *läsa*. Utan det kan vem som helst
   läsa eller mata in falska värden. Sedan 25 november får medlemmar också
   skriva under `/damm`, men bara sina egna avläsningar av vattenmätaren och
   måttbandet, med fälten kontrollerade av reglerna. Det är sådant de själva
   läst av, inte driftdata, och det kan inte styra något. Sedan 28 november
   skriver pistmaskinens förare sina mätningar under `/pist`, och sedan
   1 december finns den publika delen `/publikt`, som alla får läsa men
   bara förare och administratörer skriver (`docs/rtk-datamodell.md`).
   Varje gren har prov mot emulatorn i `test/regler.test.mjs`.

### Mot vilseledande data
9. **Varje mätvärde ska bära en tidsstämpel, och appen ska varna för gammal
   data.** Om bryggan dör eller nätet faller får en gammal siffra ALDRIG se
   live ut. Den som övervakar hemifrån måste kunna lita på att "kanon igång"
   betyder igång *nu*.
10. **Bryggan ska auto-starta** om PC:n bootar om (Windows-tjänst eller
    schemalagd uppgift vid inloggning), annars tystnar flödet tyst.

### Mot kostnader
11. **Sätt ett budgetlarm i Google Cloud** så en skenande bugg aldrig
    överraskar.
12. **Skriv bara vid ändring** (dödband — hoppa över småskvalp), och håll
    pollintervallet rimligt (15–30 s, aldrig 1 s). Realtime Database för
    strömmen (billig per datamängd), Firestore bara för sällan ändrad data.

### Mot pumparna
13. **Sikta på 69 m³/h, aldrig 70.** 70 m³/h är pumparnas absoluta max och
    högsta flödet ur dammen. Kommer uttaget över det kan pumparna börja slå av
    och på. Allt i appen som föreslår eller varnar räknar därför mot 69
    (`PUMP_TARGET`); 70 (`PUMP_MAX`) visas bara som gränsen man inte får nå.

---

## Varför en separat app (min bedömning)

Din instinkt är rätt — håll det isär. Skälen:

- **Källkoden hålls privat.** Den här appen kommer innehålla tabellmappningar,
  bryggans logik och detaljer om styrsystemet. Det hör inte hemma i det öppna
  prognos-repot, som vem som helst kan läsa.
- **Prognosappen hålls ren.** `snowgun-forecast` har en tydlig själ: öppen, utan
  bygg, "ska gå att öppna och felsöka av en icke-programmerare". Att bulta på
  inloggning och live-telemetri på den grumlar det.
- **Olika publik, olika syfte.** Prognosen är öppen för alla; driftövervakningen
  är intern och bakom lås.

Så den riktiga säkerhetsvinsten med ett eget privat repo är att *koden* stannar
privat. Själva skyddet av *datan* sköts av Firebase Auth oavsett var appen körs
— att en app-sida går att ladda är inte säkerhetsgränsen; den inloggningsgrän‑
sade datan är det.

**Not om hosting:** appen ligger på Firebase Hosting sedan 16 november 2026,
och på egen adress, `https://snow.pettersson.app`, sedan 17 november. Sidan
går att ladda för vem som helst, men visar bara inloggningsrutan utan
medlemskap. GitHub Pages passade inte — det kräver betald plan för privata
repon.

---

## Nästa steg

Stegen, i ordning och med vad som ska vara sant efter vart och ett, står i
[`plan-brygga-firebase.md`](plan-brygga-firebase.md). Vem som får se datan och
hur man släpper in någon står i [`anvandarhantering.md`](anvandarhantering.md).

I korthet: sonden på styrdatorn (ett besök) → mappa kolumnerna hemma →
Realtime Database, regler och konton i Firebase → läs-only-konto och bryggan
på styrdatorn (ett besök) → appen på riktiga värden.

Två val är gjorda sedan första versionen av det här dokumentet: bryggan skrivs
i **PowerShell** (inget behöver installeras på styrdatorn), och den loggar in
som ett **eget Firebase-konto**, inte med en servicekonto-nyckel.

Inget av detta är byggt ännu — allt bygger på granskning av programfilerna.
