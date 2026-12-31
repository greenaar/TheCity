// Texts about water and cleanliness (server/wasser.ts), per language.
import { tx } from "../../shared/i18n.ts";
const en = {
  stinks: "The ditch by the square stinks to heaven, and the water from the well tastes of it. More and more people hold their stomachs.",
  dug: (n: number): string => n >= 8 ? `Cleaning day: ${n} people stand in the ditch up to their knees and shovel. In the evening the water runs clear, and everybody smells terrible.` : `Cleaning day, but only ${n} came. Half of the mud is still there.`,
  keeper: (n: string): string => `${n} takes over the bathhouse: hot water, clean towels and every rumour from three streets.`,
  digWalk: "comes with a shovel to the cleaning day", digDo: ["shovels mud out of the ditch", "clears leaves and bones out of the gutter", "carts the muck out to the fields"],
  fetchWalk: "goes to fetch water", fetchDo: "draws water from the well", fetchFoul: "draws water and wrinkles their nose at it",
  washWalk: "carries the laundry down to the water", washDo: ["beats the shirts on a stone", "rinses the sheets and gossips", "wrings out the wet wool"],
  bathWalk: "goes to the bathhouse", bathDo: ["soaks in the hot tub", "sits in the steam and sighs", "has their back scrubbed"], keepWalk: "goes to the bathhouse", keepDo: ["heats the big kettle", "scrubs the tubs", "hangs up the towels to dry"],
  motion: { title: "A cleaning day?", yes: "Everybody digs", no: "The rain will do it", lage: "The ditches are full of filth and the water tastes foul. A morning of digging together would help." }, motionYes: "In two days everybody brings a shovel.", motionNo: "Nobody feels responsible for the ditch.",
  spring: "Overnight the well is full of clear, ice-cold water, as if the hills had opened a new spring. Upset stomachs settle.", foulGod: "The water in the well has gone brown and smells of rot. The first people already hold their stomachs.",
};
const de: typeof en = {
  stinks: "Der Graben am Platz stinkt zum Himmel, und das Brunnenwasser schmeckt danach. Immer mehr Leute halten sich den Bauch.",
  dug: (n) => n >= 8 ? `Putztag: ${n} Leute stehen bis zu den Knien im Graben und schaufeln. Am Abend läuft das Wasser klar, und alle riechen fürchterlich.` : `Putztag, aber gekommen sind nur ${n}. Die Hälfte vom Schlamm liegt noch da.`,
  keeper: (n) => `${n} übernimmt das Badehaus: heißes Wasser, saubere Tücher und jedes Gerücht aus drei Gassen.`,
  digWalk: "kommt mit der Schaufel zum Putztag", digDo: ["schaufelt Schlamm aus dem Graben", "holt Laub und Knochen aus der Rinne", "karrt den Dreck auf die Felder"],
  fetchWalk: "geht Wasser holen", fetchDo: "schöpft Wasser aus dem Brunnen", fetchFoul: "schöpft Wasser und rümpft die Nase",
  washWalk: "trägt die Wäsche zum Wasser", washDo: ["schlägt die Hemden auf einen Stein", "spült die Laken und tratscht", "wringt die nasse Wolle aus"],
  bathWalk: "geht ins Badehaus", bathDo: ["liegt im heißen Zuber", "sitzt im Dampf und seufzt", "lässt sich den Rücken schrubben"], keepWalk: "geht ins Badehaus", keepDo: ["heizt den großen Kessel", "schrubbt die Zuber", "hängt die Tücher zum Trocknen auf"],
  motion: { title: "Ein Putztag?", yes: "Alle graben mit", no: "Das macht der Regen", lage: "Die Gräben sind voller Unrat, und das Wasser schmeckt faulig. Ein Vormittag gemeinsames Graben würde helfen." }, motionYes: "In zwei Tagen bringen alle eine Schaufel mit.", motionNo: "Für den Graben fühlt sich niemand zuständig.",
  spring: "Über Nacht steht klares, eiskaltes Wasser im Brunnen, als hätten die Hügel eine neue Quelle geöffnet. Verdorbene Mägen beruhigen sich.", foulGod: "Das Brunnenwasser ist braun geworden und riecht nach Fäulnis. Die Ersten halten sich schon den Bauch.",
};
const pl: typeof en = {
  stinks: "Rów przy placu śmierdzi pod niebiosa, a woda ze studni ma ten sam smak. Coraz więcej osób trzyma się za brzuch.",
  dug: (n) => n >= 8 ? `Dzień sprzątania. Osoby w rowie, po kolana w błocie: ${n}. Wieczorem woda płynie czysta, a wszyscy okropnie pachną.` : `Dzień sprzątania, ale przychodzi mało osób: ${n}. Połowa błota nadal leży.`,
  keeper: (n) => `${n} przejmuje łaźnię: gorąca woda, czyste ręczniki i każda plotka z trzech uliczek.`,
  digWalk: "idzie z łopatą na dzień sprzątania", digDo: ["wyrzuca błoto z rowu", "wybiera liście i kości z rynny", "wywozi brud na pola"],
  fetchWalk: "idzie po wodę", fetchDo: "czerpie wodę ze studni", fetchFoul: "czerpie wodę i marszczy nos",
  washWalk: "niesie pranie nad wodę", washDo: ["tłucze koszule o kamień", "płucze prześcieradła i plotkuje", "wyżyma mokrą wełnę"],
  bathWalk: "idzie do łaźni", bathDo: ["moczy się w gorącej balii", "siedzi w parze i wzdycha", "korzysta ze szorowania pleców"], keepWalk: "idzie do łaźni", keepDo: ["grzeje wielki kocioł", "szoruje balie", "wiesza ręczniki do wyschnięcia"],
  motion: { title: "Dzień sprzątania?", yes: "Wszyscy kopią", no: "Zrobi to deszcz", lage: "Rowy są pełne brudu, a woda ma zgniły smak. Pomogłoby jedno wspólne przedpołudnie z łopatami." }, motionYes: "Za dwa dni wszyscy przynoszą łopaty.", motionNo: "Za rów nikt nie czuje się odpowiedzialny.",
  spring: "Przez noc studnia napełnia się czystą, lodowatą wodą, jakby wzgórza otworzyły nowe źródło. Chore żołądki się uspokajają.", foulGod: "Woda w studni jest brunatna i pachnie zgnilizną. Pierwsze osoby już trzymają się za brzuch.",
};
export const T = tx({ en, de, pl });
