// Texts of the river: boats, rafts, ferry and barge (server/fluss.ts), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  boat: (n: string | undefined, k: number): string => k === 1 ? `The first boat slides into the water${n ? `, built by ${n}` : ""}. It is tight, and the whole bank cheers.` : `Another boat lies at the landing stage${n ? `, built by ${n}` : ""}. The village now has ${k}.`,
  walk: "goes down to the boats", fish: "fishes out on the river",
  oldHand: (n: string): string => `Nobody knows the river better by now: ${n} finds the fish even in fog.`, oldHandMem: "I know every bend of the river by now.",
  big: (n: string): string => `${n} hauls a catfish as long as a child into the boat.`, bigMem: "I pulled a giant catfish out of the river.",
  swarm: (n: string): string => `The river is full of fish. ${n} and the others can hardly pull in the nets.`,
  capsize: (ns: string[], h?: string): string => `A boat overturns on the river: ${ns.join(" and ")} ${ns.length > 1 ? "are" : "is"} in the water.${h ? ` ${h} jumps in to help.` : ""}`, capsizeMem: "Our boat overturned. The water was icy.",
  firstRaft: (n: number): string => `The first raft comes round the bend: ${n} loads of timber from the forests far upstream, and not one tree of our own was felled for it.`,
  raft: (n: number): string => `Rafters land with ${n} loads of timber from upstream.`,
  bargeOut: (n: string, t: string, k: number, g: string): string => `${n} casts off with the barge for ${t}: ${k} ${g} on board.`,
  bargeAground: (t: string): string => `The barge ran onto a gravel bank on the way back from ${t}. Half of the load is wet and worthless.`,
  note: (n: number): string => `Often out in the boat (${n} trips)`,
};
const de: typeof en = {
  boat: (n, k) => k === 1 ? `Das erste Boot gleitet ins Wasser${n ? `, gebaut von ${n}` : ""}. Es ist dicht, und am ganzen Ufer wird gejubelt.` : `Am Anleger liegt ein weiteres Boot${n ? `, gebaut von ${n}` : ""}. Das Dorf hat nun ${k}.`,
  walk: "geht hinunter zu den Booten", fish: "fischt draußen auf dem Fluss",
  oldHand: (n) => `Niemand kennt den Fluss inzwischen besser: ${n} findet die Fische sogar im Nebel.`, oldHandMem: "Ich kenne inzwischen jede Biegung des Flusses.",
  big: (n) => `${n} zieht einen Wels ins Boot, so lang wie ein Kind.`, bigMem: "Ich habe einen riesigen Wels aus dem Fluss gezogen.",
  swarm: (n) => `Der Fluss ist voller Fische. ${n} und die anderen bekommen die Netze kaum eingeholt.`,
  capsize: (ns, h) => `Auf dem Fluss kentert ein Boot: ${ns.join(" und ")} ${ns.length > 1 ? "treiben" : "treibt"} im Wasser.${h ? ` ${h} springt zu Hilfe.` : ""}`, capsizeMem: "Unser Boot ist gekentert. Das Wasser war eisig.",
  firstRaft: (n) => `Das erste Floß kommt um die Biegung: ${n} Fuhren Holz aus den Wäldern weit flussaufwärts, und kein eigener Baum musste dafür fallen.`,
  raft: (n) => `Ein Floß legt an, mit ${n} Fuhren Holz von flussaufwärts.`,
  bargeOut: (n, t, k, g) => `${n} legt mit dem Kahn nach ${t} ab, an Bord: ${k} ${g}.`,
  bargeAground: (t) => `Der Kahn ist auf dem Rückweg aus ${t} auf eine Kiesbank gelaufen. Die halbe Ladung ist nass und wertlos.`,
  note: (n) => `Oft mit dem Boot draußen (${n} Fahrten)`,
};
const pl: typeof en = {
  boat: (n, k) => k === 1 ? `Pierwsza łódź zsuwa się do wody${n ? ` (budowa: ${n})` : ""}. Nie przecieka, a na całym brzegu słychać wiwaty.` : `Przy pomoście stoi kolejna łódź${n ? ` (budowa: ${n})` : ""}. Łodzie we wsi: ${k}.`,
  walk: "schodzi do łodzi", fish: "łowi ryby na rzece",
  oldHand: (n) => `Nikt nie zna już rzeki lepiej: ${n} znajduje ryby nawet we mgle.`, oldHandMem: "Znam już każde zakole rzeki.",
  big: (n) => `${n} wciąga do łodzi suma długiego jak dziecko.`, bigMem: "Udało mi się wyciągnąć z rzeki olbrzymiego suma.",
  swarm: (n) => `W rzece roi się od ryb. ${n} i inni ledwo wyciągają sieci.`,
  capsize: (ns, h) => `Na rzece wywraca się łódź, w wodzie: ${ns.join(" i ")}.${h ? ` ${h} skacze na pomoc.` : ""}`, capsizeMem: "Nasza łódź się wywróciła. Woda była lodowata.",
  firstRaft: (n) => `Zza zakola wypływa pierwsza tratwa. Ładunki drewna z lasów w górze rzeki: ${n}, a żadne nasze drzewo nie musiało paść.`,
  raft: (n) => `Przybija tratwa z góry rzeki. Ładunki drewna: ${n}.`,
  bargeOut: (n, t, k, g) => `${n} odbija barką do miasta ${t}. Na pokładzie: ${g}, ${k}.`,
  bargeAground: (t) => `W drodze powrotnej z miasta ${t} barka osiadła na mieliźnie. Połowa ładunku zamokła i jest nic niewarta.`,
  note: (n) => `Często na łodzi (wyprawy: ${n})`,
};
export const T = tx({ en, de, pl });
