# Gitaar

Een simpele oefenapp voor gitaar op de iPad. De app luistert via de microfoon of je de goede noot speelt.

**Adres:** https://dirkinfi.github.io/gitaar

## Op de iPad zetten

1. Open het adres hierboven in **Safari**.
2. Tik op het deel-icoon en kies **Zet op beginscherm**.
3. Open de app voortaan via het icoon. De eerste keer vraagt hij of hij de microfoon mag gebruiken: tik op **Sta toe**.

## Wat er nu in zit (stap 1: luistertest)

- **Wat hoor ik?** laat zien welke noot je speelt, hoe zuiver hij is en waar je hem op de gitaar kunt spelen.
- **Oefen één stap**: kies een noot of twee snaren tegelijk en kijk of de app hem goed rekent.
- **Instellingen** (tandwiel):
  - *Gevoeligheid*: **Streng** (zuiver en duidelijk), **Normaal** (goede fret, mag iets vals of rommelig) of **Soepel** (ook goed als je vinger op het fretbalkje zit, dus een fret ernaast).
  - *Twee snaren in één haal*: één toon is genoeg, of alle tonen moeten klinken.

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
