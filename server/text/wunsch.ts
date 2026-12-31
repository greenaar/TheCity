// Texts of the wish list (server/wunsch.ts), per language.
import { tx } from "../../shared/i18n.ts";
type Four = ((what: string, n: number, a: string, days: number) => string)[];
const en = {
  granted: [(w, n, a) => `${w}: ${n} people had wished for this. ${a} says it was their idea. So do the other ${n - 1}.`, (w, n, a, d) => `For ${d} days people had talked of nothing else: ${w}. Now it stands, and ${a} needs a new subject.`, (w, n) => `A wish of ${n} people has come true: ${w}. The council would like to be thanked now, please.`, (w, _n, a) => `"At last", says ${a}. This is about the following: ${w}. By the evening ${a} knows what is still missing.`] as Four,
  note: (w: string): string => `wishes the village would build: ${w}`,
};
const de: typeof en = {
  granted: [(w, n, a) => `${w}: Das hatten sich ${n} Leute gewünscht. ${a} sagt: „Meine Idee!“ Das sagen die anderen ${n - 1} auch.`, (w, n, a, d) => `Seit ${d} Tagen sprach man von nichts anderem: ${w}. Jetzt steht es, und ${a} braucht ein neues Thema.`, (w, n) => `Ein Wunsch von ${n} Leuten ist erfüllt: ${w}. Der Rat hätte jetzt gern ein Dankeschön.`, (w, _n, a) => `„Na endlich“, sagt ${a}. Gemeint ist: ${w}. Bis zum Abend weiß ${a}, was noch fehlt.`],
  note: (w) => `wünscht sich, dass das Dorf baut: ${w}`,
};
const pl: typeof en = {
  granted: [(w, n, a) => `${w}: tego życzyło sobie tyle osób: ${n}. ${a} mówi, że to był własny pomysł. Pozostali mówią to samo.`, (w, _n, a, d) => `O niczym innym nie mówiono, i to od tylu dni: ${d}. ${w} już stoi, a ${a} potrzebuje nowego tematu.`, (w, n) => `Spełniło się życzenie (tyle osób: ${n}): ${w}. Rada chętnie przyjmie teraz podziękowania.`, (w, _n, a) => `„Nareszcie”, mówi ${a}. Chodzi o to: ${w}. Do wieczora ${a} już wie, czego jeszcze brakuje.`],
  note: (w) => `życzy sobie, żeby wieś zbudowała: ${w}`,
};
export const T = tx({ en, de, pl });
