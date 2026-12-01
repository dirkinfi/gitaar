# Gitaar

Een simpele oefenapp voor gitaar op de iPad. De app luistert via de microfoon of je de goede noot speelt.

**Adres:** https://dirkinfi.github.io/gitaar

## Op de iPad zetten

1. Open het adres hierboven in **Safari**.
2. Tik op het deel-icoon en kies **Zet op beginscherm**.
3. Open de app voortaan via het icoon. De eerste keer vraagt hij of hij de microfoon mag gebruiken: tik op **Sta toe**.

## Wat er in zit

- **Oefeningen**: tik op een oefening. De noot die nu moet licht paars op, goede noten worden groen. Bij een fout schudt de noot en telt de foutenteller op. Aan het eind krijg je sterren (3 bij geen fouten, 2 bij 1 tot 4 fouten, anders 1) en confetti. Na elke goede noot klinkt een kort succes-geluid; dat kun je uitzetten in Instellingen.
- **Timer-oefening**: de tijd loopt vanaf de eerste goede noot tot en met de laatste. De beste tijd wordt op de iPad bewaard en staat op de oefening in de lijst.
- **Luistertest** (onderaan de lijst): laat zien welke noot de app hoort. Handig om de gevoeligheid uit te proberen.
- **Instellingen** (tandwiel):
  - *Gevoeligheid*: **Streng** (zuiver en duidelijk), **Normaal** (goede fret, mag iets vals of rommelig) of **Soepel** (ook goed als je vinger op het fretbalkje zit, dus een fret ernaast).
  - *Twee snaren in één haal*: één toon is genoeg, of alle tonen moeten klinken.

## Eigen melodieën in de app

Met **＋ Eigen melodie** (onder de lijst) typ je een melodie in dezelfde notatie als hieronder. Je ziet meteen de tab. De melodie wordt bewaard op dat apparaat (label "op dit apparaat") en is te bewerken via ✎.

- **Deel** maakt een link waar de melodie in zit. Open hem op een ander apparaat en tik op *Bewaren*.
- **🔊 Luister** speelt de melodie af met een nagebootste gitaar (ook bij het oefenen).
- **Kopieer voor GitHub** zet het blok op het klembord, klaar om in `oefeningen.json` te plakken. Daarna staat hij op alle apparaten en kun je de eigen versie verwijderen.

Let op: eigen melodieën staan alleen op dat ene apparaat en kunnen verdwijnen als Safari de websitegegevens wist.

## Een oefening toevoegen

Alle oefeningen staan in [`oefeningen.json`](oefeningen.json). Voeg een blok toe, bijvoorbeeld:

```json
{
  "titel": "Seven Nation Army",
  "artiest": "The White Stripes",
  "uitleg": "Rustig beginnen.",
  "noten": "A7 A7 A10 A7 A5 A3 A2"
}
```

- `titel` en `noten` zijn verplicht, `artiest` en `uitleg` niet.
- Zet `"timer": true` erbij voor een oefening waarbij de tijd wordt bijgehouden.
- Een `|` in `noten` is een maatstreep; die is alleen voor de weergave.
- Let op de komma's tussen de blokken. Na het opslaan (commit op `main`) staat de oefening binnen een paar minuten online.

## Tab-notatie

Een noot is een snaarletter plus een fretnummer:

| Letter | Snaar |
| --- | --- |
| `E` | dikke E-snaar (6) |
| `A` | A-snaar (5) |
| `D` | D-snaar (4) |
| `G` | G-snaar (3) |
| `B` | B-snaar (2) |
| `e` | dunne e-snaar (1) |

Voorbeelden: `A4` is A-snaar fret 4, `e0` is de dunne e-snaar los, `E0+A2` zijn twee snaren in één haal.

## Voor ontwikkelaars

Gewone HTML, CSS en JavaScript zonder bouwstap. Lokaal draaien: `python3 -m http.server` en open http://localhost:8000. Tests: `npm test` (Node 20 of nieuwer).
