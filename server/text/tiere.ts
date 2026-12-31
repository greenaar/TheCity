// Texts of the small miracles for animals (server/tiere.ts), per language.
import { tx } from "../../shared/i18n.ts";
import type { AnimalCare } from "../../shared/protocol.ts";
const en = {
  somebody: "Somebody",
  mem: { water: "The troughs were full this morning, and nobody had carried a bucket.", fodder: "There was hay in the rack that we never made.", heal: "The animals that were lying down yesterday are standing again.", treat: "A bowl stood in front of the door, for the dog. Nobody put it there.", wild: "I saw the clearing in the woods full of clover, overnight." } as Record<AnimalCare, string>,
  text: {
    water: (n, f) => `${n} goes out at dawn to carry water, but at ${f} every trough is full to the brim. The water is cold and clear, and nobody has been to the well.`,
    fodder: (n, f) => `Fresh hay up to the rafters: at ${f} the racks have filled overnight. ${n} smells it and says it smells of a meadow that is not from around here.`,
    heal: (n, f, was) => was ? `The sick animals at ${f} get up one after the other and ask for food. ${n} counts them twice. The murrain is over.` : `At ${f} the coats of the animals shine as if somebody had brushed them all night. ${n} has never seen them so healthy.`,
    treat: (n) => `Bones and cream lie in front of the doors, and the dogs and cats of the village know at once whom they are meant for. ${n} watches and laughs.`,
    wild: (n) => `${n} comes out of the woods and tells of a clearing full of clover, chestnuts and salt where there was only moss the day before. Deer and hares are standing in it side by side.`,
  } as Record<AnimalCare, (who: string, farm: string, wasIll: boolean) => string>,
};
const de: typeof en = {
  somebody: "Jemand",
  mem: { water: "Heute früh waren die Tröge voll, und niemand hatte einen Eimer getragen.", fodder: "In der Raufe lag Heu, das wir nie gemacht haben.", heal: "Die Tiere, die gestern noch lagen, stehen wieder.", treat: "Vor der Tür stand ein Napf für den Hund. Niemand hat ihn hingestellt.", wild: "Ich habe die Lichtung im Wald voller Klee gesehen, über Nacht." },
  text: {
    water: (n, f) => `${n} will im Morgengrauen Wasser tragen, aber auf dem Hof (${f}) sind alle Tröge randvoll. Das Wasser ist kalt und klar, und am Brunnen war niemand.`,
    fodder: (n, f) => `Frisches Heu bis unter die Balken: Auf dem Hof (${f}) haben sich über Nacht die Raufen gefüllt. ${n} riecht daran und sagt, so rieche keine Wiese aus dieser Gegend.`,
    heal: (n, f, was) => was ? `Auf dem Hof (${f}) steht ein krankes Tier nach dem anderen auf und will fressen. ${n} zählt zweimal nach. Die Viehseuche ist vorbei.` : `Auf dem Hof (${f}) glänzt das Fell der Tiere, als hätte sie jemand die ganze Nacht gestriegelt. So gesund hat ${n} sie noch nie gesehen.`,
    treat: (n) => `Vor den Türen liegen Knochen und steht Rahm, und die Hunde und Katzen im Dorf wissen sofort, für wen das ist. ${n} schaut zu und lacht.`,
    wild: (n) => `${n} kommt aus dem Wald und erzählt von einer Lichtung voller Klee, Kastanien und Salz, wo gestern nur Moos war. Rehe und Hasen stehen dort nebeneinander.`,
  },
};
const pl: typeof en = {
  somebody: "Ktoś",
  mem: { water: "Dziś rano koryta były pełne, a nikt nie nosił wody.", fodder: "W drabinie leżało siano, którego nikt z nas nie kosił.", heal: "Zwierzęta, które wczoraj leżały, znów stoją.", treat: "Pod drzwiami stała miska dla psa. Nikt jej tam nie postawił.", wild: "Widok w lesie: polana pełna koniczyny, i to w jedną noc." },
  text: {
    water: (n, f) => `${n} idzie o świcie po wodę, ale w gospodarstwie (${f}) wszystkie koryta są pełne po brzegi. Woda jest zimna i czysta, a przy studni nikogo nie było.`,
    fodder: (n, f) => `Świeże siano aż po belki: w gospodarstwie (${f}) drabiny napełniły się przez noc. ${n} wącha je i mówi, że tak nie pachnie żadna tutejsza łąka.`,
    heal: (n, f, was) => was ? `W gospodarstwie (${f}) chore zwierzęta wstają jedno po drugim i chcą jeść. ${n} liczy je dwa razy. Pomór minął.` : `W gospodarstwie (${f}) sierść zwierząt lśni, jakby ktoś czesał je całą noc. ${n} jeszcze nigdy nie widzi ich w takim zdrowiu.`,
    treat: (n) => `Pod drzwiami leżą kości i stoi śmietanka, a wiejskie psy i koty od razu wiedzą, dla kogo to. ${n} patrzy i się śmieje.`,
    wild: (n) => `${n} wraca z lasu i opowiada o polanie pełnej koniczyny, kasztanów i soli, choć wczoraj był tam tylko mech. Sarny i zające stoją na niej obok siebie.`,
  },
};
export const T = tx({ en, de, pl });
