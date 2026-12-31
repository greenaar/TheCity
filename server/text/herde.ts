// Texts of the herds and shepherds (server/herde.ts), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  spring: (n: number) => `The barns are full of life: ${n} lambs and calves were born this spring.`,
  slaughter: (farm: string, c: number, s: number) => `Before winter, ${farm} slaughters what the hay cannot feed (${[c && `cattle: ${c}`, s && `sheep: ${s}`].filter(Boolean).join(", ")}). The smokehouse is full.`,
  murrain: (farm: string) => `The animals of ${farm} hang their heads: a murrain has got into the barn.`,
  drivenOff: (n: string) => `Wolves crept up to the flock at night. ${n} drove them off with staff and fire.`,
  taken: (n: number) => `The wolves took ${n} sheep from the pasture.`,
  trade: (sold: number, bought: number) => `Livestock market with the caravan: ${[sold && `${sold} animals sold`, bought && `${bought} bought`].filter(Boolean).join(", ")}.`,
  first: (n: string) => `The flocks have grown. ${n} takes up the crook and becomes shepherd.`,
  outWalk: "leads the flock to pasture", outDo: ["watches over the flock", "counts the sheep", "looks for a lost lamb", "leans on the crook and watches the clouds"],
  homeWalk: "goes to the barn", shear: "shears the sheep", barn: "feeds hay in the barn",
};
const de: typeof en = {
  spring: (n) => `In den Ställen wimmelt es: ${n} Lämmer und Kälber sind in diesem Frühjahr zur Welt gekommen.`,
  slaughter: (farm, c, s) => `Vor dem Winter wird geschlachtet, was das Heu nicht ernähren kann (${farm}; ${[c && `Rinder: ${c}`, s && `Schafe: ${s}`].filter(Boolean).join(", ")}). Die Räucherkammer ist voll.`,
  murrain: (farm) => `Die Tiere lassen die Köpfe hängen: Eine Viehseuche ist im Stall (${farm}).`,
  drivenOff: (n) => `Nachts schlichen Wölfe an die Herde. ${n} vertrieb sie mit Stab und Feuer.`,
  taken: (n) => `Die Wölfe haben Schafe von der Weide geholt: ${n}.`,
  trade: (sold, bought) => `Viehmarkt mit der Karawane: ${[sold && `verkaufte Tiere: ${sold}`, bought && `gekaufte: ${bought}`].filter(Boolean).join(", ")}.`,
  first: (n) => `Die Herden sind gewachsen. ${n} greift zum Hirtenstab und hütet nun die Schafe.`,
  outWalk: "führt die Herde auf die Weide", outDo: ["hütet die Herde", "zählt die Schafe", "sucht ein verlorenes Lamm", "stützt sich auf den Hirtenstab und schaut den Wolken nach"],
  homeWalk: "geht zum Stall", shear: "schert die Schafe", barn: "füttert Heu im Stall",
};
const pl: typeof en = {
  spring: (n) => `W oborach tętni życie: tej wiosny urodziło się jagniąt i cieląt: ${n}.`,
  slaughter: (farm, c, s) => `Przed zimą ubija się zwierzęta, których nie wyżywi siano (${farm}; ${[c && `bydło: ${c}`, s && `owce: ${s}`].filter(Boolean).join(", ")}). Wędzarnia jest pełna.`,
  murrain: (farm) => `Zwierzęta zwieszają głowy: do obory wdarł się pomór (${farm}).`,
  drivenOff: (n) => `Nocą wilki podkradły się do stada. ${n} odpędza je kijem i ogniem.`,
  taken: (n) => `Wilki porwały z pastwiska owce: ${n}.`,
  trade: (sold, bought) => `Targ bydła z karawaną: ${[sold && `sprzedane zwierzęta: ${sold}`, bought && `kupione: ${bought}`].filter(Boolean).join(", ")}.`,
  first: (n) => `Stada się rozrosły. ${n} bierze laskę pasterską i będzie paść owce.`,
  outWalk: "prowadzi stado na pastwisko", outDo: ["pilnuje stada", "liczy owce", "szuka zagubionego jagnięcia", "wspiera się na lasce i patrzy w chmury"],
  homeWalk: "idzie do obory", shear: "strzyże owce", barn: "karmi zwierzęta sianem",
};
export const T = tx({ en, de, pl });
