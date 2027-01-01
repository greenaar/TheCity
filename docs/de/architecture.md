[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../architecture.md)

# Aufbau

Ein einziger Bun-Prozess simuliert das Dorf, fragt die Modelle und liefert den Client für den Browser aus. Es gibt keine Datenbank und keinen eigenen Build.

## Ablauf

1. Der Server rechnet die Simulation in festen Schritten.
2. Entscheidungen und Dialoge fragt er asynchron bei der KI-Schicht an. Die Antworten wendet er an, sobald sie da sind, sonst greift die Regel.
3. Über einen WebSocket (`/ws`) schickt er knappe Zustandsänderungen an alle Browser.

Die Clients schauen nur zu. Nur Gott-Modus-Nachrichten mit gültigem Passwort verändern die Welt.

Änderungen in `server/` brauchen einen Neustart des Servers. Für Änderungen am Client reicht es, den Browser neu zu laden, weil der Server den Client beim Start bündelt.

## Dateien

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
  ausdehnung.ts, straucher.ts   alles zieht mit, wenn die Karte nach Norden und Westen wächst; Sträucher
  wueste.ts, rast.ts      Oase, versunkene Stadt, Sandstürme; Karawanserei, Kamele, Fernhandel
  hausbuch.ts             Gebäudebuch: Alter, Nutzung, Waren und Erreichtes der gemeinsamen Gebäude
  natur.ts, verbund.ts    Kartenzeichner, Naturschutzgebiet, botanischer Garten; Teehaus, Staffellauf, Regionalexpress
  kueste.ts, gebirge.ts   Ebbe und Flut, Perlen, Wale; Adler, Eishöhle, Aquädukt, Steinschlag
  weite.ts, tiefwald.ts   Windmühle, Wildpferde, Schäferwagen, Grasbrände; Körbe, Sirup, Trüffeln
  wachstum.ts, forst.ts   wachsende Karte, Funde und Gefahren, Kundschafter; lebendiger Wald
  weiler.ts, dorf.ts, nachbarn.ts   Weiler, Dorfleben, Nachbarstädte
  krankheit.ts, herde.ts, pferde.ts   Krankheiten, Herden, Pferde und Reisen
  familie.ts, erben.ts    Stammbaum und Lebensgeschichte; Erbstücke, Handwerk, Ruf der Familie
  recht.ts, leerstand.ts, pfade.ts   Streit und Wiederholungstaten, verlassene Häuser, Trampelpfade
  gelaende.ts, zaun.ts               Fels, Steine und Steigungen; Zäune und ihre Tore
  stege.ts                           Trittsteine, Stege, Stufen, Terrassen, Tunnel
  waschtag.ts, drachentag.ts, feger.ts   Waschtag; Drachentag; Schornsteine
  sternwarte.ts, kaufhaus.ts, signalturm.ts   Sternwarte; Kaufhaus; Signalturm
  flaschenpost.ts, flossrennen.ts, kinderstube.ts   Flaschenpost; Floßrennen; Kinderstube
  irrgarten.ts, bildhauer.ts, wasserturm.ts   Irrgarten; Bildhauerei und Springbrunnen; Wasserturm und Hähne
  plaene.ts   Pläne: kleine Entscheidungsbäume, von Hand oder vom Modell geschrieben
  gespraech.ts   ganze Gespräche und Anliegen ohne KI
  storchennest.ts, seifenkiste.ts, fundbuero.ts   Storchennest; Seifenkistenrennen; Fundbüro
  zeitkapsel.ts, schokofabrik.ts, seilbahn.ts   Zeitkapsel; Schokoladenfabrik; Seilbahn
  backofen.ts, angeln.ts, uhrmacher.ts   Backhaus; Seilfloß und Wettangeln; Uhrturm
  abend.ts, biber.ts, seife.ts     Abendkurs; Biber; Seifensiederei
  salz.ts, papier.ts, glocke.ts    Saline; Papiermühle; Glockengießerei
  palmenhaus.ts, redaktion.ts, raddampfer.ts   Palmenhaus; Zeitungsredaktion; Raddampfer
  vogelscheuche.ts, eiswagen.ts, tierarzt.ts   Vogelscheuchen; Eiswagen; Tierarztpraxis
  detektei.ts, skihuette.ts, rohrpost.ts   Detektei; Skihang; Rohrpost
  umbau.ts, erdbau.ts   Gebäude und Straßen, die umziehen, Häuser auf Rollen; Teiche, Ufer, Hügel
  altbauhof.ts, entenrennen.ts, vermesser.ts   Altbauhof; Entenrennen; Vermessung
  hangbuehne.ts, bagger.ts   Hangbühne; Dampfbagger
  muehlgraben.ts das Wasser unter den Mühlrädern
  buendel.ts     wie das Programm für den Browser in Teile zerlegt wird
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
shared/karte.ts    nur was sich auf der Karte geändert hat, geht an die offenen Browser
client/            Three.js-Client: main3d.ts, ui3d.ts, Fenster, three/ (Szene, Modelle, Effekte)
tools/             Screenshots, Testläufe, Texturerzeugung, Discord-Helfer, Proben
ai/                Startskripte für die lokalen Modelle, Destillation (nur Skripte)
docs/              Entwurfsnotizen je Bereich (deutsch)
```
