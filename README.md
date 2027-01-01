# Marklunds GO

En app för mobilen som håller reda på poängen när familjen spelar ordspelet GO.
Reglerna och alla etapper står i `PROMPT.md`.

## Var är vi?

| Etapp | Läge |
|---|---|
| 1. Mata in, summera och spara | Klar och godkänd |
| 2. Maratontabell och extra funktioner | Klar och godkänd. GO-räknaren togs bort, familjen sköter GO själv |
| 3. Dela mellan mobiler | **Enklare delning med siffror, QR-kod och länk är publicerad och databasen är uppdaterad. Väntar på test på riktiga mobiler.** |
| 4a. Övningsbord för en person | **Byggt och publicerat. Knappen "Kan inte" är också publicerad.** |
| 4b. Spela tillsammans, var och en på sin mobil | Inte börjad |
| 4c. Barnläge och finputs | Inte börjad |

**Nästa steg:**

1. Koppla användarens mobil med en första inbjudan, se "Den första mobilen" nedan. Prova sedan en mobil till.
2. Bygg 4b först när delningen och övningsbordet är godkända. Reglerna för "Kan inte" med flera spelare står i `PROMPT.md`.

Bestämt för 4b och 4c (förslaget som användaren sa ja till):

- Databasen sköter högen och utdelningen. En startar spelet, de andra går med på sin mobil.
- Tappar någon nätet fortsätter spelet. Personen får sina missade brickor när den är tillbaka.
- Kommer ingen till sista GO kan omgången avslutas om alla godkänner. Olagda brickor ger minus.
- Ställningen visas när alla har godkänt. Den som startade spelet kan hoppa över någon som har lämnat.
- Kvar från `PROMPT.md`: brickornas antal och poäng ska gå att ändra under Inställningar. Tabellen är `STANDARD` i `korsord.js`, och varje omgång bär redan med sig sina egna poäng.

## Var ligger appen?

- Appen: https://golfsam.github.io/marklunds-go/
- Koden: https://github.com/GolfSAM/marklunds-go

Repot är öppet för alla. Lägg därför aldrig in nycklar, koder, spelarnas namn eller säkerhetskopior.
`PROMPT.md`, `CLAUDE.md` och `referens/` finns bara på datorn och laddas inte upp (se `.gitignore`).

Appen uppdateras av sig själv någon minut efter att en ändring har skickats till grenen `main`. Fråga innan något publiceras.

## Så fungerar den

1. Lägg till spelare och starta ett nytt spel.
2. Efter varje omgång skriver protokollföraren in en totalpoäng per spelare.
3. Tryck på **Spara omgången**. Poängen är hemliga tills någon väljer **Visa ställningen**.
4. **Avsluta spelet** visar resultatet från sista plats till vinnaren. Sedan finns spelet i historiken.

Dessutom finns:

- **Maratontabell:** alla avslutade spel ihopräknade, per år eller för alla tider, och rekord. Pågående spel räknas aldrig med.
- **Logga ett tidigare spel:** ligger under Historik. Skriv poäng per omgång eller bara totalen.

- **Öva på spelbordet:** en person bygger korsord i mobilen. Kan man inte lägga alla brickor trycker man på **Kan inte** och får en ny. Övningen sparas bara på mobilen, under en egen nyckel, och räknas aldrig med någonstans.

Så räknas snittet: poäng delat med antal omgångar. Loggade spel där ingen vet antalet omgångar räknas med i totalen men inte i snittet. Delad vinst räknas som en vinst för var och en.

## Dela mellan mobiler

Delningen är frivillig och finns under **Dela med familjen**. Sedan ser alla samma spelare och spel.

- **Bjud in en mobil** (på en mobil som är med) visar 6 siffror, en QR-kod och **Skicka en länk**. De hör till samma inbjudan, som gäller i 10 minuter och för en mobil.
- **Gå med** (på den nya mobilen): skriv siffrorna, skanna QR-koden med kameran eller öppna länken.
- På iPhone har appen på hemskärmen ett eget minne. Skriv därför siffrorna där, i stället för att öppna länken i Safari.
- Har den nya mobilen egna spel läggs allt ihop. En kopia av hur det var innan sparas på mobilen.
- Efter 5 felaktiga försök slutar siffrorna att gälla. Länken och QR-koden går inte att gissa och gäller tiden ut.

**Den första mobilen.** Är ingen mobil med finns ingen som kan bjuda in. Kör då raden som står överst i `supabase/marklunds-go.sql` i SQL Editor, eller be Claude. Den ger 6 siffror att skriva under **Gå med**.

**Så hänger det ihop**

- Databasen ligger i Supabase-projektet GolfSAM. Allt ligger i ett eget schema, `marklunds_go`, och fyra funktioner som börjar på `marklunds_go_`: `synk`, `bjud_in`, `inbjudan_lage` och `ga_med`. Inget annat i projektet används eller ändras.
- Inbjudan byts mot den långa familjekoden, som sedan bara ligger i mobilens minne. Den visas aldrig, och får aldrig stå i koden, i README eller på GitHub. Adressen och den öppna nyckeln i `delning.js` får synas.
- `ga_med` svarar med `{ fel }` i stället för att avbryta. Annars skulle databasen ångra räkningen av felaktiga försök.
- Planen är att senare flytta databasdelen till ett eget Supabase-projekt för blandade småprojekt, när DLG Arcade har flyttat och lämnat en ledig plats. Kör då filen i det nya projektet, flytta raderna i `familj` och `dokument` (och räknaren `rev`) och byt adress och nyckel i `delning.js`.
- Utan nät sparas allt på mobilen och skickas när nätet är tillbaka.
- Att visa ställningen gäller bara den egna mobilen, så att den förblir hemlig för de andra.
- Har två mobiler ändrat olika saker behålls båda. Har de ändrat samma siffra gäller den som skickades sist. Ett borttaget spel tas bort hos alla.

## Bra att veta om det som sparas

- Allt sparas i webbläsaren på den mobil man använder. Inget skickas någonstans om man inte har slagit på delningen.
- Det som sparas hör ihop med webbadressen. Byter appen adress följer spelen inte med av sig själva. Använd Säkerhetskopia för att flytta dem.
- På iPhone: lägg appen på hemskärmen innan ni börjar spela. Safari kan annars rensa sparade uppgifter om sidan inte har använts på ett tag, och appen på hemskärmen har sitt eget minne.
- Rensar man webbläsarens data försvinner spelen. Gör därför en säkerhetskopia ibland.

## Starta appen på datorn

Öppna Terminal, gå till den här mappen och kör:

```bash
python3 -m http.server 8123 --bind 127.0.0.1
```

Öppna sedan `http://localhost:8123` i webbläsaren.

## Filerna

| Fil | Vad den gör |
|---|---|
| `index.html` | Sidan som laddar allt annat |
| `style.css` | Färger, storlekar och utseende. Färgerna står överst |
| `app.js` | Alla skärmar och knappar |
| `rakna.js` | All räkning: summor, ställning och vinnare |
| `korsord.js` | Regler för spel i mobilen: brickor, hög, korsord, GO och poäng |
| `bord.js` | Spelbordet: dra, trycka, zooma och flytta ord |
| `lagring.js` | Hur uppgifterna ser ut, kontroll av dem och säkerhetskopian |
| `delning.js` | Vad som skickas mellan mobilerna och hur ändringar slås ihop |
| `qr.js` | Ritar QR-koden i appen |
| `supabase/marklunds-go.sql` | Databasdelen. Kan köras flera gånger utan att något försvinner |
| `sw.js` | Gör att appen öppnas utan nät |
| `manifest.webmanifest`, `ikoner/` | Namn och ikon på hemskärmen |
| `tester/` | Automatiska tester |
| `referens/` | Ett äldre försök med fel spel. Ändra inget där |

## För den som ändrar i koden

- Vanlig HTML, CSS och JavaScript. Inget byggsteg och inga paket.
- Kör testerna med `node --test` i den här mappen. Alla ska bli gröna. Databastesterna hoppas över om paketet `@electric-sql/pglite` saknas. Hur man kör dem står överst i `tester/databas.test.js`.
- Formen på det som sparas beskrivs överst i `lagring.js`. Ändras den måste `VERSION` höjas och gamla uppgifter räknas om, så att ingen historik går förlorad. Höj `VERSION` i `delning.js` samtidigt.
- Varje spel har fältet `typ`, som är `fysiskt` eller `loggat`. Digitala spel kan få en egen typ i etapp 4b.
- En borttagen spelare tas aldrig bort ur uppgifterna utan märks med `borttagen`, eftersom gamla spel pekar på den.
- Ett pågående spel får aldrig avslöja poäng någonstans, inte heller i maratontabellen.
- Läggs en ny fil till i appen ska den också in i listan i `sw.js`.
