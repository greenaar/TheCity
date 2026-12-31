[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../playing.md)

# Zuschauen und Spielen

Was auf dem Bildschirm zu sehen ist, wie man sich darin bewegt und wo man was findet. Die Seite liefert der Server selbst: Man öffnet seine Adresse in einem Browser mit WebGL2 oder nimmt das [Desktop-Programm](desktop-client.md).

<p align="center"><img src="../images/square-summer.jpg" width="820" alt="Marktplatz mit Ständen, Leuten, Kirche und Schienen"><br><sub>Der Platz an einem Sommermorgen, mitsamt Brunnen, Bahn und Kundschaft</sub></p>

## Bedienung

| Eingabe | Wirkung |
|---|---|
| Linke Maustaste ziehen / `W A S D` / Pfeiltasten | verschieben |
| Rechte oder mittlere Maustaste ziehen, `Umschalt` + ziehen | drehen und neigen |
| `Q` / `E` | drehen |
| `R` / `F` | steiler / flacher |
| Mausrad, `+` / `-` | zoomen |
| `Pos1` | Kamera zurücksetzen |
| Klick | Person oder Gebäude auswählen |
| `Esc` | Fenster schließen |
| `Leertaste` | Pause / 1× (Passwort nötig) |
| `/`, `Strg+F` | Suche |

## Was man sieht

- Schräger Diorama-Blick mit sanften Hügeln, Fluss, Wald, Sonne und Schatten, Tag und Nacht, Jahreszeiten und Wetter.
- Jedes Haus ist individuell, abgeleitet aus Name und Wohlstand (Dachform, Putzfarbe, Fachwerk, Größe). Ratsbauten haben einen eigenen Stil, Schilder und ein Dorfwappen. Einweihungen gibt es mit Girlanden und Konfetti.
- Animierte Bewohner und Tiere, Karren, Sprechblasen und Gefühlszeichen. Wissen wird in der Welt sichtbar: Pflugfurchen, Bienenkörbe, Glasfenster, eine Windmühle …

<table>
<tr>
<td width="50%"><img src="../images/cows.jpg" alt="Kühe auf der Weide"><br><sub>Kühe auf der Weide</sub></td>
<td width="50%"><img src="../images/square-winter.jpg" alt="Der Platz und die Dächer ringsum unter Schnee"><br><sub>Winter. Der Markt geht weiter, mit Handschuhen</sub></td>
</tr>
</table>

## Fenster

- Person: Bedürfnisse, Gefühle, Beziehungen, Erinnerungen, Ziele
- Haus: wer drin ist und wie es den Leuten geht
- Übersicht mit Reitern: Verlauf, Dorfordnung, Land, Wirtschaft, Schmiede, Seelenwaage, Das Wesen, Gilden, Entwicklung, Kasse
- Chronik, Zeitung und Berichte
- das Dorfbuch: was zuletzt geschah, Leute, denen man folgt, die ganze Geschichte zum Drucken

<table>
<tr>
<td width="50%"><img src="../images/person-panel.jpg" alt="Fenster einer Person mit Zielen, Familie und Erinnerungen"><br><sub>Ein Klick auf jemanden, und man liest in seinem Leben</sub></td>
<td width="50%"><img src="../images/house-inside.jpg" alt="Ein Haus ohne Dach, mit Möbeln und Leuten"><br><sub>Ein Klick auf ein Haus hebt das Dach ab</sub></td>
</tr>
<tr>
<td width="50%"><img src="../images/development-tab.jpg" alt="Übersicht mit dem Reiter Entwicklung: Zeitalter, Wirkungen und fertige Bauten"><br><sub>Der Reiter Entwicklung: was das Dorf weiß, gebaut hat und als Nächstes bauen könnte</sub></td>
<td width="50%"><img src="../images/economy-tab.jpg" alt="Übersicht mit dem Reiter Wirtschaft: Vorräte, Felder und Arbeitskräfte"><br><sub>Der Reiter Wirtschaft: Jeder Sack Korn ist gezählt</sub></td>
</tr>
<tr>
<td width="50%"><img src="../images/village-book.jpg" alt="Pergamentseite: was zuletzt geschah"><br><sub>Das Dorfbuch erzählt, was man verpasst hat</sub></td>
<td width="50%"><img src="../images/gazette.jpg" alt="Zeitung mit Hochzeitsfoto und Leserbriefen"><br><sub>Die Dorfzeitung, mit Foto und Meinungen</sub></td>
</tr>
</table>

## Was es noch gibt

- **Suche** (`/` oder `Strg+F`) nach lebenden, verstorbenen und fortgezogenen Bewohnern.
- **Gott-Modus** (mit Passwort): Ereignisse auslösen, Tempo ändern.
- Ein Klick auf ein gemeinsames Gebäude (Kirche, Brunnen, Hof, Wirtshaus, Schule, Mine …) zeigt, wie alt es ist, wie viel dort los ist, welche Waren es gibt und was dort erreicht wurde.
- Ein Klick auf eine Baustelle zeigt, wie weit sie ist, welches Material fehlt, wie viele Tage es noch dauert und wer dort gearbeitet hat.
- **Zeitraffer** der Karte, ein Bild pro Jahreszeit, und der **Klang** des Dorfes (anfangs aus).
- Ein Klick auf ein Haus hebt das Dach ab; der Knopf im Fenster setzt es wieder auf.

## Grafik und Leistung

- **Wetter-Effekte** (Einstellungen → Optionen, nur für diesen Browser): Regen, Schnee, Hagel und starker Wind. Von Haus aus aus, weil sie Grafikleistung kosten; im Dorf hängt nichts davon ab.
- Grafikqualität niedrig, mittel oder hoch, automatisch gewählt und einstellbar.
- **Leistungsanzeige** (`F3` oder `?perf=1`): Bilder pro Sekunde, Zeichenaufrufe, Dreiecke und Zeichengröße. Bei automatischer Qualität richtet sich die Zeichengröße nach dem Tempo der Grafikkarte.
- **Schatten** (Einstellungen → Optionen, nur für diesen Browser): voll, begrenzt oder aus.
- Ein **Ladebalken** zeigt beim ersten Laden, wie viel noch fehlt.
- **Einstellungen** (mit Passwort): speichern, laden, Optionen (Bitten und Wetter-Effekte, beide von Haus aus aus) und ein neues Dorf mit Landschaft, Gründungsgeschichte und Zielen.

## Feste Ansichten und die alte Karte

URL-Parameter für feste Ansichten (auch für Screenshots): `?cam=x,z,abstand,drehungGrad&minute=720&season=summer`.

Die alte 2D-Ansicht gibt es noch unter `/2d`. Dort kann man nur zuschauen, weil sie kein Passwort mitschickt.
