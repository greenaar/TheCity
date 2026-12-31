// Texts about food and drink (server/kueche.ts), per language.
import { tx } from "../../shared/i18n.ts";
const en = {
  dish: { eintopf: "cabbage stew with bacon", fischsuppe: "fish soup", kaesebrot: "toasted cheese on bread", braten: "roast meat", gemuesekuchen: "leek pie", apfelkuchen: "apple cake", honigkuchen: "honey cake", biersuppe: "beer soup", raeucherfisch: "smoked fish", pflaumenmus: "plum butter on bread", honigbraten: "roast with honey crust", festpastete: "a pie with everything in it" } as Record<string, string>,
  firstDish: (n: string, d: string): string => `Something new hangs on the slate at the inn: ${d}. ${n} has been trying it out for days. The pot is empty before dark.`,
  favMem: (d: string): string => `Sunday, everybody at the table, and there was ${d}.`, noteFav: (d: string): string => `Favourite dish at home: ${d}.`,
  table: (d: string[], first: boolean): string => `The harvest is in. ${first ? "For the first time" : "Again"} one long table stands on the square, and every house brings something${d.length ? `: ${d.join(", ")}` : ""}. They sit until the stars are out.`,
  sour: (n?: string): string => `The beer has gone sour, the whole batch. ${n ? `${n} pours it into the ditch and speaks to nobody.` : "It is poured into the ditch."}`,
  brawlWhy: "a spilled mug", brawl: (a: string, b: string): string => `After the fourth mug ${a} and ${b} get into a brawl at the inn. Two benches break, and somebody sits in the soup.`,
  brewer: (n: string): string => `${n} takes over the copper kettle.`, brewWalk: "goes to the brewery", brewDo: ["stirs the mash", "skims the kettle and tastes", "rolls barrels into the cellar"], brewRest: "scrubs the barrels, the cellar is full",
  beeWalk: "goes to look after the bees", beeDo: ["looks into the hives, slowly", "cuts out a honeycomb and gets stung", "hums to the bees"],
  goodBrew: "This year's beer has turned out better than anyone can remember. Even the pastor asks for a second mug.",
};
const de: typeof en = {
  dish: { eintopf: "Kohleintopf mit Speck", fischsuppe: "Fischsuppe", kaesebrot: "überbackenes Käsebrot", braten: "Braten", gemuesekuchen: "Lauchkuchen", apfelkuchen: "Apfelkuchen", honigkuchen: "Honigkuchen", biersuppe: "Biersuppe", raeucherfisch: "Räucherfisch", pflaumenmus: "Brot mit Mus", honigbraten: "Braten mit Honigkruste", festpastete: "Pastete mit allem darin" },
  firstDish: (n, d) => `Auf der Tafel im Wirtshaus steht etwas Neues: ${d}. ${n} hat tagelang daran probiert. Noch vor dem Dunkelwerden ist der Topf leer.`,
  favMem: (d) => `Sonntag, alle am Tisch, und es gab ${d}.`, noteFav: (d) => `Lieblingsessen zu Hause: ${d}.`,
  table: (d, first) => `Die Ernte ist eingebracht. ${first ? "Zum ersten Mal" : "Wieder"} steht auf dem Platz eine einzige lange Tafel, und jedes Haus bringt etwas mit${d.length ? `: ${d.join(", ")}` : ""}. Man sitzt, bis die Sterne am Himmel stehen.`,
  sour: (n) => `Das Bier ist sauer geworden, der ganze Sud. ${n ? `${n} gießt es in den Graben und redet mit niemandem.` : "Es landet im Graben."}`,
  brawlWhy: "ein verschütteter Krug", brawl: (a, b) => `Nach dem vierten Krug prügeln sich ${a} und ${b} im Wirtshaus. Zwei Bänke gehen zu Bruch, und jemand sitzt in der Suppe.`,
  brewer: (n) => `${n} übernimmt den Kupferkessel.`, brewWalk: "geht ins Brauhaus", brewDo: ["rührt die Maische", "schöpft den Kessel ab und kostet", "rollt Fässer in den Keller"], brewRest: "schrubbt die Fässer, der Keller ist voll",
  beeWalk: "sieht nach den Bienen", beeDo: ["schaut ganz langsam in die Körbe", "schneidet eine Wabe heraus und wird gestochen", "summt den Bienen etwas vor"],
  goodBrew: "Das Bier ist in diesem Jahr besser geraten, als sich irgendwer erinnern kann. Sogar in der Pfarrei bittet man um einen zweiten Krug.",
};
const pl: typeof en = {
  dish: { eintopf: "kapuśniak z boczkiem", fischsuppe: "zupa rybna", kaesebrot: "zapiekany chleb z serem", braten: "pieczeń", gemuesekuchen: "placek z porem", apfelkuchen: "szarlotka", honigkuchen: "piernik", biersuppe: "zupa piwna", raeucherfisch: "wędzona ryba", pflaumenmus: "chleb z powidłami", honigbraten: "pieczeń w miodzie", festpastete: "pasztet ze wszystkim" },
  firstDish: (n, d) => `Na tablicy w karczmie jest coś nowego: ${d}. ${n} próbuje tego przepisu od wielu dni. Przed zmrokiem garnek jest pusty.`,
  favMem: (d) => `Niedziela, wszyscy przy stole, a na stole ${d}.`, noteFav: (d) => `Ulubione danie w domu: ${d}.`,
  table: (d, first) => `Zbiory są w spichlerzu. ${first ? "Po raz pierwszy" : "Znów"} na placu stoi jeden długi stół, a każdy dom coś przynosi${d.length ? `: ${d.join(", ")}` : ""}. Siedzą, aż na niebie pojawią się gwiazdy.`,
  sour: (n) => `Piwo skwaśniało, cała warka. ${n ? `${n} wylewa je do rowu i z nikim nie rozmawia.` : "Trafia do rowu."}`,
  brawlWhy: "rozlany kufel", brawl: (a, b) => `Po czwartym kuflu w karczmie wybucha bójka: ${a} i ${b}. Łamią się dwie ławy, a ktoś siada w zupie.`,
  brewer: (n) => `${n} przejmuje miedziany kocioł.`, brewWalk: "idzie do browaru", brewDo: ["miesza zacier", "zbiera pianę z kotła i próbuje", "toczy beczki do piwnicy"], brewRest: "szoruje beczki, piwnica jest pełna",
  beeWalk: "idzie doglądać pszczół", beeDo: ["bardzo powoli zagląda do uli", "wycina plaster miodu i dostaje żądłem", "nuci pszczołom"],
  goodBrew: "Tegoroczne piwo jest lepsze niż wszystkie, które ktokolwiek pamięta. Nawet na plebanii proszą o drugi kufel.",
};
export const T = tx({ en, de, pl });
