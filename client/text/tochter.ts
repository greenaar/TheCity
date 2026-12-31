// Texts of the visit to the daughter village (client/tochter.ts), per language.
import { tx } from "../../shared/i18n.ts";
import type { AgentInfo } from "../../shared/protocol.ts";
import { job } from "../labels.ts";
export const JOB_ICON_TEXT = (i: AgentInfo) => job(i.job, i.sex === "f" ? "f" : "m");
const en = {
  title: "Visiting", back: "Back home", hint: "Look around: click a person or a house. Nothing can be changed here.",
  person: (n: string, j: string, a: number, old: boolean, kids: string[]): string => `${n}, ${j}, ${a} ${a === 1 ? "year" : "years"} old. ${old ? "Came here with the settlers." : a < 15 ? "Born here." : "Joined later."}${kids.length ? ` Children: ${kids.join(", ")}.` : ""}`,
  building: (n: string, L: string[]): string => `${n}${L.length ? `: ${L.join(", ")}` : ""}`,
};
const de: typeof en = {
  title: "Zu Besuch in", back: "Nach Hause", hint: "Schau dich um: Klick auf einen Menschen oder ein Haus. Ändern lässt sich hier nichts.",
  person: (n, j, a, old, kids) => `${n}, ${j}, ${a} ${a === 1 ? "Jahr" : "Jahre"} alt. ${old ? "Kam mit den ersten Siedlern her." : a < 15 ? "Hier geboren." : "Kam später dazu."}${kids.length ? ` Kinder: ${kids.join(", ")}.` : ""}`,
  building: (n, L) => `${n}${L.length ? `: ${L.join(", ")}` : ""}`,
};
const pl: typeof en = {
  title: "Z wizytą:", back: "Do domu", hint: "Rozejrzyj się: kliknij osobę albo dom. Niczego nie da się tu zmienić.",
  person: (n, j, a, old, kids) => `${n}, ${j}, wiek: ${a}. ${old ? "Tu od początku, z pierwszymi osadnikami." : a < 15 ? "Miejsce urodzenia: tutaj." : "Tu od niedawna."}${kids.length ? ` Dzieci: ${kids.join(", ")}.` : ""}`,
  building: (n, L) => `${n}${L.length ? `: ${L.join(", ")}` : ""}`,
};
export const T = tx({ en, de, pl });
