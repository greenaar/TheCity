// Texts of crime and order (server/ordnung.ts), per language.
import { tx } from "../../shared/i18n.ts";
type M = { title: string; yes: string; no: string; lage: string };

const en = {
  kind: { theft: "theft", poaching: "poaching" } as Record<"theft" | "poaching", string>,
  poached: "Snares have been found in the woods, and somewhere it smells of roast meat. Somebody is poaching.",
  acquitted: (a: string, j: string, k: string): string => `${a} was accused of ${k}. The clues do not convince ${j}: acquitted.`,
  convicted: (a: string, j: string, k: string, f: number): string => `Judgement by ${j}: ${a} is guilty of ${k} and pays ${f} coins.`,
  again: (j: string, k: string, rest: string): string => `Judgement by ${j} (${k}): ${rest}`,
  innocentMem: (k: string): string => `They convicted me of ${k}. I did not do it.`, clearedMem: "Now they all know that I was innocent.",
  cleared: (a: string, c: string | undefined, k: string): string => `The verdict was wrong! ${a} never had anything to do with the ${k}${c ? `; it was ${c}` : ""}. The village apologises.`,
  band: "Robbers! A band has settled in the woods by the trade road.", caravan: (t: string | undefined): string => `Robbers have held up the caravan${t ? ` on its way to ${t}` : ""}. The merchants curse our roads.`,
  riders: (n: string[], t: string): string => `On the way back from ${t} robbers stopped ${n.join(" and ")} and emptied their purses.`, riderMem: "Robbers took my coins on the road. I kept my life.",
  joins: (a: string): string => `They say ${a}, who was banished, now lives with the robbers.`, movedOn: "The robbers have moved on. The trade road is quiet again.",
  motion: (c: number): M => ({ title: "Shall we send a posse against the robbers?", yes: "send a posse", no: "stay behind the fences", lage: `The band by the trade road takes what it wants. Food, torches and spears for a posse cost ${c} coins. It may come back beaten.` }),
  no: "Nobody rides out. The carts travel in fear.", nobody: "The robbers are gone already.", poor: "The treasury has nothing left for a posse.",
  won: (n: string[], b: number): string => `The posse led by ${n.join(" and ")} has driven the robbers away${b > 0 ? ` and brings back ${b} coins` : ""}.`, wonShort: "The posse has won.",
  lost: (n: string[]): string => `The posse led by ${n.join(" and ")} comes home limping. The robbers knew the forest better.`, lostShort: "The posse was beaten back.",
};
const de: typeof en = {
  kind: { theft: "Diebstahl", poaching: "Wilderei" },
  poached: "Im Wald wurden Schlingen gefunden, und irgendwo riecht es nach Braten. Es wird gewildert.",
  acquitted: (a, j, k) => `Anklage gegen ${a} wegen ${k}. Die Spuren überzeugen ${j} nicht: Freispruch.`,
  convicted: (a, j, k, f) => `${j} spricht das Urteil: ${a} ist schuldig (${k}) und zahlt ${f} Taler.`,
  again: (j, k, rest) => `${j} spricht das Urteil (${k}): ${rest}`,
  innocentMem: (k) => `Man hat mich verurteilt, wegen ${k}. Ich war es nicht.`, clearedMem: "Jetzt wissen alle, dass ich unschuldig war.",
  cleared: (a, c, k) => `Das Urteil war falsch! ${a} hatte mit der Sache nichts zu tun (${k})${c ? `; es war ${c}` : ""}. Das Dorf bittet um Verzeihung.`,
  band: "Räuber! Im Wald an der Handelsstraße hat sich eine Bande eingenistet.", caravan: (t) => `Räuber haben die Karawane überfallen${t ? `, die nach ${t} unterwegs war` : ""}. Die Händler verfluchen unsere Straßen.`,
  riders: (n, t) => `Auf dem Rückweg aus ${t} haben Räuber ${n.join(" und ")} angehalten und die Beutel geleert.`, riderMem: "Räuber haben mir unterwegs die Taler genommen. Das Leben habe ich noch.",
  joins: (a) => `Es heißt, ${a} lebe seit der Verbannung bei den Räubern.`, movedOn: "Die Räuber sind weitergezogen. Auf der Handelsstraße ist es wieder ruhig.",
  motion: (c) => ({ title: "Sollen wir einen Trupp gegen die Räuber schicken?", yes: "einen Trupp schicken", no: "hinter den Zäunen bleiben", lage: `Die Bande an der Handelsstraße nimmt sich, was sie will. Verpflegung, Fackeln und Spieße für einen Trupp kosten ${c} Taler. Er kann auch geschlagen heimkehren.` }),
  no: "Niemand reitet aus. Die Karren fahren in Angst.", nobody: "Die Räuber sind schon fort.", poor: "Für einen Trupp ist nichts mehr in der Kasse.",
  won: (n, b) => `Der Trupp unter ${n.join(" und ")} hat die Räuber vertrieben${b > 0 ? ` und bringt ${b} Taler zurück` : ""}.`, wonShort: "Der Trupp hat gesiegt.",
  lost: (n) => `Der Trupp unter ${n.join(" und ")} kommt hinkend heim. Die Räuber kannten den Wald besser.`, lostShort: "Der Trupp wurde zurückgeschlagen.",
};
const pl: typeof en = {
  kind: { theft: "kradzież", poaching: "kłusownictwo" },
  poached: "W lesie znaleziono wnyki, a gdzieś pachnie pieczenią. Ktoś kłusuje.",
  acquitted: (a, j, k) => `Oskarżenie: ${k}. Przed sądem staje ${a}. Ślady nie przekonują sądu (${j}): uniewinnienie.`,
  convicted: (a, j, k, f) => `Wyrok wydaje ${j}: ${a}, wina udowodniona (${k}), grzywna: ${f} monet.`,
  again: (j, k, rest) => `Wyrok wydaje ${j} (${k}): ${rest}`,
  innocentMem: (k) => `Skazano mnie za coś, czego nie ma na moim sumieniu (${k}).`, clearedMem: "Teraz wszyscy wiedzą, że to nie moja wina.",
  cleared: (a, c, k) => `Wyrok był błędny! ${a} nie ma z tą sprawą nic wspólnego (${k})${c ? `; winę ponosi ${c}` : ""}. Wieś prosi o wybaczenie.`,
  band: "Zbójcy! W lesie przy trakcie handlowym zagnieździła się banda.", caravan: (t) => `Zbójcy napadli na karawanę${t ? ` jadącą do miasta ${t}` : ""}. Kupcy przeklinają nasze drogi.`,
  riders: (n, t) => `W drodze powrotnej z miasta ${t} zbójcy zatrzymali podróżnych i opróżnili sakiewki. Napadnięci: ${n.join(" i ")}.`, riderMem: "Zbójcy zabrali mi w drodze monety. Życie zostało.",
  joins: (a) => `Mówią, że ${a} po wygnaniu żyje teraz ze zbójcami.`, movedOn: "Zbójcy ruszyli dalej. Na trakcie handlowym znów jest spokojnie.",
  motion: (c) => ({ title: "Czy wysłać oddział przeciw zbójcom?", yes: "wysłać oddział", no: "zostać za płotami", lage: `Banda przy trakcie handlowym bierze, co chce. Prowiant, pochodnie i włócznie dla oddziału kosztują ${c} monet. Oddział może też wrócić pobity.` }),
  no: "Nikt nie wyrusza. Wozy jeżdżą w strachu.", nobody: "Zbójców już nie ma.", poor: "W kasie nie ma już nic na oddział.",
  won: (n, b) => `Oddział wypędził zbójców${b > 0 ? ` i przywozi monety: ${b}` : ""}. Na czele: ${n.join(" i ")}.`, wonShort: "Oddział zwyciężył.",
  lost: (n) => `Oddział wraca do domu, kulejąc. Na czele: ${n.join(" i ")}. Zbójcy lepiej znali las.`, lostShort: "Oddział został odparty.",
};
export const T = tx({ en, de, pl });
