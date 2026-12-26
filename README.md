# Marklunds GO

En app för mobilen som håller reda på poängen när familjen spelar ordspelet GO.
Reglerna och alla etapper står i `PROMPT.md`.

## Var är vi?

| Etapp | Läge |
|---|---|
| 1. Mata in, summera och spara | Klar och godkänd |
| 2. Maratontabell och extra funktioner | **Byggd och publicerad. Väntar på test och godkännande.** |
| 3. Dela mellan mobiler | Inte börjad |
| 4. Spela i mobilen | Inte börjad |

**Nästa steg:** familjen provar etapp 2 på mobilen. Börja inte på etapp 3 (dela mellan mobiler) innan etapp 2 är godkänd.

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
- **GO-räknare:** öppnas från omgången. Visar hur många brickor var och en ska ha, hur många som är kvar i högen och när sista rundan börjar. Frivillig.
- **Logga ett tidigare spel:** ligger under Historik. Skriv poäng per omgång eller bara totalen.

Så räknas snittet: poäng delat med antal omgångar. Loggade spel där ingen vet antalet omgångar räknas med i totalen men inte i snittet. Delad vinst räknas som en vinst för var och en.

## Bra att veta om det som sparas

- Allt sparas i webbläsaren på den mobil man använder. Inget skickas någonstans.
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
| `lagring.js` | Hur uppgifterna ser ut, kontroll av dem och säkerhetskopian |
| `sw.js` | Gör att appen öppnas utan nät |
| `manifest.webmanifest`, `ikoner/` | Namn och ikon på hemskärmen |
| `tester/` | Automatiska tester |
| `referens/` | Ett äldre försök med fel spel. Ändra inget där |

## För den som ändrar i koden

- Vanlig HTML, CSS och JavaScript. Inget byggsteg och inga paket.
- Kör testerna med `node --test` i den här mappen. Alla ska bli gröna.
- Formen på det som sparas beskrivs överst i `lagring.js`. Ändras den måste `VERSION` höjas och gamla uppgifter räknas om, så att ingen historik går förlorad.
- Varje spel har fältet `typ`, som är `fysiskt` eller `loggat`. Digitala spel kan få en egen typ i etapp 4.
- En borttagen spelare tas aldrig bort ur uppgifterna utan märks med `borttagen`, eftersom gamla spel pekar på den.
- Ett pågående spel får aldrig avslöja poäng någonstans, inte heller i maratontabellen.
- Läggs en ny fil till i appen ska den också in i listan i `sw.js`.
