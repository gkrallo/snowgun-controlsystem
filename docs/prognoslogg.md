# Prognosloggen: yr, SMHI och Open-Meteo en gång i timmen

Byggd 14 december 2026, på Kristians beslut samma kväll.

## Varför

Jämförelsen av våttemperaturen 14 december (rapporten ligger i
`snowgun-forecast/matdata/vattemp-jamforelse/rapport.md`, som inte följer med
till git) visade att Snöprognos i median bara är lite för varm vid spåret
(+0,16 °C), men 1–2 grader fel vissa timmar. Den kunde bara pröva Open-Meteo,
eftersom ingen sparar yr:s och SMHI:s prognoser. Kristian avböjde både att
rätta prognosen mot kanonernas nuläge och att visa "osäkert" vid gränsen. I
stället ska yr och SMHI läsas av några veckor, för att se om någon av dem är
bättre.

## Vad som sparas

Molnfunktionen `prognoslogg` (`functions/prognoslogg.js`, kopplad i
`functions/index.js`) går tjugo över varje hel timme. Den hämtar prognosen
för spårets mitt, 58,5042 / 13,0882, samma punkt som Snöprognos, från:

| Källa | Adress | "gjord" | Tryck |
|---|---|---|---|
| `yr` | `api.met.no/weatherapi/locationforecast/2.0/complete` | `updated_at` | vid havsytan |
| `smhi` | `opendata-download-metfcst.smhi.se/.../snow1g/...` | `referenceTime` (körningen) | vid havsytan |
| `openmeteo` | `api.open-meteo.com/v1/forecast`, `best_match` (det Snöprognos visar) | MET Nordics senaste körning ur `meta.json` | vid marken |

Under `/prognosLogg/{källa}/{ÅÅÅÅMMDDTT}` (timmen då den hämtades, UTC):

    h      när den hämtades (ms)
    gjord  när prognosen gjordes (ms); saknas om okänd
    fran   första timmen i listorna (ms, hel timme UTC)
    t      lufttemperatur, en per timme från fran (tiondels grader)
    rh     luftfuktighet (hela procent)
    p      lufttryck (hela hPa)

Listorna börjar vid den timme som pågår (yr, Open-Meteo) eller nästa (SMHI),
tar timmarna i följd och slutar vid första lucka eller efter 48 timmar.
Värden utanför rimliga gränser räknas som saknade. Ett svar vars första timme
ligger mer än tre timmar fram, eller som bara har timmar som passerat,
sparas inte. `/prognosLogg/senast` säger när loggen senast gick och, om
någon källa inte gick, varför.

En rad är runt 700 byte. Tre källor en hel säsong blir runt 10 MB.
Våttemperaturen räknas inte i funktionen: den räknas vid jämförelsen, med
samma formel som Snöprognos (`snowgun-forecast/matdata/vattemp-jamforelse/skript/formel.py`).

yr kräver att anropet säger vem som frågar. Avsändaren är
`Snokoll https://snow.pettersson.app` och går bara till yr; de andra anropen
går utan. Inga personuppgifter sparas, och funktionen styr ingenting.

## Vem som läser

Ingen regel öppnar `/prognosLogg` (`".read": false`, `".write": false`, och
regelprovet kräver det). Bara funktionen skriver. Den läses med
Firebase-verktyget:

    firebase database:get /prognosLogg --project snoprognos -o prognoslogg.json

## Jämförelsen om några veckor

Skripten i `snowgun-forecast/matdata/vattemp-jamforelse/skript/` gör om
jämförelsen: hämta `/hist` och `/prognosLogg`, para ihop varje källas värde
för en timme med kanonernas (Snökolls "Läget nu"), och räkna felet efter
källa, prognosens ålder (timmen minus `gjord`), tid på dygnet, moln och vind.
Det som behöver läggas till är att läsa `/prognosLogg` i `sammanstall.py`.
Det blir meningsfullt först när kanonerna gått några veckor.

## Utläggning

Bara funktionerna behöver läggas ut för att loggen ska börja:

    firebase deploy --only functions

Regeln för `/prognosLogg` ändrar ingenting i sak (allt som inte nämns är
redan stängt), men står i filen så att den syns och provas. Den följer med
nästa gång reglerna läggs ut.

Kontrollera efteråt att `/prognosLogg/senast` har en tid efter tjugo över
nästa hela timme, och att funktionens logg inte har några fel.

**Utlagd 14 december 2026 kl. 21:39.** Första körningen 22:20 svensk tid
sparade alla tre källorna, 48 timmar var och runt 840 byte per rad, utan
fel. yr:s prognos var gjord 21:27 och SMHI:s 21:45, men Open-Meteos 16:00:
MET Nordics körning kl. 18 UTC kom aldrig in hos Open-Meteo den kvällen, så
Snöprognos visade då en sex timmar gammal prognos.
