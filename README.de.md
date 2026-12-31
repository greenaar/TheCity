<p align="center"><img src="client/assets/favicon.png" width="128" alt="TheCity"></p>

# TheCity

*[English version](README.md)*

**Ein mittelalterliches Dorf, das sich selbst erzählt.** TheCity simuliert ein Dorf, das von KI-Agenten bewohnt wird. Über 150 Bewohner arbeiten, handeln, tratschen, streiten, verlieben sich und beten. Sie entdecken die (erfundenen) Naturgesetze ihrer Welt, gründen Gilden, stimmen im Dorfrat ab, ziehen Kinder groß und sterben irgendwann. Man sieht ihnen in einem 3D-Diorama im Browser zu, liest ihre Zeitung und Chronik und greift auf Wunsch als „Gott“ ein.

Alles läuft lokal, eine Cloud-API ist nicht nötig.

> **Dies ist ein Fork, und sein Fundament stammt größtenteils von anderen.** TheCity wurde von [**Anselm68**](https://github.com/Anselm68/TheCity) geschaffen. [**Marx2**](https://github.com/Marx2/TheCity) hat Docker Compose mit dem Entscheidungsmodell auf der CPU, die englische und polnische Fassung, Romanzen, Spielstände und vieles mehr ergänzt. Dieser Fork baut auf beiden auf. Siehe [Danksagungen](#lizenz-und-danksagungen).

> Oberfläche und Texte im Spiel gibt es auf **Englisch** (Standard) und **Deutsch**. Die Sprache wird einmal beim Anlegen einer Welt gewählt und lässt sich danach nicht mehr ändern (siehe [Sprache](#sprache)). Code-Kommentare, Logs und die Entwurfsnotizen in `docs/` sind englisch.

---

<p align="center"><img src="docs/images/village.jpg" alt="Ein Dorf im neunten Jahr: Marktplatz, Kirche, Eisenbahn und ein Ballon"><br><sub>Ein Dorf im neunten Jahr: Marktplatz, Kirche, Eisenbahn und ein Ballon</sub></p>

## Inhalt

1. [Die Idee](#die-idee)
2. [Was ein Bewohner ist](#was-ein-bewohner-ist)
3. [Was im Dorf passiert](#was-im-dorf-passiert)
4. [Was das Spiel kann](#was-das-spiel-kann)
5. [Schwellen: ab wann Härten möglich sind](#schwellen-ab-wann-härten-möglich-sind)
6. [Wie die KI eingesetzt wird](#wie-die-ki-eingesetzt-wird)
7. [Der 3D-Client](#der-3d-client)
8. [Installation](#installation)
9. [Betrieb mit KI-Modellen](#betrieb-mit-ki-modellen)
10. [Einstellungen](#einstellungen)
11. [Sprache](#sprache)
12. [Daten, Spielstände und Sicherungen](#daten-spielstände-und-sicherungen)
13. [Aufbau des Codes](#aufbau-des-codes)
14. [Entwicklung und Tests](#entwicklung-und-tests)
15. [Destillation des Dialogmodells](#destillation-des-dialogmodells)
16. [Sicherheit](#sicherheit)
17. [Lizenz und Danksagungen](#lizenz-und-danksagungen)

---

## Die Idee

Lässt man Sprachmodell-Agenten einfach miteinander reden, entsteht meist höfliches Geplauder, das sich im Kreis dreht. Lebendig wirkt eine Welt erst durch **Knappheit und Folgen**: Hunger, Geld, Zeit, knapper Wohnraum, Dinge, die man verlieren kann.

TheCity ist deshalb andersherum gebaut:

- **Die Welt läuft nach harten Regeln.** Korn wird angebaut, gemahlen und gebacken. Holz wird geschlagen. Werkzeug wird aus Erz und Holzkohle geschmiedet. Häuser verfallen, Winter sind lang. All das ist reine TypeScript-Simulation (`server/`).
- **Die Modelle entscheiden nur, was ein Bewohner will und was er sagt.** Ein kleines Entscheidungsmodell wählt zwischen konkreten Möglichkeiten. Ein Sprachmodell schreibt Gespräche und Zeitung. Ganz ohne Modell läuft das Dorf trotzdem weiter, mit Regeln und Satzvorlagen.

Zeit: Bei Tempo 1× dauert ein Dorfjahr etwa eine echte Woche. Schneller geht es mit 10×, 25×, 50× oder 250×. Ruhige Nächte, in denen fast alle schlafen, laufen automatisch im Zeitraffer bis zum Morgen.

---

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

---

## Was im Dorf passiert

**Wirtschaft:** echte Güter statt pauschaler „Nahrung“. Es gibt Höfe und Felder, Mühle, Bäckerei, Fischerei und Viehzucht, Wald, Steinbruch, Lehm, eine Schmiede mit Kohlenmeiler, Erzgrube und Rennofen. Karren fahren Waren, Markt und fahrende Händler kaufen und verkaufen. Eine kleine Marktsteuer geht in die Gemeindekasse. Unterhalt, Feste und der jährliche Zins an den Lehnsherrn nehmen das Geld wieder aus dem Spiel.

**Wissen:** Die Welt hat eigene, **erfundene Naturgesetze**, die ein Sprachmodell nicht schon kennen kann, zum Beispiel ein Kraut, das nur nach Regen gegen Fieber hilft. Bewohner vermuten, probieren vor Zeugen aus, irren sich, streiten mit Skeptikern und Hütern des alten Wissens und geben Wissen weiter, lückenhaft. Ein Wissensbaum mit sechs Zeitaltern schaltet Großprojekte des Rats frei: Steinwege, Laternen, Wasserleitung, Schule, Kornspeicher, Rathaus, Stadtmauer und weitere. Ab 160 Einwohnern kann das Dorf das Stadtrecht bekommen.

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

**Schicksal:** Eine Ereignis-Regie hält die Spannung hoch, mit Missernten, Hochwasser, Bränden, Krankheiten und Fremden, die Gerüchte mitbringen. So wird es dem Dorf nie zu bequem. Vor den gefährlichen Ereignissen bleibt ein junges Dorf verschont, bis es alt, groß, dicht und kundig genug ist, siehe [Schwellen](#schwellen-ab-wann-härten-möglich-sind).

**Das Dorf lesen:**
- eine tägliche **Zeitung**
- eine **Chronik** mit Alltagsgeschichten, Todesfällen und Wendepunkten
- **Berichte am Ende jeder Jahreszeit**, die echte Änderungen in der Simulation von dem trennen, was es nur im Gerede gibt
- ein laufender Bericht über das höhere Wesen
- auf Wunsch eine tägliche Zusammenfassung in Discord (`tools/discord-daily.ts`)

---

## Was das Spiel kann

Alles hier ist im Spiel und läuft ganz ohne KI-Modell. „Beginnt, wenn“ nennt, was erfüllt sein muss; einschalten muss man nichts. Für alles, was dem Dorf schaden kann, gelten zusätzlich die [Schwellen](#schwellen-ab-wann-härten-möglich-sind).

### Das Grundspiel

| Bereich | Was es gibt |
|---|---|
| Menschen | Temperament, Gewissen, Bedürfnisse, Gefühle, Gedächtnis, Überzeugungen, Ziele, Altern, Heirat, Kinder, Zuzug und Wegzug, Tod |
| Wirtschaft | Ackerbau nach Jahreszeit, Mühle, Bäckerei, Fischfang, Jagd, Holz, Steinbruch, Lehm, Holzkohle, Erz, Schmiede, Ziegel, Kalk, Glas, Tuch, Leder; Markt, Löhne, Preise, Karawanen |
| Wissen | 185 erfundene Naturgesetze in sieben Zeitaltern, manche erst denkbar, wenn das Dorf das Passende hat ([Liste der 90 neueren](docs/laws.md), englisch), Versuche vor Zeugen, Irrglaube, Lehrlinge, Schule |
| Rat und Geld | Abstimmungen, Steuern, Projekte, Unterhalt, Stiftungen, Lehnsherr, Stadtrecht ab 160 Einwohnern |
| Gesellschaft | Kirche, Wirtshaus, Gilden (manche geheim), Fehden, Ruf, Dorfgericht, das bei Wiederholung härter urteilt (wer nach zwei Bußen immer noch streitet, kommt zum Abkühlen ein paar Tage in die Zelle), Streit, der abklingt oder wächst, Liebschaften und Affären, Freizeit, ein Spielplatz, Wohnstufen von Holz und Stroh bis Stein und Tonziegel |
| Besondere Gäste | Gaukler, Philosoph, Mathematiker und andere; ein Engel und ein Dämon; ein höheres Wesen am Waldrand |
| Zum Mitlesen | Zeitung, Chronik, ein Bericht nach jeder Jahreszeit, Stammbäume und Lebensgeschichten |

### Erweiterungen

<table>
<tr>
<td width="50%"><img src="docs/images/home-repair.jpg" alt="Haus mit Leiter"><br><sub>Eine Leiter vor der Tür: Hier wird an einem Haus gearbeitet</sub></td>
<td width="50%"><img src="docs/images/allotments.jpg" alt="Acht Beete mit Kürbissen und Vogelscheuche"><br><sub>Die Kleingärten, kurz bevor die Kürbisse gewogen werden</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/flea-market.jpg" alt="Stände, Besuch und eine Straßenbahn auf dem Platz"><br><sub>Flohmarkt auf dem Platz, die Straßenbahn fährt mitten hindurch</sub></td>
<td width="50%"><img src="docs/images/barber.jpg" alt="Barbierstube mit gestreifter Säule"><br><sub>Die Barbierstube am Fluss</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/radio-station.jpg" alt="Backsteinhaus mit rotem Mast"><br><sub>Das Funkhaus mit seinem Mast</sub></td>
<td width="50%"><img src="docs/images/motor-car-pond.jpg" alt="Rotes Automobil im Wasser mit Enten"><br><sub>Das erste Automobil. Die Enten hatten Vorfahrt</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/furniture.jpg" alt="Haus ohne Dach: Bett, Tisch, Schaukelstuhl, Kommode und eine schiefe Bank"><br><sub>Möbel aus der Tischlerei, und eine Bank, auf die die Familie stolz ist</sub></td>
<td width="50%"><img src="docs/images/swimming-hole.jpg" alt="Steg, gestreifte Hütten und Leute im Fluss"><br><sub>Die Badestelle an einem Sommernachmittag</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/ice-stall.jpg" alt="Stand und Schlange auf dem Platz"><br><sub>Speiseeis an einem heißen Tag, aus Eis vom Winter</sub></td>
<td width="50%"><img src="docs/images/camp.jpg" alt="Zelte, Kinder und ein Feuer in der Dämmerung"><br><sub>Das Zeltlager am zweiten Abend</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/dentist.jpg" alt="Haus mit einem großen Zahn über der Tür"><br><sub>Die Zahnarztpraxis. Niemand hat es eilig, hineinzukommen</sub></td>
<td width="50%"><img src="docs/images/flying-machine.jpg" alt="Doppeldecker zwischen Kirche und Häusern"><br><sub>Einmal um den Kirchturm</sub></td>
</tr>
</table>

| Erweiterung | Was sie bringt | Beginnt, wenn |
|---|---|---|
| **Straßen** | Erdweg → Schotter → Steinpflaster; Schlamm nach Regen auf schlechten Wegen | die nötigen Gesetze entdeckt sind (Gräben und Wölbung, Pflaster) und der Rat bezahlt |
| **Lebendiger Wald** | Bäume fallen und wachsen nach, Förster und Baumschule, Sägegrube → Wassersäge → Gattersäge | jede Stufe braucht ihr Gesetz und ein Projekt des Rats |
| **Wachsende Karte** | jedes Mal 20 % mehr Land, bis 256 × 192 Felder (das Vierfache des Anfangs) | 70 % des nutzbaren Landes genutzt oder 90 % erkundet und sicher sind |
| **Funde und Gefahren** | neues Land birgt vielleicht Acker, Holz, Stein, Metall, Lehm, Quellen, Wild oder schöne Landschaft; an manchen Orten Wölfe, Räuber, Moor oder Spuk, die man in Gruppen oder mit dem richtigen Beruf beseitigt | von Anfang an, auf unerkundetem Land |
| **Kundschafter** | Leute, die das Unbekannte kartieren und Trupps gegen Gefahren anführen | 40 Einwohner, je 90 weitere einer mehr, höchstens vier |
| **Weiler und Dörfer** | aus Außenhöfen werden Weiler mit Brunnen, Kapelle und Markt | erste Häuser draußen ab 60 Einwohnern; Brunnen ab 3 Häusern, Kapelle ab 5 Häusern und 14 Leuten, Markt ab 8 Häusern und 25 Leuten |
| **Dorfleben** | Älteste, Abgaben, Spezialitäten, Schotterstraßen zwischen den Dörfern, Wettkämpfe, Streit, Abspaltung | ein Weiler zum Dorf geworden ist |
| **Nachbarstädte** | bis zu drei Städte mit eigenen Preisen und eigenem Gedächtnis; Verträge, Nachrichten, Heiraten, Briefe | Kundschafter 60 % der Karte gesehen haben |
| **Krankheiten** | Erkältung und Magenverstimmung von Anfang an, nie tödlich; Fieber und Seuche, Heilkundige, Quarantäne | Ernstes: Schwelle „Krankheit“ |
| **Herden** | Rinder und Schafe mit Nachwuchs, Schlachtung, Milch, Wolle, Hirten | von Anfang an; Wölfe und Viehseuche: Schwelle „Wildnis“ |
| **Pferde und Reisen** | der Rat kauft ein Paar; Fohlen, Wagner, Wagen; schnellere Karren und Pflüge, größere Handelsfahrten; zwei Bewohner reiten in eine Nachbarstadt und bringen Waren, Ideen oder Groll mit | Tag 60, 55 Einwohner und 300 Taler plus 2 je Kopf in der Kasse; Reisen brauchen eine bekannte Stadt |
| **Generationen** | Meister fertigen Erbstücke, die von Hand zu Hand gehen und sich merken, wem sie gehörten; Kinder übernehmen Werkstätten, werden denen ein wenig ähnlich, die sie aufziehen, und lernen deren Handwerk; Familien haben einen Ruf, der sie überlebt | von Anfang an; Streit vor Gericht: Schwelle „Erbstreit“ |
| **Jahreszeiten mit Biss** | im Herbst Brennholz stapeln, Kräuter trocknen, Fleisch räuchern, im Winter heizen; strenger Frost und Dürre; der Rat entscheidet, wer zuerst Holz bekommt und ob Zisternen gebaut werden | Vorsorge von Anfang an; Schwellen „Frost“ und „Dürre“ |
| **Verbrechen und Ordnung** | die Wache folgt Spuren; das Gericht kann die Falschen verurteilen, die das nicht vergessen, und die Wahrheit kommt vielleicht später heraus; Wilderer; eine Räuberbande an der Handelsstraße und ein Trupp dagegen | Diebstahl von Anfang an; Schwellen „Wilderei“ und „Räuber“ |
| **Kultur und Erinnerung** | wahre Begebenheiten werden im Wirtshaus erzählt und ändern sich mit jedem Mal; daraus werden Lieder und jährliche Bräuche; starke Charaktere hinterlassen Redensarten; ein Gedenkstein für die Hauptfigur einer großen Geschichte | erste Geschichte ab Tag 45, Lied nach 5-mal Erzählen, Brauch nach 10, Gedenkstein nach 14 (der Rat stimmt ab) |
| **Häuser und Ruinen** | leere Häuser werden aufgegeben und verfallen; Zugezogene und erwachsene Kinder übernehmen und reparieren sie; je größer ein Bauvorhaben, desto länger dauert es | ein Haus steht seit 60 Tagen leer |
| **Ausbau der Kirche** | Seitenschiffe aus Stein, dann die Große Kirche mit Querschiff und hohem Turm, mit sichtbarem Baufortschritt | 80 Menschen und Kalkmörtel; 140 Menschen und Gewölbebau; jeweils mit Ratsbeschluss |
| **Trampelpfade und wachsender Wald** | Trampelpfade, wo viele gehen; der Wald breitet sich auf ungenutzte Wiesen aus, mit Förster etwa dreimal so schnell | von Anfang an |
| **Leben am Fluss** | ein Anleger mit bis zu drei Fischerbooten und einem Fischbestand, der knapp werden kann; Holzflöße von flussaufwärts, wenn Holz fehlt; eine Seilfähre weit weg von den Brücken; ein Handelskahn, der mehr trägt, schneller ist und keinen Räubern begegnet | 50 Einwohner und das Gesetz „Geklinkerte Boote“; Fähre ab 60, Kahn ab 75 und mit bekannter Nachbarstadt; Flöße mit „Flößerei“; Unfälle: Schwelle „Wasser“ |
| **Pflegefamilien und Alter** | Waisen kommen zu Verwandten, Freunden oder, wenn niemand will, in eine vom Rat bezahlte Familie; Geschwister bleiben zusammen; um Gebrechliche kümmern sich Kinder, Nachbarn oder bezahlte Leute, oder niemand; alte Meister lehren | Pflegefamilien von Anfang an; Pflege im Alter: Schwelle „Pflege“ |
| **Obstgarten** | Samen von Obstbäumen werden ab dem Spätsommer am Waldrand gesammelt, von Entdeckern gefunden oder bei fahrenden Händlern gekauft; aus jedem wird ein Baum seiner Sorte (Apfel, Birne, Kirsche, Pflaume; Quitte und Walnuss nur von Händlern). Veredelte Bäume tragen früher und viel mehr; ein gemischter Garten verliert weniger durch die Obstfäule; das Obst wird für den Winter in Töpfen eingekocht | 55 Einwohner und vier Samen; Obstfäule: Schwelle „Obstfäule“ |
| **Wachstube** | ein kleines Steinhaus am Brunnen mit Laterne, Glocke und zwei Zellen; nachts wärmt sich dort die Wache auf | eine bezahlte Nachtwache (die Gilde), etwa eine Woche Bauzeit |
| **Töpferei** | jemand gräbt Ton und dreht Töpfe, in denen sich Essen länger hält | 60 Einwohner und „Die Töpferscheibe“ |
| **Qualität im Handwerk** | wer sehr gut arbeitet, macht sich langsam einen Namen; die Ware bringt mehr, und Städte fragen namentlich an | von Anfang an; Aufträge ab 60 Einwohnern mit bekannter Nachbarstadt |
| **Spielleute** | ein Bühnenwagen für drei Abende; gespielt werden die Sagen des Dorfes, ernst oder als Posse, und die Hauptperson sitzt im Publikum | 70 Einwohner, Tag 90, eine Sage, nicht im Winter |
| **Kloster** | ein Orden aus vier Leuten mit eigenem Tageslauf: Gebet, Garten, Abschriften, Krankenbesuche; er bittet den Rat um Gefallen und schließt das Tor, wenn man zu oft ablehnt | 140 Einwohner, Tag 360 und zwei Abstimmungen im Rat: das Land, dann der Bau |
| **Zeitraffer** | zu jeder Jahreszeit ein Bild der Karte, mit Schieberegler und Ereignissen | von Anfang an (ältere Welten: ab dem Update) |
| **Klang** | Fluss, Vögel, Regen, Schmiede, Mühle, Glocke und Wirtshaus, lauter, je näher man hinsieht; entsteht im Browser, ohne Tondateien | aus, bis man ihn in der Leiste einschaltet |
| **Dorfälteste, Wahlen, Bürgermeisteramt** | eine Stimme, auf die alle hören; später jedes Jahr eine Wahl mit Reden auf dem Platz und bis zu vier Kandidaturen (Landleute, Handwerk, Kirche, Gelehrte); jede verspricht etwas, und das Dorf merkt sich, ob es gehalten wurde; wer beliebt ist, zieht den Rat auf die eigene Seite | Älteste von Anfang an; Wahlen ab 80 Einwohnern und Tag 120; Bürgermeisteramt mit dem Stadtrecht; Stimmenkauf und Amtsenthebung: Schwelle „Ränke“ |
| **Wasser und Sauberkeit** | jeden Morgen wird Wasser geholt, jede Woche gewaschen; Gräben können verdrecken und das Wasser wird faulig, dann verbreiten sich Krankheiten; der Rat ruft Putztage aus; Latrinen, Abflussrinnen, ein Waschhaus und ein Badehaus mit eigenem Personal | Wasserholen und Waschen von Anfang an; Latrinen ab 55, Waschhaus ab 60, Rinnen ab 80 Einwohnern, jeweils mit ihrem Gesetz; fauliges Wasser: Schwelle „Fäulnis“ |
| **Essen und Trinken** | Bienenkörbe, ein Brauhaus, eine Wirtshausküche mit Tagesgericht, sonntags das Lieblingsessen zu Hause, nach einer guten Ernte eine lange Tafel auf dem Platz | Lieblingsessen und Tafel von Anfang an; Bienen, Hopfen und Kamin brauchen ihr Gesetz; Wirtshausküche ab 60, Brauhaus ab 65 Einwohnern; saures Bier und Schlägereien: Schwelle „Suff“ |
| **Lebendige Wildnis** | Rehe, Wildschweine, Hasen und Füchse in echten Zahlen, die von Wald und Wiese abhängen; Jagd und Wilderei kosten Tiere, ein leerer Wald heißt leere Beutel und hungrigere Wölfe; der Rat kann eine Schonzeit beschließen; auf dem Bildschirm grasen und fliehen die Tiere | von Anfang an; Wildschweine im Feld und Füchse im Hühnerstall: Schwelle „Wildschaden“ |
| **Das Dorfbuch** | die Geschichte, Jahreszeit für Jahreszeit, als Seite zum Lesen, Drucken oder Speichern als PDF, mit Karten, Stammbäumen und Lebensgeschichten; ein Stern merkt sich Leute, denen man folgt; „Während du weg warst“ fasst zusammen, was man verpasst hat | von Anfang an (ältere Welten: ab dem Update) |
| **Erwachsen werden** | Kinder finden Freunde und Rivalen, stellen einander Mutproben, helfen zu Hause; sie träumen von einem Beruf, manchmal gegen den Willen der Eltern; ein Fest für alle, die fünfzehn werden; manche ziehen eine Weile fort und kommen mit Können, Ideen oder jemandem an ihrer Seite zurück | von Anfang an; Wanderjahre ab Tag 120 und 60 Einwohnern; Weglaufen und missglückte Mutproben: Schwelle „Jugend“ |
| **In den Häusern** | ein Klick auf ein Haus hebt das Dach ab: Betten, Herd, Tisch und Regale, und wer gerade darin schläft, isst oder arbeitet; die Möbel zeigen, wie gut es den Leuten geht, wovon sie leben und welche Erbstücke sie haben | von Anfang an |
| **Bitten** (wahlweise) | Leute aus dem Dorf kommen mit einer Frage zu dir: ein Streit, ein Traum, ein leerer Beutel, ein Plan; du antwortest oder schweigst, und beides merken sie sich. Solange sie an sind, kannst du auch ein Tier anklicken und ihm helfen: ein Wunder mit Futter oder Wasser, Heilung und mehr | **von Haus aus aus**: einschalten unter Einstellungen → Optionen; schwere Fragen: Schwelle „Schwere“ |
| **Neue Anfänge** | ein neues Dorf liegt im Flusstal, an der Küste, im Hügelland oder im tiefen Wald; gegründet von Siedlern, Handelsleuten, Pilgern oder Geflüchteten (die mit fast nichts beginnen); bis zu fünf Ziele, wer mag | Auswahl unter Einstellungen → Neues Dorf; bestehende Dörfer bleiben, wie sie sind |
| **Stadtleben** | Viertel mit eigenen Namen und einem Straßenfest im Jahr, acht Arten von Fachläden mit ihren Schildern, vermietete Zimmer, alle zehn Tage Markttag, abends ein Bummel | das Stadtrecht; steigende Mieten und Unruhe: Schwelle „Unruhe“ |
| **Der Krieg zieht vorbei** | Geflüchtete bitten um ein Dach; zwei Nachbarstädte führen Krieg: Einquartierung, teures Eisen, weniger Karawanen, eine Bürgerwehr, jemand reitet los und redet über Frieden; im Dorf wird nie gekämpft | Geflüchtete: Schwelle „Zuflucht“ und eine bekannte Stadt; Krieg: Schwelle „Krieg“ und zwei bekannte Städte |
| **Ein Tag im Leben** | der Tag eines beliebigen Menschen: was geschah, wen man traf, welche Hoffnungen es gibt, dazu eine Tagebuchseite am Abend; „Mit fremden Augen“ geht in der Ich-Perspektive mit | von Anfang an |
| **Hafen** | an der Küste: ein Hafenhaus, ein Steg und bis zu drei Schiffe, die von Frühjahr bis Herbst zu Städten in Übersee fahren und Waren, Taler und Wunderdinge heimbringen; ein Leuchtturm macht die Fahrten sicherer | ein Dorf an der Küste, 70 Einwohner und „Kiel und Spanten“; der Leuchtturm nach dem Hafen; Schiffbruch und Sturmflut: Schwelle „See“ |
| **Tiefer Schacht** | aus der Erzgrube wird ein Schacht mit Förderturm: mehr Erz, ein Bergmann mehr, ab und zu eine Ader mit Kupfer oder Silber; das Grundwasser wird geschöpft, bis ein Pumpwerk das übernimmt | eine Erzgrube, 75 Einwohner und „Stollen mit Stempeln“; das Pumpwerk braucht „Die Kolbenpumpe“; Einsturz und Wassereinbruch: Schwelle „Schacht“ |
| **Leihen und Schulden** | Nachbarn leihen einander Geld und zahlen es Woche für Woche zurück, oder auch nicht; später nimmt eine Gildenbank Erspartes an und verleiht es gegen Zins | Darlehen von Anfang an; die Bank mit dem Stadtrecht und „Doppelte Buchführung“; Bankrott und Ansturm auf die Bank: Schwelle „Ruin“ |
| **Druckerpresse** | eine Druckerei, Flugschriften über Entdeckungen, Lieder und Spott, ein Almanach, der den Höfen hilft; gedrucktes Wissen verbreitet sich schneller | 100 Einwohner und „Bewegliche Lettern“; gedruckte Gerüchte und verbotene Schriften: Schwelle „Druck“ |
| **Tochterdorf** | eine Gruppe zieht fort und gründet ein eigenes Dorf, mit Briefen nach Hause und Karren in beide Richtungen; man kann hingehen und sich umsehen | 130 Einwohner, Tag 600, 12 Entdeckungen, 400 Taler in der Kasse und ein Ratsbeschluss; ein Hungerwinter am Anfang: Schwelle „Tochterdorf“ |
| **Leute von weit her** | Familien aus drei erfundenen Völkern ziehen zu, mit eigener Sprache, eigenen Gerichten, Festen und Handwerkskünsten; sie lernen die Sprache, Kinder schneller, und das Dorf übernimmt Wörter und Rezepte | 65 Einwohner, Tag 180 und Platz zum Wohnen; Misstrauen und Gehässigkeit: Schwelle „Misstrauen“ |
| **Rivalenstadt** | die nächste Nachbarstadt wetteifert um Ruhm: Wettstreite (Tauziehen, Backen, Singen, Rätsel, Wettlauf), umworbene Handwerksleute, besserer Handel für die Seite, die vorn liegt | eine bekannte Nachbarstadt, 70 Einwohner, Tag 240; Sabotage, Zölle und Abwanderung: Schwelle „Rivalität“ |
| **Große Werke** | Dom, Steinbrücke und Stadtmauer dauern Monate bis Jahre, immer nur eines auf einmal, mit Bauleitung und drei Abschnitten, die bezahlt werden müssen; ein fertiger Dom zieht Pilger an | der Dom: 130 Einwohner, das Gewölbe und die steinerne Kirche; Einstürze und steigende Kosten: Schwelle „Gerüst“ |
| **Denkschule** | Streitgespräche auf dem Platz, die Meinungen ändern, eine Schule mit Leitsatz und Gefolge, eine kleine Hochschule, an der junge Leute ein Jahr lang studieren | 65 Einwohner und Tag 150; die Hochschule: 110 Einwohner, das Schulhaus und „Gegenprobe“; Ketzerprozesse: Schwelle „Ketzerei“ |
| **Heilkunde** | Verstauchungen und Schnitte bei der Arbeit, eine ärztliche Praxis, Geburtshilfe, ein ummauerter Kräutergarten, erste Operationen | kleine Verletzungen von Anfang an; die Praxis braucht „Schienen“, der Garten 55 Einwohner; Knochenbrüche, entzündete Wunden, misslungene Kuren und Quacksalberei: Schwelle „Quacksalber“ |
| **Das Dorf bei Nacht** | geheime Kreise, die sich bei Kerzenlicht treffen (Karten, Gedichte, Sterne, eine alte Karte), und eine Nachtwache, deren Stärke von Wachleuten, Laternen und Mauer abhängt | 55 Einwohner und Tag 120; Schmuggel und Einbrüche: Schwelle „Schmuggel“ |
| **Hunde und Katzen** | Tiere mit Namen, Fell und Zuhause: Hunde gehen mit spazieren und bewachen das Haus, Katzen halten Mäuse von den Vorräten fern; sie bekommen Junge, werden alt, werden betrauert und finden ein neues Heim, wenn ihr Mensch stirbt; ein Klick zeigt, wer es ist | von Anfang an; tollwütige Hunde und gerissene Schafe: Schwelle „Hunde“ |
| **Unter dem Gras** | jemand stößt auf eine Mauer, die niemand gebaut hat: eine Grabung legt Mauern, ein Mosaik, eine Glocke und Tafeln in verlorener Schrift frei; über Jahre gelesen, erzählen sie eine von drei Geschichten in fünf Teilen | 45 Einwohner und Tag 60; Grabraub und ein Fluch: Schwelle „Fluch“ |
| **Der große Jahrmarkt** | jeden Herbst vier Tage mit Ständen, Gauklern und Gästen aus allen bekannten Städten, Ringen, einem Preis für das schönste Tier und Tanz | 70 Einwohner und Tag 150; Taschendiebe, Falschgeld und Prügeleien: Schwelle „Jahrmarkt“ |
| **Erfindungen** | eine Werkstatt, in der Drachen, Spieluhr, Brille, Feuerspritze, Turmuhr und immer wieder eine Flugmaschine entstehen; die meisten Versuche scheitern, was gelingt, verändert den Alltag | 80 Einwohner und „Die Feder“; die Uhr 100 Einwohner; Explosionen, Ruin und Angst vor Maschinen: Schwelle „Erfindungen“ |
| **Heilige und Reliquien** | wer im Leben geliebt wurde, bekommt einen Schrein, ein Patronat, einen Festtag und Pilger; um den Schrein sammelt sich eine Bewegung | 90 Einwohner, Tag 240 und ein Ratsbeschluss, höchstens drei Heilige; falsche Reliquien und Kirchenspaltung: Schwelle „Spaltung“ |
| **Wasserbau** | ein Kanal, Schritt für Schritt vom Fluss zu den Feldern gegraben, mit Stegen und später einer Schleuse für Kähne; Fischteich und Mühlteich; der Kanal verschlammt und muss geräumt werden | „Das Gefälle“; der Fischteich 70 Einwohner, Kanal und Mühlteich 100, die Schleuse 120 und „Die Schleuse“, der Kanal einen Fluss nahe den Feldern; Dammbrüche und Streit ums Wasser: Schwelle „Damm“ |
| **Most und Keller** | ein Kelterhaus macht aus übrigem Obst Most, ein Weinberg trägt ab dem dritten Jahr; Fässer reifen im Keller, werden mit Geduld besser, bei Festen angestochen und an Nachbarstädte verkauft; im Herbst ein Erntefest | der Obstgarten und 65 Einwohner; der Weinberg 80 und „Der Rebschnitt“; saure Fässer: Schwelle „Keller“ |
| **Postreiter** | ein Posthaus mit Reiter: Briefe und Pakete in die Nachbarstädte und Antworten zurück, Brieffreundschaften, Neues aus der Ferne | eine bekannte Nachbarstadt und 70 Einwohner; verlorene Taschen und geöffnete Briefe: Schwelle „Post“ |
| **Winterleben** | Schneemänner, eine Eisbahn, Rodeln, wo es Hügel gibt, ein Wintermarkt von drei Tagen mit Lichterbaum und ein Rennen auf dem Eis | jeden Winter; der Markt braucht 50 Einwohner; dünnes Eis: Schwelle „Eis“ |
| **Zeichen am Himmel** | jeden Sommer Sternschnuppen, ab und zu eine Finsternis am Mittag, selten für zwei Wochen ein Komet; wer die Bahnen des Himmels studiert, sagt voraus, wann es wieder so weit ist | von Anfang an, Finsternisse und Kometen nach mehr als einem Jahr; Panik und falsche Propheten: Schwelle „Zeichen“ |
| **Dorfmuseum** | Stücke aus allem, was das Dorf erlebt hat (Funde, Erfindungen, Siege, der Himmel), mit Aufsicht, Besuch und zahlenden Gästen; man lernt dort etwas | 95 Einwohner und mindestens vier Dinge, die sich zeigen lassen; Diebstahl und Fälschungen: Schwelle „Museum“ |
| **Heiße Quellen** | jemand auf Erkundung findet ein dampfendes Becken; man badet dort, später in einem Badehaus mit Gästen aus anderen Städten, und Kranke werden schneller gesund | jemand, der erkundet, Tag 260 und 12 % der Karte erkundet; das Badehaus 85 Einwohner und „Gefasstes Wasser bleibt rein“; eine versiegte Quelle: Schwelle „Quelle“ |
| **Kapelle und Chor** | Leute gründen eine Kapelle, proben und spielen bei Hochzeiten, Begräbnissen und Festen; jeden Sommer ein Konzert, später in einem Pavillon; aus der Nähe hört man sie | Tag 150 und 50 Einwohner; der Pavillon 60 Einwohner; Diebstahl und Streit: Schwelle „Musik“ |
| **Farben und Mode** | eine Färberei mit Pflanzen von den Wiesen; jemand fängt mit einer Farbe an, andere machen es nach, und die Kleider im Bild ändern sich | 70 Einwohner und „Die Beize“; Motten: Schwelle „Mode“ |
| **Vorgärten** | Blumen, Gemüse, Kräuter und Kürbisse vor den Häusern, eine Blumenschau mit Preis, später ein Glashaus mit frischem Grün im Winter | Tag 170 und 60 Einwohner; das Glashaus 90 Einwohner und „Wärme hinter Glas“; Schnecken und Scheren: Schwelle „Garten“ |
| **Einsiedelei und Berghütte** | jemand zieht auf den Berg und gibt Rat, wenn Leute traurig sind; später steht daneben eine Hütte für Reisende | Hügel, Tag 200 und 45 Einwohner; die Berghütte 75 Einwohner; Nebel und Lawinen: Schwelle „Berg“ |
| **Rätsel** | etwas Seltsames geschieht, fünf Leute kommen in Frage, und alle paar Tage gibt es einen Hinweis; im Reiter Land kann man mitraten, am Ende bleibt immer genau eine Person | Tag 240 und 80 Einwohner; falscher Verdacht: Schwelle „Rätsel“ |
| **Kaffeehaus** | Bohnen kommen mit dem Handel; man trinkt, redet und spielt ein Brettspiel mit echten Spielstärken; jedes Jahr ein Turnier | 100 Einwohner und eine bekannte Nachbarstadt; Schulden und Verbot: Schwelle „Kaffee“ |
| **Akademie** | der Rat wählt, was das Dorf als Nächstes erforscht; man arbeitet daran, und dann kommt ein Versuch, der misslingen kann | 90 Einwohner und ein Schulhaus; Streit und erfundene Ergebnisse: Schwelle „Akademie“ |
| **Wetterwarte** | jeden Abend wird angesagt, was der nächste Tag bringt; vor schlechtem Wetter ruft eine Glocke alle zur Ernte, und angekündigte Fröste und Dürren schaden weniger | 65 Einwohner und „Gegenprobe“; falsche Vorhersagen: Schwelle „Vorhersage“ |
| **Kutschenlinie** | alle paar Tage reisen Leute in eine Nachbarstadt und sind wirklich fort; sie bringen einen Gedanken oder ein Geschenk mit, und Gäste und Verwandte kommen mit zurück | 85 Einwohner, „Speichenräder laufen leichter“ und eine bekannte Nachbarstadt; Überfälle: Schwelle „Kutsche“ |
| **Alchemistenküche** | zuerst Tinten; mit neuen Gesetzen auch Weingeist für die Heilkundigen, Feuerwerk für Feste und Porzellan, das andere Städte kaufen | 80 Einwohner und „Die Töpferscheibe“; Explosionen und Goldmacherei: Schwelle „Alchemie“ |
| **Malstube** | man lässt sich malen und hängt das Bild zu Hause auf, wo man es sehen kann; andere Bilder zeigen, was in der Chronik steht | 75 Einwohner; Fälschungen und Skandale: Schwelle „Malstube“ |
| **Maschinenhaus** | eine Maschine, die Holzkohle frisst, treibt erst die Mühle, dann das Sägewerk, dann das Bergwerk; mit ihr beginnt das siebte Zeitalter | 120 Einwohner und „Dampf drückt“; geplatzte Kessel und Streiks: Schwelle „Dampf“ |
| **Richtfest** | steht bei einem neuen Haus das Gerüst an, kommt die Nachbarschaft und richtet es an einem Tag auf, danach wird an einem langen Tisch gegessen; wer half und wer zu Hause blieb, bleibt in Erinnerung | Tag 40 und 35 Einwohner; ein einstürzendes Gerüst: Schwelle „Richtfest“ |
| **Feuerwehr** | Freiwillige üben jeden zweiten Sonntag, bilden bei einem Brand eine Eimerkette vom Brunnen und können das Haus retten; später bekommen sie ein Spritzenhaus mit Schlauchturm | 50 Einwohner, das Spritzenhaus 60; eine verschlafene Feuerwehr: Schwelle „Feuerwehr“ |
| **Falke, Frettchen und Tauben** | ein Schlag mit Brieftauben, dann Frettchen gegen die Ratten, dann ein Falke, der über den Wiesen jagt | 55 Einwohner; ein entflogener Falke und kranke Tauben: Schwelle „Falknerei“ |
| **Eisenbahn** | Stück für Stück werden Schienen verlegt, vom Bahnhof zum Bergwerk und dann zu einem Weiler; der Zug bringt Erz, Waren und Leute, kreuzt Straßen und fährt auf einem Gerüst übers Wasser | 150 Einwohner und ein Maschinenhaus; Kühe und Entgleisungen: Schwelle „Bahn“ |
| **Gaslicht und Ballon** | Rohre wachsen durch die Straßen, und die Laternen brennen heller; mit übrigem Gas steigt an schönen Tagen ein Ballon auf, und wer mitfährt, sieht Land, das noch niemand betreten hat | 140 Einwohner und ein Maschinenhaus; Lecks und verwehte Ballons: Schwelle „Gaslicht“ |
| **Theater** | eine Truppe schreibt Stücke aus dem, was die Chronik erzählt, probt tagelang und spielt an drei Abenden; danach kommen die Kritiken | Stadtrecht und 120 Einwohner; Reinfälle und verbotene Stücke: Schwelle „Theater“ |
| **Hilfskasse** | jede Woche wird eingezahlt, wer mehr hat, zahlt mehr; die Kasse zahlt an Kranke, Alte, Hinterbliebene und Familien mit kleinen Kindern, verschickt Winterpakete, bekommt einen Anteil der vollen Dorfkasse und schüttet nach einem guten Jahr etwas aus | 4. Jahr, 60 Einwohner und doppelte Buchführung; ein Ansturm und Löcher in den Büchern: Schwelle „Hilfskasse“ |
| **Telegraf** | an der Bahn entlang werden Masten gesetzt, dann kommen Telegramme aus den Nachbarstädten: Preise, bevor der Handel sie kennt, Nachrichten von Verwandten, eine Schachpartie per Draht | eine fertige Bahnstrecke und eine Nachbarstadt; verstümmelte Telegramme und ein gerissener Draht: Schwelle „Telegraf“ |
| **Fotoatelier** | Bildnisse, Familien, Hochzeiten und gute Tage kommen ins Dorfalbum (Reiter „Land“) und auf die Titelseite der Zeitung; ein Bild tröstet, wer jemanden verloren hat | 50 Einwohner, Linsen und die Alchemistenküche; Gespenster und Skandale: Schwelle „Fotografie“ |
| **Ballverein** | sieben junge Leute üben nach der Arbeit und spielen vom Frühling bis zum Herbst sonntags gegen die Vereine der Nachbarstädte; mit Tabelle, Torjägern und Pokal | 45 Einwohner, eine Nachbarstadt und sieben Leute, die rennen können; Schlägereien und gebrochene Beine: Schwelle „Ballverein“ |
| **Grandhotel** | Gäste kommen mit dem Zug, schauen sich um, geben Geld aus und schreiben ins Gästebuch; zu viele davon ermüden das Dorf | eine fertige Bahnstrecke und ein Theater oder Museum; Bettwanzen und Streit: Schwelle „Hotel“ |
| **Wanderzirkus** | jeden Sommer stehen vier Tage lang Zelt, Wagen, ein Elefant und ein Löwe auf einer Wiese; hin und wieder bleibt jemand aus der Truppe da | 3. Jahr und 55 Einwohner; ein Löwe auf freiem Fuß, ein eingestürztes Zelt und Durchgebrannte: Schwelle „Zirkus“ |
| **Schulausflüge** | die Klasse geht in den Wald, an den Fluss, auf eine Wiese, in die Schmiede, zur Grube oder zum Bahnhof und bringt Zeichnungen, Fragen und manchmal einen Fund mit | 30 Einwohner, jemand für die Schule und vier Kinder; ein Kind geht verloren: Schwelle „Ausflug“ |
| **Imkerei** | Bienenstöcke geben Honig, Wachs für Kerzen und mehr Obst im Obstgarten nebenan; im Frühsommer ziehen Schwärme aus, und wer schnell ist, hat ein Volk mehr | 35 Einwohner; wütende Schwärme: Schwelle „Bienen“ |
| **Nachtmarkt** | im Sommer hängen alle neun bis vierzehn Tage Papierlaternen über dem Platz, mit Essensbuden und Geschichten bis zehn Uhr; wer sich mag, mag sich danach noch mehr | 40 Einwohner und Tag 120; Laternenbrände: Schwelle „Laterne“ |
| **Laufmaschinen** | in der Erfinderwerkstatt entsteht die erste, danach verkauft die Schmiede sie; auf guten Straßen ist man damit fast um die Hälfte schneller, außer im Winter und bei Sturm; einmal im Jahr ist Rennen | 60 Einwohner, Erfinderwerkstatt und Schotterwege; Unfälle: Schwelle „Rad“ |
| **Kleiner Zoo** | ein alter Bär und ein Papagei bleiben da, wenn der Zirkus weiterzieht, später auch andere; Pflege, Fütterung um elf und um vier, Nachwuchs im Frühling | 80 Einwohner und ein Besuch des Zirkus; Ausbrüche: Schwelle „Zoo“ |
| **Elektrisches Licht** | ein Dynamo im Maschinenhaus, Bogenlampen über dem Platz, dann Licht in den großen Häusern; Gas und Strom streiten um jede Straße; im Winter ein Lichterfest | 160 Einwohner und Gaslicht; Stromausfälle: Schwelle „Strom“ |
| **Pilzzeit** | an feuchten Herbstmorgen geht eine Gruppe mit Körben in den Wald; gute Plätze bleiben ein Geheimnis, das einem Kind zugeflüstert wird oder mit ins Grab geht; Suppe auf dem Platz, ein Preis für den größten Pilz | 30 Einwohner, Herbst; der falsche Pilz: Schwelle „Pilze“ |
| **Käserei** | aus Milch werden Laibe, die zwei Monate reifen; der Käse hat einen eigenen Namen, Städte bestellen ihn, im Herbst wird der beste Laib auf dem Platz angeschnitten | 45 Einwohner und zwei Kühe; verdorbener oder gestohlener Käse: Schwelle „Käserei“ |
| **Spielzeug und Puppenbühne** | jedes Kind bekommt ein Spielzeug, zieht es an der Schnur hinter sich her und gibt es weiter; sonntags machen sich Puppen über Leute aus der Chronik lustig | 55 Einwohner; jemand ist beleidigt: Schwelle „Spielzeug“ |
| **Telefon** | eine Vermittlung; Drähte zuerst zu den wichtigen Häusern, dann zu Familien, die es bezahlen können; ein Anruf spart einen Weg | 150 Einwohner und der Telegraf; Mithören und tote Leitungen: Schwelle „Telefon“ |
| **Lichtspielhaus** | Filme aus dem Dorfleben, in wenigen Tagen gedreht und drei Abende gezeigt; das erste Publikum läuft vor einem Zug davon; wer oft zu sehen ist, wird ein Star | 170 Einwohner, elektrisches Licht und jemand mit Fotoapparat; Brand: Schwelle „Film“ |
| **Straßenbahn** | Schienen in der Hauptstraße, Haltestellen, Oberleitung, ein Wagen mit Glocke; wer weit muss, steigt ein, fährt mit und steigt aus, wo es passt | 200 Einwohner, elektrisches Licht und eine lange Straße; Zusammenstöße: Schwelle „Straßenbahn“ |
| **Reparaturen am eigenen Haus und Handwerk** | die Leute flicken ihre Häuser selbst: Es hält, es hält eine Weile oder es wird schlimmer, und Übung hilft; oder sie bestellen Zimmerei, Dachdeckerei oder Maurerei mit Preis, gutem Ruf und Warteliste, für ein neues Dach, einen Ofen, große Fenster, ein Zimmer oder ein Stockwerk. **Über ihr eigenes Haus entscheidet eine Familie allein;** der Rat stimmt nur über Darlehen aus der Dorfkasse ab und über Gebäude, die allen gehören | von Anfang an; Dachdeckerei ab 30, Maurerei ab 40 Einwohnern; undichte Dächer und verschwundene Anzahlungen: Schwelle „Reparatur“ |
| **Kleingärten** | acht kleine Gärten mit Vogelscheuche; Kürbisse, die mit der Pflege wachsen, und im Herbst ein Preis für den größten | 35 Einwohner; nächtliche Raubzüge: Schwelle „Kleingarten“ |
| **Flohmarkt** | alle paar Wochen verkaufen die Leute, was auf dem Dachboden lag; manches gehörte einmal jemandem aus der Chronik | 40 Einwohner, nicht im Winter; ein versehentlich verkauftes Erbstück: Schwelle „Flohmarkt“ |
| **Barbierstube** | Frisuren, die man sieht, und beim Warten alle Neuigkeiten | 50 Einwohner; ein furchtbarer Haarschnitt, am liebsten vor einer Hochzeit: Schwelle „Barbier“ |
| **Radio** | morgens Nachrichten, mittags Musik und vor dem Abendessen eine Hörserie, für die alle nach Hause eilen; ein Haus nach dem anderen kauft ein Gerät | 180 Einwohner und elektrisches Licht; eine falsche Meldung: Schwelle „Radio“ |
| **Automobil** | ein einziges lautes rotes Automobil, das sonntags mit einem Gast auf dem Beifahrersitz ausfährt; Benzin gibt es in Kannen in der Schmiede | 210 Einwohner und Schotterstraßen; es landet im Teich: Schwelle „Automobil“ |
| **Möbel und Tischlerei** | Familien bestellen Bett, Kommode, Schaukelstuhl, Bank, Wiege oder Regal und zahlen bei Lieferung, oder sie bauen selbst, oft schief; bei abgehobenem Dach sieht man alles | 40 Einwohner; ein Stuhl gibt unter einem Gast nach: Schwelle „Stuhl“ |
| **Badestelle** | ein Steg und gestreifte Hütten; Kinder lernen schwimmen, Erwachsene kommen nach der Arbeit, und einmal im Sommer geht es um die Wette zum Schilf und zurück | 45 Einwohner und Wasser, offen im Sommer; ein Krampf im Fluss: Schwelle „Baden“ |
| **Eiskeller** | Blöcke werden aus dem gefrorenen Fluss gesägt und in Stroh gepackt; Vorräte halten länger, und an heißen Tagen gibt es Speiseeis auf dem Platz | 55 Einwohner und ein überstandener Winter; das Eis schmilzt: Schwelle „Eiskeller“ |
| **Zeltlager** | vier Tage in Zelten auf einer Wiese, mit Knoten, Abzeichen und Geschichten am Feuer; die Kinder übernachten wirklich dort | 60 Einwohner und sechs Kinder zwischen 7 und 15, im Sommer; ein nächtlicher Sturm: Schwelle „Zeltlager“ |
| **Zahnarztpraxis** | Zahnweh mit Tuch um den Kopf, sehr viele Ausreden, danach Erleichterung, und Goldzähne für alle, die sie bezahlen können | 90 Einwohner und jemand mit Arztberuf im Dorf; der falsche Zahn: Schwelle „Zahn“ |
| **Flugapparat** | Eschenholz und Bettwäsche: erst ein Hüpfer, dann ein Feld, eines Tages einmal um den Kirchturm; danach fliegt er sonntags, manchmal mit Gast | 230 Einwohner, das Automobil und das Erfinderhaus; er landet auf einem Dach oder im Heuhaufen: Schwelle „Flugapparat“ |

Der Reiter **Land** in der Übersicht zeigt das alles auf einen Blick. Wer mit der Maus auf einer Sage bleibt, liest, was wirklich geschah.

---

## Schwellen: ab wann Härten möglich sind

<p align="center"><img src="docs/images/land-tab.jpg" width="720" alt="Der Reiter „Land“ zeigt, was gerade los ist, was als Nächstes kommt und worauf jede Erweiterung noch wartet (Bild: englische Fassung)"><br><sub>Der Reiter „Land“ zeigt, was gerade los ist, was als Nächstes kommt und worauf jede Erweiterung noch wartet (Bild: englische Fassung)</sub></p>

Ein junges Dorf braucht Zeit, um zu wachsen, zu lernen und zu werden, was es einmal sein wird. Deshalb geschieht nichts Schlimmes von allein, bevor das Dorf es verkraften kann. Vier Dinge werden täglich gemessen:

- **Alter** des Dorfes in Tagen (ein Jahr hat 360).
- **Einwohner**; Gäste zählen nicht.
- **Dichte**: Einwohner je 100 Felder besiedelten Landes (höchstens 5 Felder von einem Gebäude entfernt, ohne Wasser und Fels). Ein neues Dorf hat etwa 3,3, ein belebter Ort mit 114 Leuten etwa 4,5.
- **Entdeckungen**: wahre Naturgesetze, die das Dorf gefunden hat.

**Alle vier** müssen die erste Zahl der Zeile erreichen, sonst kann die Härte gar nicht eintreten. Von da an nehmen Stärke und Häufigkeit zu, bis alle vier die zweite Zahl erreichen. Das schwächste der vier entscheidet: Ein großer, aber junger Ort wird verschont, ebenso ein alter, der klein oder weit verstreut ist oder wenig weiß. Sterben Leute oder ziehen sie fort, kann sich eine Schwelle wieder schließen.

| Schwelle | Hält zurück | Tag | Einwohner | Dichte | Entdeckungen |
|---|---|---|---|---|---|
| **Sturm** (`storm`) | Unwetter und ihre Schäden an Bauwerken | 90 – 360 | 55 – 110 | 3,4 – 4,8 | 5 – 10 |
| **Wildnis** (`wild`) | Wölfe, ein verlorenes Kind im Wald, Viehseuche | 120 – 420 | 60 – 120 | 3,5 – 4,8 | 6 – 12 |
| **Feuer** (`fire`) | Hausbrände | 150 – 540 | 65 – 130 | 3,7 – 5 | 6 – 12 |
| **Unheil** (`disaster`) | Hochwasser und Missernten | 240 – 720 | 75 – 150 | 3,8 – 5,2 | 8 – 14 |
| **Krankheit** (`illness`) | Fieber und Seuche | 120 – 600 | 80 – 180 | 3,8 – 5,5 | 7 – 14 |
| **Frost** (`frost`) | strenge Fröste | 360 – 1080 | 60 – 160 | 3,6 – 5,5 | 8 – 14 |
| **Dürre** (`drought`) | trockene Sommer | 360 – 1080 | 75 – 180 | 3,8 – 5,5 | 8 – 14 |
| **Wilderei** (`poaching`) | Wilderer; Fehlurteile | 150 – 540 | 70 – 160 | 3,8 – 5,5 | 6 – 12 |
| **Räuber** (`robbers`) | eine Räuberbande an der Handelsstraße | 300 – 1080 | 90 – 200 | 4 – 6 | 8 – 14 |
| **Verbannung** (`banish`) | der Rat stimmt über die Verbannung von Leuten ab, die immer wieder straffällig werden | 120 – 540 | 60 – 140 | 3,5 – 5 | 5 – 10 |
| **Erbstreit** (`estates`) | Erbstreit vor Gericht | 120 – 540 | 60 – 140 | 3,5 – 5 | 5 – 10 |
| **Wasser** (`water`) | Boote, die kentern, ein Kahn, der auf Grund läuft | 150 – 540 | 65 – 140 | 3,6 – 5 | 7 – 13 |
| **Pflege** (`care`) | alte Leute werden gebrechlich und brauchen jemanden; Einsamkeit und Vernachlässigung | 180 – 720 | 60 – 140 | 3,5 – 5 | 6 – 11 |
| **Obstfäule** (`blight`) | Fäule im Obstgarten | 360 – 1080 | 70 – 160 | 3,8 – 5,2 | 8 – 14 |
| **Ränke** (`intrigue`) | gekaufte Stimmen und eine Amtsenthebung an der Spitze des Dorfes | 240 – 900 | 90 – 180 | 4 – 5,5 | 8 – 14 |
| **Fäulnis** (`foul`) | Gräben verdrecken, das Wasser wird faulig | 240 – 900 | 70 – 160 | 3,8 – 5,4 | 6 – 12 |
| **Suff** (`brew`) | saures Bier, Schlägereien im Wirtshaus | 240 – 900 | 75 – 170 | 3,8 – 5,4 | 7 – 13 |
| **Wildschaden** (`vermin`) | Wildschweine im Feld, Füchse im Hühnerstall | 180 – 720 | 60 – 150 | 3,6 – 5,2 | 6 – 12 |
| **Jugend** (`youth`) | Kinder, die weglaufen, missglückte Mutproben, jemand kehrt von der Wanderschaft nie zurück | 180 – 720 | 65 – 140 | 3,6 – 5 | 6 – 12 |
| **Schwere** (`gravity`) | schwere Bitten (nur wenn Bitten eingeschaltet sind) | 180 – 720 | 70 – 150 | 3,6 – 5 | 7 – 12 |
| **Zuflucht** (`refuge`) | Geflüchtete am Dorfrand | 360 – 1080 | 90 – 180 | 4 – 5,5 | 9 – 15 |
| **Unruhe** (`unrest`) | steigende Mieten, Streit darüber, Unruhe in den Straßen | 540 – 1440 | 140 – 240 | 4,4 – 6 | 12 – 18 |
| **Krieg** (`war`) | ein Krieg unter den Nachbarstädten | 1080 – 2160 | 150 – 260 | 4,6 – 6,2 | 14 – 20 |
| **See** (`sea`) | Schiffbruch und Sturmflut am Hafen | 420 – 1200 | 80 – 170 | 3,8 – 5,2 | 9 – 15 |
| **Schacht** (`shaft`) | Einsturz und Wassereinbruch im tiefen Schacht | 300 – 960 | 75 – 160 | 3,8 – 5,2 | 8 – 14 |
| **Ruin** (`ruin`) | Bankrott und Ansturm auf die Bank | 720 – 1620 | 150 – 250 | 4,4 – 6 | 13 – 19 |
| **Druck** (`print`) | gedruckte Gerüchte und verbotene Schriften | 600 – 1500 | 110 – 220 | 4,2 – 5,8 | 15 – 21 |
| **Tochterdorf** (`daughter`) | ein Hungerwinter im Tochterdorf | 900 – 1980 | 140 – 250 | 4,4 – 6 | 12 – 18 |
| **Misstrauen** (`friction`) | Verdacht und Gehässigkeit gegen Zugezogene | 300 – 960 | 80 – 170 | 3,8 – 5,2 | 8 – 14 |
| **Rivalität** (`rivalry`) | Sabotage, Zölle und Handwerksleute, die zur Rivalenstadt abwandern | 480 – 1320 | 95 – 200 | 4 – 5,6 | 10 – 16 |
| **Gerüst** (`scaffold`) | Gerüste stürzen ein, und große Werke werden teurer als gesagt | 420 – 1260 | 90 – 190 | 4 – 5,6 | 11 – 17 |
| **Ketzerei** (`heresy`) | Prozesse wegen Ketzerei | 540 – 1440 | 110 – 210 | 4,2 – 5,8 | 12 – 18 |
| **Quacksalber** (`quacks`) | Knochenbrüche, entzündete Wunden, misslungene Kuren und Quacksalberei | 300 – 1080 | 80 – 180 | 3,8 – 5,4 | 8 – 14 |
| **Schmuggel** (`smuggling`) | Schmuggel und Einbrüche bei Nacht | 360 – 1200 | 100 – 200 | 4 – 5,8 | 9 – 15 |
| **Hunde** (`rabid`) | bissige Hunde und gerissene Schafe | 240 – 840 | 60 – 150 | 3,5 – 5 | 6 – 11 |
| **Fluch** (`curse`) | Grabraub und ein Fluch, an den alle glauben | 300 – 960 | 65 – 160 | 3,6 – 5,2 | 7 – 13 |
| **Jahrmarkt** (`fair`) | Taschendiebe, Falschgeld und Prügeleien | 360 – 1080 | 85 – 180 | 3,8 – 5,4 | 8 – 14 |
| **Erfindungen** (`invent`) | Explosionen, Ruin und Angst vor Maschinen | 480 – 1320 | 95 – 200 | 4 – 5,6 | 11 – 17 |
| **Spaltung** (`schism`) | falsche Reliquien und Kirchenspaltung | 540 – 1440 | 110 – 215 | 4,2 – 5,8 | 12 – 18 |
| **Damm** (`dam`) | Dammbrüche, Überschwemmung und Streit ums Wasser | 480 – 1380 | 110 – 210 | 4 – 5,6 | 11 – 17 |
| **Keller** (`cellar`) | Fässer, die zu Essig werden oder platzen, und Leute, die zu viel trinken | 360 – 1080 | 80 – 170 | 3,8 – 5,2 | 8 – 14 |
| **Post** (`mail`) | verlorene Posttaschen und von Fremden geöffnete Briefe | 360 – 1140 | 85 – 180 | 3,8 – 5,4 | 9 – 15 |
| **Eis** (`ice`) | jemand bricht im dünnen Eis ein | 300 – 900 | 60 – 150 | 3,5 – 5 | 6 – 12 |
| **Zeichen** (`omens`) | Panik unter dunklem Himmel und falsche Propheten | 420 – 1260 | 85 – 180 | 3,8 – 5,4 | 8 – 14 |
| **Museum** (`museum`) | Diebstahl und Fälschungen im Museum | 600 – 1500 | 110 – 210 | 4,2 – 5,6 | 12 – 18 |
| **Quelle** (`spring`) | die heiße Quelle versiegt für eine Weile | 480 – 1380 | 100 – 200 | 4 – 5,6 | 10 – 16 |
| **Musik** (`music`) | Instrumente werden gestohlen und die Kapelle zerstreitet sich | 240 – 900 | 60 – 150 | 3,5 – 5 | 5 – 11 |
| **Mode** (`fashion`) | Motten im Tuch und Streit um Farben | 360 – 1080 | 80 – 170 | 3,8 – 5,2 | 8 – 14 |
| **Garten** (`garden`) | Schnecken, und jemand schneidet fremde Blumen ab | 300 – 960 | 70 – 160 | 3,6 – 5 | 6 – 12 |
| **Berg** (`mountain`) | Leute verirren sich im Nebel, Lawinen verschütten die Hütte | 360 – 1140 | 70 – 165 | 3,6 – 5,2 | 7 – 13 |
| **Rätsel** (`riddle`) | jemand gerät unschuldig in Verdacht | 420 – 1200 | 90 – 185 | 3,8 – 5,4 | 8 – 14 |
| **Kaffee** (`coffee`) | Schulden am Spielbrett und ein Verbot des Kaffeehauses | 540 – 1440 | 110 – 210 | 4,2 – 5,6 | 12 – 18 |
| **Akademie** (`academy`) | Gelehrte zerstreiten sich, jemand erfindet Ergebnisse | 540 – 1500 | 95 – 200 | 4 – 5,6 | 12 – 18 |
| **Vorhersage** (`weather`) | eine falsche Vorhersage in der Ernte | 300 – 1020 | 70 – 160 | 3,6 – 5 | 6 – 12 |
| **Kutsche** (`coach`) | Überfälle auf der Landstraße und gebrochene Achsen | 480 – 1320 | 90 – 185 | 3,9 – 5,4 | 10 – 16 |
| **Alchemie** (`alchemy`) | die Küche fliegt in die Luft, jemand Fremdes verspricht Gold | 480 – 1380 | 85 – 180 | 3,9 – 5,4 | 10 – 16 |
| **Malstube** (`studio`) | gefälschte Meister, allzu ehrliche Bildnisse | 420 – 1200 | 80 – 175 | 3,8 – 5,3 | 9 – 15 |
| **Dampf** (`steam`) | ein geplatzter Kessel und Streiks | 840 – 1800 | 125 – 230 | 4,4 – 5,8 | 18 – 26 |
| **Richtfest** (`raising`) | das Gerüst eines neuen Hauses stürzt ein | 120 – 540 | 45 – 120 | 2,6 – 4,2 | 2 – 7 |
| **Feuerwehr** (`crew`) | die Feuerwehr verschläft, der Brunnen ist leer | 180 – 720 | 60 – 145 | 3,2 – 4,8 | 4 – 10 |
| **Falknerei** (`birds`) | der Falke kommt nicht zurück, die Tauben werden krank | 240 – 840 | 65 – 150 | 3,3 – 4,8 | 5 – 11 |
| **Bahn** (`rail`) | Kühe auf den Schienen, ein entgleister Zug | 960 – 1980 | 150 – 260 | 4,6 – 6 | 20 – 28 |
| **Gaslicht** (`gas`) | ein Gasleck, ein fortgewehter Ballon | 900 – 1920 | 140 – 250 | 4,5 – 5,9 | 19 – 27 |
| **Theater** (`theatre`) | ein Reinfall, ein verbotenes Stück | 600 – 1560 | 120 – 220 | 4,3 – 5,7 | 14 – 20 |
| **Hilfskasse** (`fund`) | ein Ansturm auf die Hilfskasse, ein Loch in den Büchern | 1080 – 1980 | 80 – 180 | 3,8 – 5,3 | 10 – 16 |
| **Telegraf** (`wire`) | verstümmelte Telegramme, ein gerissener Draht | 960 – 1980 | 150 – 260 | 4,6 – 6 | 20 – 28 |
| **Fotografie** (`photo`) | Gespenster und Skandale auf Bildern | 600 – 1500 | 90 – 185 | 3,9 – 5,4 | 11 – 17 |
| **Ballverein** (`ball`) | eine Schlägerei beim Spiel, ein gebrochenes Bein | 420 – 1260 | 65 – 155 | 3,5 – 5 | 6 – 12 |
| **Hotel** (`hotel`) | Bettwanzen, Streit mit Ausflüglern | 1020 – 2040 | 155 – 265 | 4,6 – 6 | 20 – 28 |
| **Zirkus** (`circus`) | der Löwe ist los, das Zelt stürzt ein, jemand brennt mit dem Zirkus durch | 720 – 1560 | 70 – 165 | 3,6 – 5,1 | 7 – 13 |
| **Ausflug** (`trip`) | nach einem Schulausflug fehlt ein Kind | 150 – 900 | 42 – 135 | 3 – 4,8 | 3 – 11 |
| **Bienen** (`bees`) | ein wütender Schwarm auf dem Platz | 180 – 960 | 45 – 140 | 3,1 – 4,9 | 3 – 11 |
| **Laterne** (`lantern`) | eine Papierlaterne zündet auf dem Nachtmarkt eine Bude an | 240 – 1020 | 50 – 145 | 3,2 – 4,9 | 4 – 12 |
| **Rad** (`bike`) | jemand fährt in die Marktstände | 600 – 1440 | 75 – 175 | 3,7 – 5,2 | 9 – 16 |
| **Zoo** (`zoo`) | ein Tier entkommt aus dem Zoo | 780 – 1620 | 90 – 185 | 3,9 – 5,3 | 9 – 16 |
| **Strom** (`power`) | tagelang kein elektrisches Licht | 1140 – 2160 | 165 – 275 | 4,8 – 6,2 | 21 – 29 |
| **Pilze** (`mushroom`) | jemand erwischt den falschen Pilz | 180 – 960 | 45 – 140 | 3,1 – 4,9 | 3 – 11 |
| **Käserei** (`dairy`) | Käse verdirbt im Keller oder wird gestohlen | 300 – 1080 | 55 – 150 | 3,3 – 5 | 5 – 13 |
| **Spielzeug** (`toys`) | die Puppen beleidigen jemanden | 360 – 1140 | 62 – 155 | 3,4 – 5 | 6 – 13 |
| **Telefon** (`phone`) | in der Vermittlung wird mitgehört, oder ein Sturm macht die Leitungen stumm | 1080 – 2100 | 155 – 265 | 4,7 – 6,1 | 20 – 28 |
| **Film** (`film`) | ein Film fängt Feuer | 1200 – 2220 | 172 – 282 | 4,9 – 6,3 | 22 – 30 |
| **Straßenbahn** (`tram`) | die Straßenbahn stößt mit einem Karren zusammen | 1320 – 2400 | 200 – 310 | 5,2 – 6,6 | 24 – 32 |
| **Reparatur** (`repair`) | ein Dach ist nach einer Reparatur undicht, oder jemand Fremdes verschwindet mit der Anzahlung | 150 – 720 | 45 – 135 | 3 – 4,7 | 2 – 10 |
| **Kleingarten** (`plot`) | jemand bedient sich nachts in den Kleingärten | 240 – 960 | 45 – 140 | 3,1 – 4,9 | 4 – 12 |
| **Flohmarkt** (`flea`) | ein Erbstück wird versehentlich verkauft | 300 – 1080 | 52 – 148 | 3,2 – 5 | 5 – 13 |
| **Barbier** (`barber`) | ein Haarschnitt geht schief | 330 – 1110 | 58 – 152 | 3,3 – 5 | 6 – 13 |
| **Radio** (`radio`) | eine falsche Meldung läuft, und die Leute rennen auf die Straße | 1260 – 2280 | 182 – 292 | 5 – 6,4 | 23 – 31 |
| **Automobil** (`car`) | das Automobil landet im Teich | 1380 – 2460 | 212 – 322 | 5,3 – 6,7 | 25 – 33 |
| **Stuhl** (`chair`) | ein Stuhl gibt unter einem Gast nach | 180 – 780 | 42 – 138 | 3,05 – 4,8 | 3 – 11 |
| **Baden** (`swim`) | jemand bekommt im Fluss einen Krampf und wird herausgezogen | 210 – 840 | 48 – 142 | 3,1 – 4,9 | 4 – 12 |
| **Eiskeller** (`icehouse`) | das meiste Eis im Keller schmilzt | 400 – 1140 | 58 – 150 | 3,2 – 5 | 5 – 13 |
| **Zeltlager** (`camp`) | ein nächtlicher Sturm nimmt die Zelte mit | 420 – 1200 | 64 – 156 | 3,3 – 5 | 6 – 14 |
| **Zahn** (`tooth`) | der falsche Zahn wird gezogen | 540 – 1380 | 94 – 190 | 3,9 – 5,4 | 9 – 18 |
| **Flugapparat** (`plane`) | der Flugapparat landet auf einem Dach oder im Heuhaufen | 1500 – 2640 | 232 – 342 | 5,5 – 6,9 | 26 – 34 |

Dazu kommen weitere Regeln:

- **Ernste Krankheiten** brauchen außerdem immer 80 Einwohner und Tag 120; zwischen zwei Ausbrüchen liegen 150 Tage. Je mehr Menschen, desto höher das Risiko.
- **Der erste Winter ist immer mild und der erste Sommer nie zu trocken**, denn beide Schwellen öffnen frühestens an Tag 360.
- **Missernten**: Schlechtwetterjahre kosten höchstens 3 %, solange die Schwelle „Unheil“ geschlossen ist.
- **Das höhere Wesen** kann das Dorf nicht überfluten oder durch einen Fluch töten, bevor „Unheil“ und „Feuer“ offen sind, und unter 40 Einwohnern tötet es nie.
- **Die Meuchlergilde** braucht 60 Einwohner und Tag 150.
- **Solange „Wilderei“ geschlossen ist**, klagt die Wache nur an, wenn sie so gut wie sicher ist.
- Ohne Schwelle, weil es zum Alltag gehört: Alter, Hunger, Unfälle, kleine Diebstähle, Streit, Erkältungen, der Zins des Lehnsherrn und Gefahren an Orten, die man selbst erkundet.

Der Reiter „Land“ nennt die Härten, die jetzt möglich sind, welche als Nächstes kommt und was dafür noch fehlt. Die Zahlen stehen in `GATES` in `server/reife.ts`; `bun tools/maturity-check.ts` schlägt fehl, wenn Tabelle und Code voneinander abweichen.

### Der Gott-Modus ist ausgenommen

Die Schwellen halten nur zurück, was **von allein** geschieht. Wer das Passwort hat, kann jedes Ereignis schon am ersten Tag in voller Stärke auslösen, auch eine echte Seuche in einem Dorf mit 50 Leuten. Die meisten Härten haben ein Gegenstück, das sie sofort beendet:

| Härte | Beendet sie oder gleicht sie aus |
|---|---|
| Missernte | Reiche Ernte |
| Unwetter | Klarer Himmel |
| Seuche | Heilung |
| Brand | Haus wieder aufgebaut |
| Hochwasser | Fruchtbarer Schlamm |
| Wölfe | Gute Jagd |
| Vermisstes Kind | Kind gefunden |
| Steuereintreiber, Vogt des Lehnsherrn | Steuererlass, Schuldenerlass |
| Erbstreit | Erbstreit beigelegt |
| Diebstahl | Ehrliches Herz (der Dieb bereut) |
| **Strenger Frost** | **Tauwetter** |
| **Dürre** | **Endlich Regen** |
| **Räuber** | **Sichere Straßen** |
| **Boot kentert** | **Fischschwarm** |
| **Obstfäule** | **Obstjahr** |
| **Amt missbraucht** | **Vertrauen gewonnen** |
| **Fauliges Wasser** | **Klare Quelle** |
| **Saures Bier** | **Guter Sud** |
| **Wildschweine im Feld** | **Das Wild kehrt zurück** |
| **Ein Kind läuft weg** | **Heimkehr** |
| **Schwere Bitte** (nur wenn Bitten an sind) | **Trost** |
| **Unruhe** | **Großer Markt** |
| **Krieg unter Nachbarn** | **Frieden** |
| **Schiffbruch** | **Reiche Fahrt** |
| **Grubenunglück** | **Reiche Ader** |
| **Ansturm auf die Bank** | **Schuldenerlass** |
| **Verbotene Flugschrift** | **Eine Kiste Bücher** |
| **Hunger im Tochterdorf** | **Fest im Tochterdorf** |
| **Vorurteil** | **Lange Tafel** |
| **Sabotage** | **Faires Spiel** |
| **Gerüst stürzt ein** | **Meisterstreich** |
| **Ketzerprozess** | **Großes Streitgespräch** |
| **Quacksalberei** | **Berühmte Heilkunst** |
| **Einbruch** | **Stille Nacht** |
| **Tollwütiger Hund** | **Welpen und Kätzchen** |
| **Alter Fluch** | **Goldfund** |
| **Beutelschneider** | **Jahrmarktstage** |
| **Explosion** | **Durchbruch** |
| **Falsche Reliquie** | **Heiligenfest** |
| **Dammbruch** | **Volle Teiche** |
| **Essig** | **Großer Jahrgang** |
| **Posttasche verloren** | **Gute Nachrichten** |
| **Dünnes Eis** | **Schneetag** |
| **Falscher Prophet** | **Sternschnuppen** |
| **Diebstahl im Museum** | **Große Ausstellung** |
| **Quelle versiegt** | **Quelle sprudelt** |
| **Kapelle zerstritten** | **Großes Konzert** |
| **Motten** | **Neue Mode** |
| **Schnecken** | **Jahr der Blüte** |
| **Nebel am Berg** | **Bergrettung** |
| **Falscher Verdacht** | **Rätsel gelöst** |
| **Kaffeeverbot** | **Besuch vom Großmeister** |
| **Gefälschte Ergebnisse** | **Beweis gelungen** |
| **Falsche Vorhersage** | **Perfekte Vorhersage** |
| **Wegelagerer** | **Hoher Besuch** |
| **Goldkocherei** | **Großes Feuerwerk** |
| **Skandalbild** | **Meisterwerk** |
| **Kesselexplosion** | **Dampffeiertag** |
| **Ein Gebälk stürzt ein** | **Helfende Hände** |
| **Die Feuerwehr schläft** | **Ehrentag der Feuerwehr** |
| **Der Falke ist weg** | **Tag des Falken** |
| **Entgleisung** | **Der königliche Zug** |
| **Gasleck** | **Ballontag** |
| **Durchgefallen** | **Stehender Beifall** |
| **Kasse leer** | **Goldenes Jahr** |
| **Verstümmeltes Telegramm** | **Gute Nachricht per Draht** |
| **Gespenst im Bild** | **Fototag** |
| **Schlägerei beim Spiel** | **Der Pokal** |
| **Bettwanzen** | **Berühmter Gast** |
| **Der Löwe ist los** | **Große Gala** |
| **Kind auf Ausflug verloren** | **Großer Fund** |
| **Wütender Schwarm** | **Honigjahr** |
| **Laternenbrand** | **Nacht der Wünsche** |
| **Fahrt in die Stände** | **Rekordfahrt** |
| **Ausbruch im Zoo** | **Nachwuchs im Zoo** |
| **Stromausfall** | **Lichterfest** |
| **Falscher Pilz** | **Pilzjahr** |
| **Verdorbener Keller** | **Goldener Laib** |
| **Beleidigter Gast** | **Spielzeugtag** |
| **Belauschtes Gespräch** | **Ferngespräch** |
| **Filmbrand** | **Kassenschlager** |
| **Straßenbahnunfall** | **Freie Fahrt** |
| **Undichtes Dach** | **Helfende Hände (Häuser)** |
| **Nächtlicher Raubzug** | **Riesenkürbis** |
| **Verlorenes Erbstück** | **Schatz auf dem Dachboden** |
| **Furchtbarer Haarschnitt** | **Neue Mode (Haare)** |
| **Falsche Meldung** | **Goldene Stunde** |
| **Automobil im Teich** | **Große Rundfahrt** |
| **Der beste Stuhl** | **Neue Möbel** |
| **Rettung im Fluss** | **Perfekter Kopfsprung** |
| **Das Eis schmilzt** | **Eis für alle** |
| **Sturm überm Zeltlager** | **Lagerfeuernacht** |
| **Der falsche Zahn** | **Goldenes Lächeln** |
| **Bruchlandung** | **Looping** |

Weitere Knöpfe gibt es für Feste, Fremde, Karawanen, Entdeckungen, Projekte, Gilden, Gäste, das höhere Wesen und die Liebe.

---

## Wie die KI eingesetzt wird

TheCity spricht mit bis zu drei lokalen Modellservern. Alle sind optional.

| Rolle | Aufgabe | Unser Aufbau | Variable |
|---|---|---|---|
| **Entscheidungen** | Bewertet die konkreten Möglichkeiten eines Bewohners (z. B. „Geldbörse zurückgeben“ oder „behalten“) nach Persönlichkeit, Werten und Lage. Liefert Wahrscheinlichkeiten, keinen Text. | Jeff-1.1-Qwen-4B, ein offenes Entscheidungsmodell nach dem Vorbild von JEV, auf `:8013` (`ai/run-jeff.sh`) | `JEV_URL`, `JEV_MODEL` |
| **Dialoge** | Schreibt Gespräche zwischen zwei Bewohnern als JSON (4–8 Zeilen, Streit, Einigung, Gefühle). Den Ausgang geben die Regeln vor. | „dorf-dialog“, ein Qwen3-4B, destilliert aus dem großen Modell, als 4-Bit-GGUF in llama.cpp `llama-server` auf `:8016` (`ai/run-dorf.sh`) | `DIALOG_LLM_URL`, `DIALOG_LLM_MODEL` |
| **Texte** | Zeitung, Chronik, Berichte jeder Jahreszeit, das Orakel, Einfälle der besonderen Figuren; außerdem Ersatz für die Dialoge. | Beliebiger OpenAI-kompatibler Chat-Endpunkt (bei uns ein Modell mit rund 26 Mrd. Parametern in vLLM auf `:8000`) | `LLM_URL`, `LLM_MODEL` |

Grundsätze:

- **Fallen die Modelle aus, entscheiden die Regeln.** Ist ein Modell langsam oder nicht erreichbar, entscheiden die Regeln, und für Dialoge gibt es Vorlagen. Die Simulation wartet nie auf ein Modell.
- **Budgets und Zeitlimits** begrenzen die Zahl der Aufrufe. Über Tempo 25× werden keine KI-Dialoge geschrieben.
- **Prompts enthalten Wörter und Zahlen**, etwa Temperament, Gewissen, Freunde, Gegner und die Streitfrage. Nichtlineare Teile wie die Gewissenskurve bleiben im Code.
- Auf Wunsch wird jede Chat-Anfrage mit Prompt, Antwort, Tokens und Antwortzeit **mitgeschrieben** (`data/llm-capture.jsonl`). Das dient als Trainingsdaten für die Destillation. `tools/llm-usage.ts` wertet die Datei aus.

---

## Der 3D-Client

<table>
<tr>
<td width="50%"><img src="docs/images/night-square.jpg" alt="Der Platz nach Einbruch der Dunkelheit"><br><sub>Der Platz nach Einbruch der Dunkelheit</sub></td>
<td width="50%"><img src="docs/images/cows.jpg" alt="Kühe auf der Weide"><br><sub>Kühe auf der Weide</sub></td>
</tr>
</table>

Den Client (`client/`, Three.js) bündelt und liefert der Server selbst aus. Man öffnet einfach die Seite.

- Schräger Diorama-Blick mit sanften Hügeln, Fluss, Wald, Sonne und Schatten, Tag und Nacht, Jahreszeiten und Wetter.
- Jedes Haus ist individuell, abgeleitet aus Name und Wohlstand (Dachform, Putzfarbe, Fachwerk, Größe). Ratsbauten haben einen eigenen Stil, Schilder und ein Dorfwappen. Einweihungen gibt es mit Girlanden und Konfetti.
- Animierte Bewohner und Tiere, Karren, Sprechblasen und Gefühlszeichen. Wissen wird in der Welt sichtbar: Pflugfurchen, Bienenkörbe, Glasfenster, eine Windmühle …
- **Fenster:**
  - Person: Bedürfnisse, Gefühle, Beziehungen, Erinnerungen, Ziele
  - Haus: wer drin ist und wie es den Leuten geht
  - Übersicht mit Reitern: Verlauf, Dorfordnung, Land, Wirtschaft, Schmiede, Seelenwaage, Das Wesen, Gilden, Entwicklung, Kasse
  - Chronik, Zeitung und Berichte
  - das Dorfbuch: was zuletzt geschah, Leute, denen man folgt, die ganze Geschichte zum Drucken
- **Suche** (`/` oder `Strg+F`) nach lebenden, verstorbenen und fortgezogenen Bewohnern.
- **Gott-Modus** (mit Passwort): Ereignisse auslösen, Tempo ändern.
- **Wetter-Effekte** (Einstellungen → Optionen, nur für diesen Browser): Regen, Schnee, Hagel und starker Wind. Von Haus aus aus, weil sie Grafikleistung kosten; im Dorf hängt nichts davon ab.
- Grafikqualität niedrig, mittel oder hoch, automatisch gewählt und einstellbar.
- **Leistungsanzeige** (`F3` oder `?perf=1`): Bilder pro Sekunde, Zeichenaufrufe, Dreiecke und Zeichengröße. Bei automatischer Qualität richtet sich die Zeichengröße nach dem Tempo der Grafikkarte.
- **Schatten** (Einstellungen → Optionen, nur für diesen Browser): voll, begrenzt oder aus.
- Ein **Ladebalken** zeigt beim ersten Laden, wie viel noch fehlt.
- Ein Klick auf eine Baustelle zeigt, wie weit sie ist, welches Material fehlt, wie viele Tage es noch dauert und wer dort gearbeitet hat.

### Desktop-Programm (Windows)

In `desktop/` liegt ein kleines Programm, das dasselbe Spiel in einem eigenen Fenster zeigt. Es verlangt von Windows die schnelle Grafikkarte, wird nicht von der Treiber-Sperrliste des Browsers gebremst und läuft auch im Hintergrund flüssig weiter. Das Bild selbst ist dasselbe wie in einem Browser mit funktionierender Grafikbeschleunigung.

```bash
desktop/build.sh win32-x64
```

Das packt `desktop/dist/TheCity-win32-x64.zip`, unter Linux, macOS oder WSL (nötig sind curl, unzip und zip). Unter Windows entpacken und `TheCity.exe` starten; beim ersten Start fragt es nach der Adresse des Servers. Das Programm ist nicht signiert, Windows warnt deshalb einmal. `F11` ist Vollbild, `Alt` zeigt das Menü mit Serveradresse und benutzter Grafikkarte. `win32-arm64` und `linux-x64` gehen genauso.

**Bedienung**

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

URL-Parameter für feste Ansichten (auch für Screenshots): `?cam=x,z,abstand,drehungGrad&minute=720&season=summer`.

Die alte 2D-Ansicht gibt es noch unter `/2d`. Dort kann man nur zuschauen, weil sie kein Passwort mitschickt.

---

## Installation

Voraussetzungen:

- [Bun](https://bun.sh) ab Version 1.4 (Laufzeit, Bundler, Paketverwaltung)
- Linux oder macOS; Windows funktioniert vermutlich, ist aber ungetestet
- Ein Browser mit WebGL2

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
bun install
bun run server/main.ts --no-ai
```

Dann **http://localhost:8420** öffnen. Beim ersten Start entsteht in `data/` ein neues Dorf mit 50 Bewohnern. Der Server lauscht auf allen Netzwerkschnittstellen (`0.0.0.0`), andere Geräte im Heimnetz können also mitschauen.

Für Gott-Modus und Tempowechsel legt man die Passwortdatei an:

```bash
echo 'passwort-waehlen' > data/god-password.txt
chmod 600 data/god-password.txt
```

Der Browser fragt beim ersten Öffnen des Gott-Modus danach.

Für den Dauerbetrieb startet `tools/run-server.sh` den Server nach einem Absturz neu. `tools/start-tmux.sh` startet ihn in einer tmux-Sitzung, zum Beispiel per `@reboot` aus cron.

---

## Docker Compose

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
THECITY_LANG=de docker compose up -d --build
```

Danach **http://localhost:8420** öffnen. Es braucht weder Schlüssel noch Grafikkarte: Ein kleines Modell auf der CPU trifft die Entscheidungen (etwa 2,5 GB Arbeitsspeicher), Gespräche und Zeitung kommen aus Satzvorlagen. Sprachmodelle stehen auskommentiert in `docker-compose.yml`.

**Vor einem kostenpflichtigen Modell bitte [docs/llm-options.md](docs/llm-options.md) lesen** (englisch). Allein die Gespräche brauchten gemessen etwa 7.000 Anfragen und 8 Millionen Eingabe-Token am Tag, auch wenn niemand zusieht.

HTTPS und Anmeldung: Ein Caddy-Dienst ist auskommentiert dabei, siehe [proxy/README.md](proxy/README.md) (englisch).

---

## Betrieb mit KI-Modellen

Die Modelle, ihre Gewichte und Python-Umgebungen sind **nicht** in diesem Repository und müssen selbst eingerichtet werden. Jede Kombination funktioniert. Was fehlt, übernehmen die Regeln.

1. **Textmodell (am besten zuerst):** ein beliebiger OpenAI-kompatibler Endpunkt, z. B. vLLM, llama.cpp `llama-server`, Ollama oder LM Studio. Das Modell sollte gut Deutsch schreiben.
   ```bash
   export LLM_URL=http://localhost:8000/v1
   export LLM_MODEL=<Modellname, wie ihn der Server kennt>
   ```
2. **Dialogmodell:** ein weiterer OpenAI-kompatibler Endpunkt. Ohne destilliertes Modell zeigt man auf das Textmodell oder schaltet es ab; die Dialoge gehen dann an `LLM_URL`.
   ```bash
   export DIALOG_LLM_URL=http://127.0.0.1:8016/v1   # oder: off
   ```
3. **Entscheidungsmodell:** ein JEV-kompatibler Server (bei uns Jeff-1.1-Qwen-4B mit `jeff-serve`; unsere Einstellungen stehen in `ai/run-jeff.sh`). Ohne ihn entscheidet das Textmodell oder die Regeln.
   ```bash
   export JEV_URL=http://127.0.0.1:8013
   ```

Danach den Server ohne `--no-ai` starten:

```bash
bun run server/main.ts
```

Jede Minute zeigt das Log, welche Modelle antworten, die mittlere Antwortzeit, Zeitüberschreitungen und die Zahl der Dialoge. `GET /health` liefert dasselbe als JSON.

Hardware: Wir entwickeln auf einer NVIDIA DGX Spark (GB10, 128 GB gemeinsamer Speicher), auf der alle drei Modelle nebeneinander laufen. Die Simulation selbst braucht sehr wenig: einen CPU-Kern und einige hundert MB Arbeitsspeicher.

---

## Einstellungen

| Option / Variable | Standard | Bedeutung |
|---|---|---|
| `--port N` | `8420` | Port für HTTP und WebSocket |
| `--data VERZ` | `data/` im Repository | Datenverzeichnis: Spielstand, Berichte, Passwort |
| `--lang en\|de`, `THECITY_LANG` | `en` | Sprache einer **neuen** Welt; bei einem vorhandenen Spielstand wirkungslos, er behält seine Sprache (siehe [Sprache](#sprache)) |
| `--no-ai`, `THECITY_AI=0` | KI an | nur Regeln und Vorlagen |
| `LLM_URL` | `http://localhost:8000/v1` | Textmodell (OpenAI-API) |
| `LLM_MODEL` | `gemma-4-26b` | Modellname für `LLM_URL` |
| `DIALOG_LLM_URL` | `http://127.0.0.1:8016/v1` | Dialogmodell; `off` schaltet es ab |
| `DIALOG_LLM_MODEL` | `dorf-dialog` | Modellname für Dialoge |
| `JEV_URL` | `http://127.0.0.1:8013` | Entscheidungsmodell |
| `JEV_MODEL` | `Jeff-1.1-Qwen-4B` | Modellname für Entscheidungen |
| `THECITY_ROOT` | Ort des Skripts | Wurzel des Repositorys für die Shell- und Python-Helfer in `ai/` und `tools/` |
| `data/god-password.txt` | fehlt = gesperrt | Passwort für Gott-Modus und Tempowechsel |
| `data/discord.json` | – | `{"channel": "…", "mention": "…"}` für die Discord-Skripte |

Die meisten Stellschrauben für das Spielgleichgewicht stehen als benannte Konstanten am Anfang der Module, etwa `GELD` und `KONSUM` in `server/geld.ts`, der Wissensbaum in `server/wissensbaum.ts` und `HOF` in `server/entwicklung.ts`. Erklärt werden sie in `docs/`.

---

## Sprache

TheCity spricht Englisch und Deutsch. Alles, was Bewohner sagen, Chronik, Zeitung, Berichte, Namen, KI-Prompts und die ganze Oberfläche gibt es in beiden Sprachen.

- Die Sprache wird **einmal beim Anlegen einer Welt** gewählt: `--lang de` oder `THECITY_LANG=de` (Standard `en`). Sie steht in `data/world.json` und lässt sich nicht mehr ändern; ein abweichendes `--lang` bei vorhandenem Spielstand wird mit einer Warnung ignoriert. Spielstände aus der Zeit vor der Mehrsprachigkeit sind deutsch.
- Für eine Welt in einer anderen Sprache: `--fresh` (oder ein neues `--data`-Verzeichnis). Bei Docker Compose `THECITY_LANG` vor dem ersten Start in `.env` setzen oder das Datenvolume löschen.
- `GET /health` nennt die Sprache der laufenden Welt; der Server gibt sie an die Seite weiter, im Browser ist nichts einzustellen.
- Code-Kommentare und Log-Zeilen sind nur englisch und werden nie übersetzt.

---

## Daten, Spielstände und Sicherungen

Alles, was das laufende Dorf erzeugt, liegt in `data/` (von Git ignoriert):

- `world.json`: der Spielstand, regelmäßig und beim Beenden (`SIGINT`) geschrieben
- `reports/`: Berichte jeder Jahreszeit (ältere: monatlich, jährlich) und Rückblicke als Markdown
- `dialogues.jsonl`, `llm-capture.jsonl`: Protokoll der Dialoge und die optionale Prompt-Erfassung
- `god-password.txt`, `discord.json`: lokale Geheimnisse und Einstellungen

Zum Sichern kopiert man `data/world.json`, jederzeit, denn die Datei wird atomar geschrieben. Für ein neues Dorf den Server stoppen und `world.json` beiseitelegen.

---

## Aufbau des Codes

```
server/            Simulation und Server (Bun, TypeScript)
  main.ts          HTTP- und WebSocket-Server, Bündeln des Clients, Passwort, Speichern/Laden
  sim.ts           Kern: Zeit, Agenten, Bedürfnisse, Tagesablauf, Bewegung
  world.ts         Kartenerzeugung (Gelände, Fluss, Wald, Gebäude)
  economy.ts       Güter, Produktionsketten, Lager
  smithy.ts        Holzkohle, Erz, Eisen, Werkzeug
  transport.ts     Karren, Werkplätze, Arbeitsstellen
  land.ts          Felder, Rodung, Erweiterung
  knowledge.ts     erfundene Naturgesetze, Versuche, Skeptiker gegen Überlieferung
  wissensbaum.ts   Wissensbaum, Zeitalter und Großprojekte (Daten und Stellschrauben)
  entwicklung.ts   Projekte, Lehrlinge, Besucher, Handel, Steuer, Stadtrecht
  geld.ts          Unterhalt, Lehnsherr, Feste, Verbrauchsgüter
  life.ts          Lebensziele, Heirat, Kinder, Zu- und Wegzug, Neid
  wohnen.ts, freizeit.ts, houses.ts   Hausstufen, Freizeit, Renovierungen
  drama.ts         Schicksal, Fehden, Diebstahl und Gericht, Dorfrat, neuer Pfarrer
  gilden.ts        Gilden, Geheimbünde
  wesen.ts         das höhere Wesen und sein Altar
  reife.ts         die Schwellen: welche Härte ein Dorf schon verkraftet
  wachstum.ts, forst.ts   wachsende Karte, Funde und Gefahren, Kundschafter; lebendiger Wald
  weiler.ts, dorf.ts, nachbarn.ts   Weiler, Dorfleben, Nachbarstädte
  krankheit.ts, herde.ts, pferde.ts   Krankheiten, Herden, Pferde und Reisen
  familie.ts, erben.ts    Stammbaum und Lebensgeschichte; Erbstücke, Handwerk, Ruf der Familie
  recht.ts, leerstand.ts, pfade.ts   Streit und Wiederholungstaten, verlassene Häuser, Trampelpfade
  jahreszeiten.ts, ordnung.ts, sagen.ts   Brennholz, Frost und Dürre; Verbrechen und Wache; Sagen und Bräuche
  fluss.ts, obst.ts, meister.ts   Boote, Fähre und Kahn; Obstgarten; Töpferei, Ruf und Aufträge
  fuersorge.ts, buehne.ts, kloster.ts   Pflegefamilien und Pflege im Alter; Spielleute; Kloster
  wahl.ts, wasser.ts, kueche.ts   Älteste, Wahlen und Versprechen; Wasser und Baden; Bier, Honig und Gerichte
  wild.ts, buch.ts     Tiere des Waldes; das Dorfbuch und „Während du weg warst“
  jugend.ts, bitten.ts, anfang.ts   Freundschaft, Träume und Wanderjahre; Bitten an dich; Gründung und Ziele
  stadtleben.ts, krieg.ts   Viertel, Läden und Zimmer; Geflüchtete und ein Krieg, der vorbeizieht
  alltag.ts, tiere.ts  ein Tag im Leben und das Tagebuch; Wunder für Tiere
  hafen.ts, schacht.ts   Schiffe, Leuchtturm und Fahrten; der tiefe Schacht
  kredit.ts, druck.ts, tochter.ts   Darlehen und Gildenbank; die Druckerei; das Tochterdorf
  fremde.ts, rivale.ts, grosswerk.ts   Leute von weit her; die Rivalenstadt; die großen Werke
  denker.ts, heiler.ts, nacht.ts   Streitgespräche und Hochschule; Verletzungen, Praxis und Geburtshilfe; das Dorf bei Nacht
  gefaehrten.ts, grabung.ts        Hunde und Katzen; die Grabung und ihre Tafeln
  messe.ts, erfinder.ts            der große Jahrmarkt; die Erfinderwerkstatt
  heilige.ts, wasserbau.ts         Heilige und Schreine; Kanal, Schleuse und Teiche
  wache.ts                         die Wachstube am Brunnen
  keller.ts, post.ts, winter.ts    Kelterhaus und Weinberg; der Postreiter; Schneemänner, Eis und Wintermarkt
  himmel.ts, museum.ts, therme.ts  Finsternis, Komet und Propheten; das Museum; die heiße Quelle
  zeitraffer.ts    ein Bild der Karte je Jahreszeit
  figures.ts, seelen.ts   besondere Figuren, Engel und Dämon
  newspaper.ts, monatsbericht.ts, speech.ts   Texte, Berichte, Satzvorlagen
  ai/              brain.ts (wen man was fragt, Budgets), jev.ts (Entscheidungen),
                   llm.ts (Chat-Client und Erfassung), persona.ts (Prompts)
shared/protocol.ts gemeinsame Nachrichten- und Datentypen von Server und Client
client/            Three.js-Client: main3d.ts, ui3d.ts, Fenster, three/ (Szene, Modelle, Effekte)
tools/             Screenshots, Testläufe, Texturerzeugung, Discord-Helfer, Proben
ai/                Startskripte für die lokalen Modelle, Destillation (nur Skripte)
docs/              Entwurfsnotizen je Bereich (deutsch)
```

**Ablauf:**
1. Der Server rechnet die Simulation in festen Schritten.
2. Entscheidungen und Dialoge fragt er asynchron bei der KI-Schicht an. Die Antworten wendet er an, sobald sie da sind, sonst greift die Regel.
3. Über einen WebSocket (`/ws`) schickt er knappe Zustandsänderungen an alle Browser.

Die Clients schauen nur zu. Nur Gott-Modus-Nachrichten mit gültigem Passwort verändern die Welt.

Änderungen in `server/` brauchen einen Neustart des Servers. Für Änderungen am Client reicht es, den Browser neu zu laden, weil der Server den Client beim Start bündelt.

---

## Entwicklung und Tests

```bash
bun run check                                     # TypeScript-Typprüfung
bun run test                                      # Typprüfung, Client-Bundles und alle tools/*-check.ts
bun run dev                                       # Server mit --watch
bun server/main.ts --port 8497 --data /tmp/kopie --no-ai   # Testserver auf einer Kopie der Welt
bun tools/shot.ts "http://localhost:8420/?cam=40,30,30,20" shot.png   # Screenshot ohne Bildschirm
bun tools/llm-usage.ts                            # wofür das Sprachmodell gebraucht wird (braucht die Erfassung)
```

- Die Screenshot- und UI-Werkzeuge nutzen Playwright (einmalig `bunx playwright install chromium`).
- **Nie gegen das echte Datenverzeichnis testen.** `data/` kopieren und `--data` mit einem anderen Port verwenden.
- `tools/*-test.ts` und `tools/*-probe.ts` sind kleine Szenariotests und WebSocket-Proben, etwa für die Passwortprüfung.
- `tools/gen-*.py` erzeugen die Texturen über ein lokales ComfyUI mit FLUX.2 [klein]. Die fertigen Texturen liegen schon in `client/assets/tex/`.

---

## Destillation des Dialogmodells

Das Dialogmodell wurde aus den Antworten des großen Textmodells im Spiel destilliert:

1. Erfassung der Prompts in `server/ai/llm.ts` → `data/llm-capture.jsonl`
2. Bereinigen und Aufteilen: `ai/distill/scripts/prep.py`
3. LoRA-Feinabstimmung von Qwen3 (1,7 und 4 Mrd. Parameter): `ai/distill/scripts/train.py`
4. Zusammenführen, nach GGUF umwandeln, quantisieren (llama.cpp)
5. Bewertung gegen das Lehrermodell: `ai/distill/scripts/eval-dialog.ts` prüft gültiges JSON, Sprecherwechsel, den vorgegebenen Ausgang und die Zeilenlänge
6. Betrieb: `ai/distill/scripts/llama-serve.sh` / `ai/run-dorf.sh`

Die ausführliche Beschreibung mit allen Zahlen steht in `docs/destillation.md`.

---

## Sicherheit

- Der Server ist für ein **vertrauenswürdiges Heimnetz** gedacht. Er spricht unverschlüsseltes HTTP und WebSocket (`ws://`), das Gott-Passwort lässt sich also im Netz mitlesen. Bevor man ihn aus dem Internet erreichbar macht, gehört HTTPS davor, etwa über einen Reverse Proxy.
- Das Passwort wird als SHA-256-Wert in konstanter Zeit verglichen. Nach wiederholten Fehlversuchen wird die IP-Adresse mit wachsender Wartezeit gesperrt. Eingaben sind in der Länge begrenzt und werden nie ausgeführt, ins Log geschrieben oder an ein Modell gegeben.
- Modellserver sollten nur auf `127.0.0.1` lauschen. Die Skripte in `ai/` tun das.

---

## Lizenz und Danksagungen

### Woher das Spiel kommt

| Projekt | Von | Beitrag |
|---|---|---|
| [Anselm68/TheCity](https://github.com/Anselm68/TheCity) | **Anselm68** | **Das Original.** Idee, Simulation, Bewohner und ihre Entscheidungen, Gilden, Rat, Chronik und Zeitung, der 3D-Client, die Texturen, das destillierte Dialogmodell und die Entwurfsnotizen in `docs/` |
| [Marx2/TheCity](https://github.com/Marx2/TheCity) | **Marx2** (Marx) | Docker Compose mit dem Entscheidungsmodell auf der CPU (Ollaya), entfernte Sprachmodelle, das mehrsprachige Dorf mit Englisch und Polnisch, Romanzen und Affären, Spielstände und Spielmenü, Statistik der Sprachmodelle, weitere Geschwindigkeiten |
| [greenaar/TheCity](https://github.com/greenaar/TheCity) | dieser Fork | Alles im [Changelog](CHANGELOG.md): wachsende Karte, Nachbarstädte, Härten mit ihren Schwellen und die vielen Erweiterungen |

Ihre Commits stehen unter ihrem Namen in der Geschichte dieses Repositorys. Danke euch beiden: Ohne euch gäbe es kein Dorf. Probleme mit diesem Fork bitte hier melden, nicht dort.

### Lizenz

Der Code steht unter der **MIT-Lizenz**, siehe `LICENSE`. Schriften, Texturen und fremde Modelle behalten ihre eigenen Lizenzen:

- Schriften: Yrsa und Cantarell, SIL Open Font License (`client/assets/fonts/OFL.txt`)
- Texturen (`client/assets/tex/`): lokal erzeugt mit FLUX.2 [klein] **9B** über ComfyUI (`tools/gen-*.py`). Das Modell steht unter der FLUX Non-Commercial License. Laut Lizenz sind Ausgaben keine abgeleiteten Werke, und Black Forest Labs beansprucht keine Rechte daran; ob man sie kommerziell nutzen darf, ist aber umstritten. Die Texturen fallen deshalb nicht unter die MIT-Lizenz. Für kommerzielle Nutzung erzeugt man sie mit FLUX.2 [klein] 4B (Apache 2.0) neu, indem man `unet_name` in `tools/gen-textures.py` ändert.
- Entscheidungsmodell: Jeff-1.1-Qwen-4B, CC BY-NC 4.0 (nur nichtkommerziell), nicht enthalten
- 3D-Darstellung: [three.js](https://threejs.org), MIT
- Inspiriert vom Stanford-Experiment „Generative Agents“ (Smallville) und von klassischen Aufbauspielen
- Gebaut zusammen mit [Claude Code](https://claude.com/claude-code)
