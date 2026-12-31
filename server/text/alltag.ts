// The diary (server/alltag.ts), per language. First person; short sentences that fit together in any order.
import { tx } from "../../shared/i18n.ts";
const en = {
  mood: [["A bad day. I would rather not have got up.", "Everything is heavy at the moment."], ["Not my day.", "Today dragged on."], ["A day like any other.", "Nothing special today, and that is all right."], ["A good day.", "Today went well."], ["What a day! I could hug the whole village.", "I caught myself singing today."]],
  school: (h: number): string => `${h} ${h === 1 ? "hour" : "hours"} of learning, and my head is full.`, workAt: (h: number, b: string): string => `Worked ${h} ${h === 1 ? "hour" : "hours"} (${b}).`, workOut: (h: number): string => `Worked ${h} ${h === 1 ? "hour" : "hours"} outdoors, my hands know it.`,
  rest: ["Sunday. Nobody wanted anything from me.", "The bells, the good shirt, and otherwise peace and quiet."], metGood: (n: string): string => `Talked to ${n}. That does me good every time.`, metBad: (n: string): string => `Ran into ${n}, of all people.`, met: (L: string[]): string => `Had a chat with ${L.join(" and ")}.`, alone: ["Hardly spoke to anyone.", "A quiet day, only me and my thoughts."],
  miss: (n: string): string => `I miss ${n}.`, hope: (g: string): string => `What I wish for: ${g}.`, night: ["Now the candle is nearly down.", "Outside everything is quiet.", "Tomorrow is another day.", "My eyes are closing."],
};
const de: typeof en = {
  mood: [["Ein schlechter Tag. Am liebsten wäre ich gar nicht aufgestanden.", "Im Augenblick ist alles schwer."], ["Nicht mein Tag.", "Heute hat es sich gezogen."], ["Ein Tag wie jeder andere.", "Nichts Besonderes heute, und das ist auch gut so."], ["Ein guter Tag.", "Heute ist alles gelungen."], ["Was für ein Tag! Ich könnte das ganze Dorf umarmen.", "Heute habe ich mich beim Singen ertappt."]],
  school: (h) => `${h} ${h === 1 ? "Stunde" : "Stunden"} gelernt, und der Kopf ist voll.`, workAt: (h, b) => `${h} ${h === 1 ? "Stunde" : "Stunden"} gearbeitet (${b}).`, workOut: (h) => `${h} ${h === 1 ? "Stunde" : "Stunden"} draußen gearbeitet, das merken die Hände.`,
  rest: ["Sonntag. Niemand wollte etwas von mir.", "Die Glocken, das gute Hemd, und sonst Ruhe."], metGood: (n) => `Mit ${n} geredet. Das tut jedes Mal gut.`, metBad: (n) => `Ausgerechnet ${n} ist mir über den Weg gelaufen.`, met: (L) => `Ein Schwatz mit ${L.join(" und ")}.`, alone: ["Kaum mit jemandem geredet.", "Ein stiller Tag, nur ich und meine Gedanken."],
  miss: (n) => `${n} fehlt mir.`, hope: (g) => `Was ich mir wünsche: ${g}.`, night: ["Jetzt ist die Kerze fast heruntergebrannt.", "Draußen ist alles still.", "Morgen ist auch noch ein Tag.", "Mir fallen die Augen zu."],
};
const pl: typeof en = {
  mood: [["Zły dzień. Lepiej było dziś nie wstawać z łóżka.", "Wszystko jest teraz ciężkie."], ["To nie był mój dzień.", "Dziś czas się wlókł."], ["Dzień jak co dzień.", "Dziś nic szczególnego i dobrze."], ["Dobry dzień.", "Dziś wszystko się udało."], ["Co za dzień! Chce mi się uściskać całą wieś.", "Dziś śpiew sam przychodził."]],
  school: (h) => `Nauka, godziny: ${h}. Głowa pełna.`, workAt: (h, b) => `Praca, godziny: ${h} (${b}).`, workOut: (h) => `Praca pod gołym niebem, godziny: ${h}. Ręce to czują.`,
  rest: ["Niedziela. Nikt niczego ode mnie nie chce.", "Dzwony, dobra koszula, a poza tym spokój."], metGood: (n) => `Rozmowa, a po drugiej stronie ${n}. To zawsze dobrze mi robi.`, metBad: (n) => `Na drodze akurat ${n}. Też mi szczęście.`, met: (L) => `Krótka pogawędka: ${L.join(" i ")}.`, alone: ["Prawie z nikim żadnej rozmowy.", "Cichy dzień, tylko ja i moje myśli."],
  miss: (n) => `Brakuje mi kogoś: ${n}.`, hope: (g) => `Moje życzenie: ${g}.`, night: ["Świeca już prawie wypalona.", "Na dworze cisza.", "Jutro też jest dzień.", "Oczy same mi się zamykają."],
};
export const T = tx({ en, de, pl });
