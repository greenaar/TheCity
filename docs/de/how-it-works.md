[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../how-it-works.md)

# Wie es funktioniert

Die Mechanik hinter dem Dorf: was ein Bewohner ist, was Wirtschaft und Gesellschaft antreibt und welche Rolle die KI spielt.

## Die Idee

Lässt man Sprachmodell-Agenten einfach miteinander reden, entsteht meist höfliches Geplauder, das sich im Kreis dreht. Lebendig wirkt eine Welt erst durch **Knappheit und Folgen**: Hunger, Geld, Zeit, knapper Wohnraum, Dinge, die man verlieren kann.

TheCity ist deshalb andersherum gebaut:

- **Die Welt läuft nach harten Regeln.** Korn wird angebaut, gemahlen und gebacken. Holz wird geschlagen. Werkzeug wird aus Erz und Holzkohle geschmiedet. Häuser verfallen, Winter sind lang. All das ist reine TypeScript-Simulation (`server/`).
- **Die Modelle entscheiden nur, was ein Bewohner will und was er sagt.** Ein kleines Entscheidungsmodell wählt zwischen konkreten Möglichkeiten. Ein Sprachmodell schreibt Gespräche und Zeitung. Ganz ohne Modell läuft das Dorf trotzdem weiter, mit Regeln und Satzvorlagen.

Zeit: Bei Tempo 1× dauert ein Dorfjahr etwa eine echte Woche. Schneller geht es mit 2×, 5×, 10×, 25×, 50× oder 250×. Ruhige Nächte, in denen fast alle schlafen, laufen automatisch im Zeitraffer bis zum Morgen.

## Was ein Bewohner ist

Jeder Agent hat:

- **Temperament** als Zahlen, die direkt im Code wirken und nicht nur im Prompt stehen: Neugier, Ängstlichkeit, Geselligkeit, Sturheit. Kinder erben eine Mischung der Werte ihrer Eltern, mit etwas Mutation.
- **Ein Gewissen** mit nichtlinearer Kurve. Kleinigkeiten lassen es kalt. Wiederholtes Unrecht stumpft es ab. Große Not lässt es kippen. Reue stellt es teilweise wieder her.
- **Gefühle**, getrennt in gefühlten und gezeigten Zustand. Andere lesen sie ungenau. So sind Verstellung, Mitgefühl und Missverständnisse möglich.
- **Bedürfnisse** (Hunger, Ruhe, Gesellschaft, Neugier …), einen Beruf, ein Zuhause, Geld und Besitz.
- **Gedächtnis und Beziehungen**: was er gesehen und gehört hat, Freunde, Rivalen, Fehden, Ruf. Jeder weiß nur, was er selbst erlebt hat oder was man ihm erzählt hat.
- **Träge Überzeugungen**: Kleine Stöße federn zurück. Nur wiederholte Erfahrung oder ein einschneidendes Erlebnis verschiebt sie dauerhaft. Junge sind formbar, Alte zäh.
- **Lebensziele**: ein Partner, Kinder, ein eigenes Haus, ein Handwerk. Bewohner altern, heiraten, bekommen Kinder, ziehen zu oder weg und sterben. Ihr Leben bleibt in der Chronik erhalten.

Mit der Zeit kommen **besondere Figuren** als Fremde ins Dorf, etwa ein Gaukler, ein Philosoph oder ein Mathematiker. Jede hat ein extremes Temperament und eigene Einfälle. Dazu kommt ein Paar übernatürlicher Besucher, deren wahre Natur nur der Beobachter kennt.

<table>
<tr>
<td width="50%"><img src="../images/person-panel.jpg" alt="Fenster einer Person mit Zielen, Familie und Erinnerungen"><br><sub>Ein Klick auf jemanden, und man liest in seinem Leben</sub></td>
<td width="50%"><img src="../images/house-inside.jpg" alt="Ein Haus ohne Dach, mit Möbeln und Leuten"><br><sub>Ein Klick auf ein Haus hebt das Dach ab</sub></td>
</tr>
</table>

## Was im Dorf passiert

**Wirtschaft:** echte Güter statt pauschaler „Nahrung“. Es gibt Höfe und Felder, Mühle, Bäckerei, Fischerei und Viehzucht, Wald, Steinbruch, Lehm, eine Schmiede mit Kohlenmeiler, Erzgrube und Rennofen. Karren fahren Waren, Markt und fahrende Händler kaufen und verkaufen. Eine kleine Marktsteuer geht in die Gemeindekasse. Unterhalt, Feste und der jährliche Zins an den Lehnsherrn nehmen das Geld wieder aus dem Spiel.

**Wissen:** Die Welt hat eigene, **erfundene Naturgesetze**, die ein Sprachmodell nicht schon kennen kann, zum Beispiel ein Kraut, das nur nach Regen gegen Fieber hilft. Bewohner vermuten, probieren vor Zeugen aus, irren sich, streiten mit Skeptikern und Hütern des alten Wissens und geben Wissen weiter, lückenhaft. Ein Wissensbaum mit sieben Zeitaltern schaltet Großprojekte des Rats frei: Steinwege, Laternen, Wasserleitung, Schule, Kornspeicher, Rathaus, Stadtmauer und weitere. Ab 160 Einwohnern kann das Dorf das Stadtrecht bekommen.

**Den Ort verändern:** Nichts muss dort bleiben, wo es zuerst gebaut wurde. Kleines machen ein bis drei Leute, sobald das Dorf weiß, wie es geht: ein Gartenteich, ein ebenes Grundstück, eine gerade Gasse, ein leeres Haus, das für seine Bretter zerlegt wird. Großes geht durch den Rat und braucht Geld, die passenden Gesetze, Werkzeug, Leute und Wochen, in denen man zusehen kann: Eine Schule zieht um, das Kaufhaus ersetzt drei Häuschen, eine Straße bekommt einen neuen Verlauf, der Fluss wird breiter, ein Hügel verschwindet.
- **Erst der neue Platz, dann der alte.** Niemand muss ein Zuhause verlassen, bevor das nächste fertig ist, und es gibt etwas für die Mühe. Wen es betrifft, der stimmt auch so ab.
- **Erde verschwindet nicht.** Was aus einem Teich kommt, liegt auf einem Haufen, bis jemand einen Hügel braucht.
- **Das übrige Dorf macht weiter.** Nur der geänderte Teil wird an den Browser geschickt und neu gezeichnet.

**Gesellschaft:**
- Kirche und Pfarrer. Irgendwann kommt ein neuer Pfarrer, und das Dorf muss sich an ihm reiben.
- Ein Wirtshaus als Gegenpol zur Kirche.
- Weiler, die zu Dörfern mit Ältesten, Abgaben, Rivalitäten und eigenem Willen heranwachsen.
- Nachbarstädte jenseits der Karte, die Kundschafter finden, sobald 60 % erkundet sind: Handel, Nachrichten, Heiraten, Briefe, Groll.
- Krankheiten, die von Mensch zu Mensch gehen: anfangs harmlos, ernst erst in einem größeren, älteren Ort.
- Herden mit Nachwuchs, Wölfen und Hirten; Stammbaum und Lebensgeschichte für jede Person.
- Ein Dorfrat, der über Regeln und Projekte abstimmt, und ein Dorfgericht für Diebstähle.
- Fehden und Ruf. Mit der Zeit bilden sich Gilden, manche davon geheim.
- Lehrlinge, Feste, Hochzeiten und Begräbnisse.
- Werben vor der Ehe, Trennungen und, selten, heimliche Affären. Nachbarn bemerken etwas, das Dorf tratscht, und ein betrogener Ehepartner kann es erfahren.

**Ein höheres Wesen:** Einzelne Bewohner spüren „etwas am Waldrand“. Der Glaube verbreitet sich durch Gerede, und der Rat kann über einen Altar abstimmen (der Pfarrer ist dagegen). Das Wesen erfüllt Wünsche, gute wie böse, spricht zum Wechsel der Jahreszeiten in Rätseln und kann verschwinden, wenn niemand mehr an es glaubt.

**Schicksal:** Eine Ereignis-Regie hält die Spannung hoch, mit Missernten, Hochwasser, Bränden, Krankheiten und Fremden, die Gerüchte mitbringen. So wird es dem Dorf nie zu bequem. Vor den gefährlichen Ereignissen bleibt ein junges Dorf verschont, bis es alt, groß, dicht und kundig genug ist, siehe [Schwellen](gates.md).

**Das Dorf lesen:**
- eine tägliche **Zeitung**
- eine **Chronik** mit Alltagsgeschichten, Todesfällen und Wendepunkten
- **Berichte am Ende jeder Jahreszeit**, die echte Änderungen in der Simulation von dem trennen, was es nur im Gerede gibt
- ein laufender Bericht über das höhere Wesen
- auf Wunsch eine tägliche Zusammenfassung in Discord (`tools/discord-daily.ts`)

## Wer entscheidet: Regeln und Modelle

TheCity spricht mit bis zu drei lokalen Modellservern. Alle sind optional.

| Rolle | Aufgabe | Unser Aufbau | Variable |
|---|---|---|---|
| **Entscheidungen** | Bewertet die konkreten Möglichkeiten eines Bewohners (z. B. „Geldbörse zurückgeben“ oder „behalten“) nach Persönlichkeit, Werten und Lage. Liefert Wahrscheinlichkeiten, keinen Text. | Jeff-1.1-Qwen-4B, ein offenes Entscheidungsmodell nach dem Vorbild von JEV, auf `:8013` (`ai/run-jeff.sh`) | `JEV_URL`, `JEV_MODEL` |
| **Dialoge** | Schreibt Gespräche zwischen zwei Bewohnern als JSON (4–8 Zeilen, Streit, Einigung, Gefühle). Den Ausgang geben die Regeln vor. | „dorf-dialog“, ein Qwen3-4B, destilliert aus dem großen Modell, als 4-Bit-GGUF in llama.cpp `llama-server` auf `:8016` (`ai/run-dorf.sh`) | `DIALOG_LLM_URL`, `DIALOG_LLM_MODEL` |
| **Texte** | Zeitung, Chronik, Berichte jeder Jahreszeit, das Orakel, Einfälle der besonderen Figuren, neue Pläne für die Bewohner; außerdem Ersatz für die Dialoge. | Beliebiger OpenAI-kompatibler Chat-Endpunkt (bei uns ein Modell mit rund 26 Mrd. Parametern in vLLM auf `:8000`) | `LLM_URL`, `LLM_MODEL` |

Grundsätze:

- **Fallen die Modelle aus, entscheiden die Regeln.** Ist ein Modell langsam oder nicht erreichbar, entscheiden die Regeln, und für Dialoge gibt es Vorlagen. Die Simulation wartet nie auf ein Modell.
- **Budgets und Zeitlimits** begrenzen die Zahl der Aufrufe. Über Tempo 25× werden keine KI-Dialoge geschrieben.
- **Ein Modell handelt nie selbst.** Seine Pläne dürfen nur Bedingungen und Handlungen aus einer festen Liste verbinden. Der Server prüft jeden vor dem ersten Einsatz und beim Laden eines Dorfs noch einmal.
- **Prompts enthalten Wörter und Zahlen**, etwa Temperament, Gewissen, Freunde, Gegner und die Streitfrage. Nichtlineare Teile wie die Gewissenskurve bleiben im Code.
- Auf Wunsch wird jede Chat-Anfrage mit Prompt, Antwort, Tokens und Antwortzeit **mitgeschrieben** (`data/llm-capture.jsonl`). Das dient als Trainingsdaten für die Destillation. `tools/llm-usage.ts` wertet die Datei aus.

## In Ruhe wachsen: die Schwellen

Ein junges Dorf braucht Zeit, um zu wachsen und zu lernen. Brände, Hochwasser, Räuber und über hundert kleinere Missgeschicke warten jeweils, bis das Dorf alt, groß, dicht und kundig genug ist. [Schwellen](gates.md) nennt sie alle mit ihren Zahlen.

## Wo es weitergeht

Die [Entwurfsnotizen](README.md#entwurfsnotizen) beschreiben jeden Teil genau: Wirtschaft, Drama, Gilden, Geld, Land und alles andere (auf Englisch).
