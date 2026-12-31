// Texts of the watch room (server/wache.ts), per language.
import { tx } from "../../shared/i18n.ts";
const en = {
  name: "Watch room by the well",
  begun: "The night watch gets a roof of its own: a small stone house is going up beside the well.",
  open: "The watch room by the well is ready, with a stove, a lantern over the door and two narrow cells in the back. The kettle is on before the paint is dry.",
  buildWalk: "goes to the building site by the well", build: ["lays stones for the watch room", "mixes mortar for the watch room", "sets the bars of the cell window straight"],
  walk: "goes to the watch room", warm: ["warms cold hands at the stove in the watch room", "writes the hour and “all quiet” into the watch book", "trims the wick of the lantern", "drinks a mug of hot milk between two rounds"],
};
const de: typeof en = {
  name: "Wachstube am Brunnen",
  begun: "Die Nachtwache bekommt ein eigenes Dach: Neben dem Brunnen entsteht ein kleines Steinhaus.",
  open: "Die Wachstube am Brunnen ist fertig, mit Ofen, einer Laterne über der Tür und zwei schmalen Zellen hinten. Der Kessel steht auf dem Feuer, bevor die Farbe trocken ist.",
  buildWalk: "geht zur Baustelle am Brunnen", build: ["mauert an der Wachstube", "rührt Mörtel für die Wachstube an", "setzt das Gitter am Zellenfenster gerade"],
  walk: "geht in die Wachstube", warm: ["wärmt sich in der Wachstube die Hände am Ofen", "schreibt die Stunde und „alles ruhig“ ins Wachbuch", "stutzt den Docht der Laterne", "trinkt zwischen zwei Runden einen Becher heiße Milch"],
};
const pl: typeof en = {
  name: "Izba straży przy studni",
  begun: "Nocna straż dostaje własny dach: obok studni powstaje mały kamienny dom.",
  open: "Izba straży przy studni jest gotowa: piec, latarnia nad drzwiami i dwie wąskie cele z tyłu. Kociołek stoi na ogniu, zanim farba zdąży wyschnąć.",
  buildWalk: "idzie na budowę przy studni", build: ["muruje izbę straży", "miesza zaprawę na izbę straży", "prostuje kraty w oknie celi"],
  walk: "idzie do izby straży", warm: ["grzeje zmarznięte ręce przy piecu w izbie straży", "wpisuje godzinę i „spokój” do księgi straży", "przycina knot latarni", "pije kubek gorącego mleka między obchodami"],
};
export const T = tx({ en, de, pl });
