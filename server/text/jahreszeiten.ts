// Texts of firewood, frost and drought (server/jahreszeiten.ts), per language.
import { tx } from "../../shared/i18n.ts";
type M = { title: string; yes: string; no: string; lage: string };

const en = {
  frost: "A hard frost settles on the village. The well rope is stiff as a board, and smoke rises from every chimney.", thaw: "It drips from the roofs: the hard frost is over.",
  ready: "Winter can come: the wood is stacked up to the eaves.", low: "The woodpiles are low this year. Whoever has time goes into the forest once more.",
  icy: "In some houses the stove stays cold. People move closer together.", cause: "cold",
  drought: "No rain for weeks. The brook has become a trickle, and the ears hang limp.", droughtCistern: "No rain for weeks, but the cisterns are full. The fields get at least something to drink.", rain: "At last rain! People stand in the street and let themselves get wet.",
  woodWalk: "goes to gather firewood", woodDo: ["gathers firewood", "ties up brushwood", "saws a fallen branch"], storeWalk: "goes home to store supplies", storeDo: ["hangs herbs from the rafters", "smokes meat for the winter", "strings up mushrooms to dry", "salts cabbage in the barrel"],
  aid: { title: "Firewood is short. Who gets it first?", yes: "the small and the old first", no: "everybody the same", lage: "The piles will not last until spring. If houses with small children and old people are heated first, others will have to do without on some days." } as M,
  aidYes: "Where children and old people live the stove is lit first.", aidNo: "Everybody gets the same, and everybody shivers a little.",
  cistern: (c: number, st: number): M => ({ title: "Shall we build cisterns against drought?", yes: "build cisterns", no: "trust in rain", lage: `The last dry summer cost us a good part of the crops. Cisterns cost ${c} coins and ${st} stone and carry the fields over the worst weeks.` }),
  cisternYes: "Behind the barns stone cisterns now collect every drop.", cisternNo: "People trust in rain.", cisternPoor: "Coins or stone are no longer enough for cisterns.",
  note: "Sits in a cold house",
};
const de: typeof en = {
  frost: "Strenger Frost legt sich über das Dorf. Das Brunnenseil ist steif wie ein Brett, und aus jedem Schornstein steigt Rauch.", thaw: "Es tropft von den Dächern: Der strenge Frost ist vorbei.",
  ready: "Der Winter kann kommen: Das Holz ist bis unter die Traufe gestapelt.", low: "Die Holzstöße sind niedrig in diesem Jahr. Wer Zeit hat, geht noch einmal in den Wald.",
  icy: "In manchen Häusern bleibt der Ofen kalt. Man rückt enger zusammen.", cause: "Kälte",
  drought: "Seit Wochen kein Regen. Der Bach ist nur noch ein Rinnsal, und die Ähren hängen schlaff.", droughtCistern: "Seit Wochen kein Regen, aber die Zisternen sind voll. Die Felder bekommen wenigstens etwas zu trinken.", rain: "Endlich Regen! Die Leute stehen auf der Straße und lassen sich nass regnen.",
  woodWalk: "geht Brennholz sammeln", woodDo: ["sammelt Brennholz", "bindet Reisig", "zersägt einen umgestürzten Ast"], storeWalk: "geht heim, um Vorräte anzulegen", storeDo: ["hängt Kräuter an die Balken", "räuchert Fleisch für den Winter", "fädelt Pilze zum Trocknen auf", "salzt Kraut im Fass ein"],
  aid: { title: "Das Brennholz ist knapp. Wer bekommt es zuerst?", yes: "zuerst die Kleinen und die Alten", no: "alle gleich viel", lage: "Die Stapel reichen nicht bis zum Frühling. Werden zuerst die Häuser mit kleinen Kindern und Alten geheizt, müssen andere an manchen Tagen verzichten." },
  aidYes: "Wo Kinder und Alte wohnen, wird zuerst geheizt.", aidNo: "Alle bekommen gleich viel, und alle frieren ein wenig.",
  cistern: (c, st) => ({ title: "Sollen wir Zisternen gegen die Dürre bauen?", yes: "Zisternen bauen", no: "auf Regen vertrauen", lage: `Der letzte trockene Sommer hat uns einen guten Teil der Ernte gekostet. Zisternen kosten ${c} Taler und ${st} Steine und bringen die Felder über die schlimmsten Wochen.` }),
  cisternYes: "Hinter den Scheunen sammeln nun steinerne Zisternen jeden Tropfen.", cisternNo: "Man vertraut auf Regen.", cisternPoor: "Taler oder Steine reichen nicht mehr für Zisternen.",
  note: "Sitzt in einem kalten Haus",
};
const pl: typeof en = {
  frost: "Na wieś spada siarczysty mróz. Lina przy studni jest sztywna jak deska, a z każdego komina unosi się dym.", thaw: "Kapie z dachów: siarczysty mróz minął.",
  ready: "Zima może przyjść: drewno leży ułożone aż po okap.", low: "Stosy drewna są w tym roku niskie. Kto ma czas, idzie jeszcze raz do lasu.",
  icy: "W niektórych domach piec pozostaje zimny. Ludzie siadają bliżej siebie.", cause: "zimno",
  drought: "Od tygodni nie ma deszczu. Ze strumienia została strużka, a kłosy zwisają bezwładnie.", droughtCistern: "Od tygodni nie ma deszczu, ale cysterny są pełne. Pola dostają przynajmniej trochę wody.", rain: "Nareszcie deszcz! Ludzie stoją na ulicy i pozwalają się zmoczyć.",
  woodWalk: "idzie po drewno na opał", woodDo: ["zbiera drewno na opał", "wiąże chrust", "piłuje powaloną gałąź"], storeWalk: "idzie do domu robić zapasy", storeDo: ["wiesza zioła pod belkami", "wędzi mięso na zimę", "nawleka grzyby do suszenia", "kisi kapustę w beczce"],
  aid: { title: "Brakuje opału. Kto dostanie go pierwszy?", yes: "najpierw mali i starzy", no: "wszyscy po równo", lage: "Zapasy nie wystarczą do wiosny. Jeśli najpierw ogrzeje się domy z małymi dziećmi i starszymi ludźmi, inni w niektóre dni będą musieli się obejść bez ognia." },
  aidYes: "Tam, gdzie mieszkają dzieci i starsi, pali się najpierw.", aidNo: "Wszyscy dostają po równo i wszyscy trochę marzną.",
  cistern: (c, st) => ({ title: "Czy zbudować cysterny na czas suszy?", yes: "zbudować cysterny", no: "zaufać deszczowi", lage: `Ostatnie suche lato kosztowało nas sporą część plonów. Cysterny kosztują ${c} monet i ${st} kamieni, a pomogą polom przetrwać najgorsze tygodnie.` }),
  cisternYes: "Za stodołami kamienne cysterny zbierają teraz każdą kroplę.", cisternNo: "Ludzie ufają deszczowi.", cisternPoor: "Monet lub kamieni nie wystarcza już na cysterny.",
  note: "Siedzi w zimnym domu",
};
export const T = tx({ en, de, pl });
