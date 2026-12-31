// [Plans] Why somebody follows a plan (server/plaene.ts). Each `why` is said by the person and finishes "…, because": a short reason, no full stop.
import { tx } from "../../shared/i18n.ts";
const en = {
  why: {
    berries_sick: "a basket of berries helps the sick more than good advice", herbs_healer: "somebody is ill and the jars are not full by themselves", quarrel_heard: "that quarrel must not go on like this", amends: "it was not right, what was said", newcomer: "nobody should eat alone in a new place",
    birth_heard: "a child was born, and one has to see it", loss_heard: "somebody is missed, and nobody should sit there alone", gloom: "the walls are too close today", payday: "a full purse is lighter when shared", hungry_year: "the harvest was bad, so everybody has to look after the others",
    old_friends: "at this age one does not put off visits", spring_walk: "the first warm day belongs to nobody's work", sunday_family: "Sunday is for the family", master: "the hands still have something to learn", pious_rest: "a clear head begins in the chapel", idea_round: "something new is going round, and somebody must know more",
  } as Record<string, string>,
  mem: (why: string) => [`I did what I had set out to do: ${why}.`, `One thing after the other, and all of it done. My reason: ${why}.`, `It took half the day, but ${why}.`],
  gaveUp: (why: string) => `I had a plan (${why}), but it came to nothing.`,
  habit: (n: string, why: string) => [`${n} has a new habit. Asked about it, the answer is: "${why}."`, `People have noticed that ${n} goes about things differently lately. The reason given: "${why}."`, `"${why}," says ${n}, and does it. Others are starting to think about it too.`],
};
const de: typeof en = {
  why: {
    berries_sick: "ein Korb Beeren hilft Kranken mehr als guter Rat", herbs_healer: "jemand ist krank, und die Gläser füllen sich nicht von selbst", quarrel_heard: "dieser Streit darf so nicht weitergehen", amends: "es war nicht recht, was da gesagt wurde", newcomer: "niemand soll in der Fremde allein essen",
    birth_heard: "ein Kind ist geboren, und das muss man gesehen haben", loss_heard: "jemand wird vermisst, und niemand soll allein dasitzen", gloom: "die Wände sind heute zu eng", payday: "ein voller Beutel wird leichter, wenn man teilt", hungry_year: "die Ernte war schlecht, da muss jeder nach den anderen sehen",
    old_friends: "in dem Alter schiebt man Besuche nicht auf", spring_walk: "der erste warme Tag gehört keiner Arbeit", sunday_family: "der Sonntag gehört der Familie", master: "die Hände haben noch etwas zu lernen", pious_rest: "ein klarer Kopf beginnt in der Kapelle", idea_round: "etwas Neues macht die Runde, und jemand muss mehr darüber wissen",
  },
  mem: (why) => [`Ich habe getan, was ich mir vorgenommen hatte: ${why}.`, `Eins nach dem anderen, und alles erledigt. Mein Grund: ${why}.`, `Es hat den halben Tag gedauert, aber ${why}.`],
  gaveUp: (why) => `Ich hatte einen Plan (${why}), aber daraus ist nichts geworden.`,
  habit: (n, why) => [`${n} hat eine neue Gewohnheit. Auf Nachfrage heißt es: „${why}.“`, `Den Leuten fällt auf, dass ${n} neuerdings manches anders macht. Der Grund: „${why}.“`, `„${why}“, sagt ${n} und tut es. Andere denken inzwischen auch darüber nach.`],
};
const pl: typeof en = {
  why: {
    berries_sick: "kosz jagód pomaga chorym bardziej niż dobra rada", herbs_healer: "ktoś choruje, a słoje same się nie napełnią", quarrel_heard: "ta kłótnia nie może tak dalej trwać", amends: "to, co padło, nie było w porządku", newcomer: "nikt nie powinien jeść sam w nowym miejscu",
    birth_heard: "urodziło się dziecko i trzeba je zobaczyć", loss_heard: "kogoś brakuje i nikt nie powinien siedzieć tam sam", gloom: "ściany są dziś za ciasne", payday: "pełna sakiewka jest lżejsza, gdy się dzieli", hungry_year: "zbiory były złe, więc każdy musi dbać o innych",
    old_friends: "w tym wieku nie odkłada się odwiedzin", spring_walk: "pierwszy ciepły dzień nie należy do pracy", sunday_family: "niedziela jest dla rodziny", master: "ręce mają się jeszcze czego nauczyć", pious_rest: "jasny umysł zaczyna się w kaplicy", idea_round: "krąży coś nowego i ktoś musi wiedzieć więcej",
  },
  mem: (why) => [`Udało mi się zrobić to, co było w planie: ${why}.`, `Jedno po drugim i wszystko gotowe. Powód: ${why}.`, `Zajęło to pół dnia, ale ${why}.`],
  gaveUp: (why) => `Był plan (${why}), ale nic z niego nie wyszło.`,
  habit: (n, why) => [`${n} ma nowy zwyczaj. Na pytanie o powód pada odpowiedź: „${why}”.`, `Ludzie zauważyli, że ${n} robi ostatnio niektóre rzeczy inaczej. Powód: „${why}”.`, `„${why}”, mówi ${n} i tak robi. Inni też zaczynają o tym myśleć.`],
};
export const T = tx({ en, de, pl });
