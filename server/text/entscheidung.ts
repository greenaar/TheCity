// [Talk] Why somebody sets out, and what comes of it (server/gespraech.ts): intents, memories, chronicle lines, subjects of the season report.
import { tx } from "../../shared/i18n.ts";
type I = { walk: (n: string) => string; wait: (n: string) => string; mem: (n: string, yes: boolean) => string };
const en = {
  aim: {
    peace: { walk: (n) => `on the way to make peace with ${n}`, wait: (n) => `looks for the right words for ${n}`, mem: (n, y) => (y ? `I went to ${n} to make peace, because the quarrel weighed on me. It worked.` : `I wanted to make peace with ${n}, but the door stayed shut.`) },
    visit: { walk: (n) => `goes to look in on ${n}`, wait: (n) => `waits for ${n}`, mem: (n) => `I looked in on ${n}, so that nobody has to sit there alone.` },
    help: { walk: (n) => `takes something to ${n}`, wait: (n) => `waits for ${n} with a full basket`, mem: (n, y) => (y ? `${n} had next to nothing left, so I shared.` : `I wanted to help ${n}. Pride got in the way.`) },
    learn: { walk: (n) => `wants to learn a trick of the trade from ${n}`, wait: (n) => `watches the hands of ${n}`, mem: (n, y) => (y ? `${n} showed me how to do it properly.` : `${n} did not want to show me anything. Then I will find out by myself.`) },
    meet: { walk: (n) => `wants to get to know ${n}`, wait: (n) => `waits for a good moment to greet ${n}`, mem: (n, y) => (y ? `I introduced myself to ${n}. We got on at once.` : `I introduced myself to ${n}. It was a short conversation.`) },
    family: { walk: (n) => `goes to spend time with ${n}`, wait: (n) => `waits for ${n}`, mem: (n) => `Today I had time for ${n}. The work was still there afterwards.` },
  } as Record<string, I>,
  door: (n: string) => `goes to the door: ${n} is there`,
  because: (intent: string, why: string) => `${intent} (${why})`,
  why: { news: "has news to get rid of", cold: "it is too cold out there", tired: "tired", sore: "somebody needs company there", low: "does not want to be alone", quiet: "needs some quiet" },
  peace: (a: string, b: string) => [`${a} went to ${b} and made peace. Neither of them could say any more how it had started.`, `${a} and ${b} shook hands. It took three attempts, because at first both held out the left one.`, `${a} knocked at the door of ${b} and said sorry. The neighbours pretended not to listen.`, `The quarrel between ${a} and ${b} is over. ${a} took the first step, ${b} fetched the cake.`],
  lookedIn: (a: string, b: string) => [`${a} looked in on ${b} and stayed until the candle was down.`, `${b} had company: ${a} came by and brought soup and gossip.`, `${a} sat with ${b} for a while. Hardly anything was said, and that was just right.`],
  shown: (a: string, b: string) => [`${a} asked ${b} for a trick of the trade and got three, two of them useful.`, `${b} showed ${a} how it is done. ${a} now does it better and tells nobody why.`, `${a} watched ${b} at work until a tool was pressed into the idle hands.`],
  subject: { child: "Children's business", loss: "Those who are missed", heavy: "Heavy hearts", idea: "Hunches and discoveries", news: "News", job: "Work", family: "Family", goal: "Plans", council: "The council", site: "Building sites", sky: "The weather", want: "Empty pantries", ill: "The sick", Glaube: "Church and faith", Teilen: "Sharing", Fremde: "Newcomers", Neues: "New ways", Obrigkeit: "Rules and taxes", aim_peace: "Making peace", aim_visit: "Visits", aim_help: "Help", aim_learn: "Tricks of the trade", aim_meet: "Getting acquainted", aim_family: "Family time" } as Record<string, string>,
  said: (n: number, rows: number) => (rows ? `came up often, and ${rows === 1 ? "once" : `${rows} times`} it ended in a quarrel` : n > 20 ? "came up again and again, without a quarrel" : "came up now and then"),
};
const de: typeof en = {
  aim: {
    peace: { walk: (n) => `unterwegs, um sich mit ${n} zu versöhnen`, wait: (n) => `sucht die richtigen Worte für ${n}`, mem: (n, y) => (y ? `Ich bin zu ${n} gegangen, um Frieden zu schließen, weil mich der Streit bedrückt hat. Es hat geklappt.` : `Ich wollte mich mit ${n} versöhnen, aber die Tür blieb zu.`) },
    visit: { walk: (n) => `geht nach ${n} sehen`, wait: (n) => `wartet auf ${n}`, mem: (n) => `Ich habe nach ${n} gesehen, damit dort niemand allein sitzen muss.` },
    help: { walk: (n) => `bringt ${n} etwas vorbei`, wait: (n) => `wartet mit vollem Korb auf ${n}`, mem: (n, y) => (y ? `${n} hatte fast nichts mehr, also habe ich geteilt.` : `Ich wollte ${n} helfen. Der Stolz kam dazwischen.`) },
    learn: { walk: (n) => `will sich von ${n} einen Kniff zeigen lassen`, wait: (n) => `schaut ${n} auf die Finger`, mem: (n, y) => (y ? `${n} hat mir gezeigt, wie man es richtig macht.` : `${n} wollte mir nichts zeigen. Dann finde ich es eben selbst heraus.`) },
    meet: { walk: (n) => `möchte ${n} kennenlernen`, wait: (n) => `wartet auf den richtigen Moment, um ${n} zu grüßen`, mem: (n, y) => (y ? `Ich habe mich ${n} vorgestellt. Wir haben uns gleich verstanden.` : `Ich habe mich ${n} vorgestellt. Es wurde ein kurzes Gespräch.`) },
    family: { walk: (n) => `nimmt sich Zeit für ${n}`, wait: (n) => `wartet auf ${n}`, mem: (n) => `Heute hatte ich Zeit für ${n}. Die Arbeit war danach auch noch da.` },
  },
  door: (n) => `geht zur Tür: ${n} ist da`,
  because: (intent, why) => `${intent} (${why})`,
  why: { news: "hat Neuigkeiten loszuwerden", cold: "draußen ist es zu kalt", tired: "müde", sore: "dort braucht jemand Gesellschaft", low: "will nicht allein sein", quiet: "braucht etwas Ruhe" },
  peace: (a, b) => [`${a} ist zu ${b} gegangen und hat Frieden geschlossen. Wie es angefangen hatte, wussten beide nicht mehr.`, `${a} und ${b} haben sich die Hand gegeben. Es brauchte drei Versuche, weil beide zuerst die linke hinhielten.`, `${a} hat bei ${b} geklopft und um Verzeihung gebeten. Die Nachbarschaft tat so, als hörte sie nicht zu.`, `Der Streit zwischen ${a} und ${b} ist vorbei. ${a} machte den ersten Schritt, ${b} holte den Kuchen.`],
  lookedIn: (a, b) => [`${a} hat nach ${b} gesehen und blieb, bis die Kerze heruntergebrannt war.`, `${b} hatte Gesellschaft: ${a} kam vorbei und brachte Suppe und Klatsch mit.`, `${a} saß eine Weile bei ${b}. Gesagt wurde kaum etwas, und genau das war richtig.`],
  shown: (a, b) => [`${a} bat ${b} um einen Kniff und bekam drei, zwei davon brauchbar.`, `${b} hat ${a} gezeigt, wie es geht. ${a} kann es jetzt besser und verrät niemandem, warum.`, `${a} hat ${b} so lange bei der Arbeit zugesehen, bis es ein Werkzeug in die Hand gab.`],
  subject: { child: "Kindersachen", loss: "Die, die fehlen", heavy: "Schwere Herzen", idea: "Ahnungen und Entdeckungen", news: "Neuigkeiten", job: "Arbeit", family: "Familie", goal: "Pläne", council: "Der Rat", site: "Baustellen", sky: "Das Wetter", want: "Leere Vorratskammern", ill: "Die Kranken", Glaube: "Kirche und Glaube", Teilen: "Teilen", Fremde: "Neue im Ort", Neues: "Neue Wege", Obrigkeit: "Regeln und Steuern", aim_peace: "Versöhnung", aim_visit: "Besuche", aim_help: "Hilfe", aim_learn: "Kniffe im Handwerk", aim_meet: "Kennenlernen", aim_family: "Zeit für die Familie" },
  said: (n, rows) => (rows ? `kam oft vor, und ${rows === 1 ? "einmal" : `${rows}-mal`} endete es im Streit` : n > 20 ? "kam immer wieder vor, ganz ohne Streit" : "kam ab und zu vor"),
};
const pl: typeof en = {
  aim: {
    peace: { walk: (n) => `idzie się pogodzić (${n})`, wait: (n) => `szuka właściwych słów (${n})`, mem: (n, y) => (y ? `${n} i ja: koniec kłótni. Ciążyło mi to, więc ktoś musiał zrobić pierwszy krok. Udało się.` : `Chcę zgody, ale ${n} nie otwiera drzwi.`) },
    visit: { walk: (n) => `idzie zajrzeć, co słychać (${n})`, wait: (n) => `czeka (${n})`, mem: (n) => `Dziś odwiedziny: ${n}. Nikt nie powinien tam siedzieć w pojedynkę.` },
    help: { walk: (n) => `niesie coś do jedzenia (${n})`, wait: (n) => `czeka z pełnym koszem (${n})`, mem: (n, y) => (y ? `${n} nie ma prawie nic, więc się dzielę.` : `Chcę pomóc, ale ${n} nic nie przyjmie. Duma.`) },
    learn: { walk: (n) => `chce podpatrzeć sztuczkę w fachu (${n})`, wait: (n) => `patrzy uważnie na ręce (${n})`, mem: (n, y) => (y ? `${n} pokazuje mi, jak to się robi porządnie.` : `${n} nie chce mi nic pokazać. To dojdę do tego bez pomocy.`) },
    meet: { walk: (n) => `chce się poznać (${n})`, wait: (n) => `czeka na dobry moment, by się przywitać (${n})`, mem: (n, y) => (y ? `Nowa znajomość: ${n}. Od razu się dogadujemy.` : `Nowa znajomość: ${n}. Rozmowa była krótka.`) },
    family: { walk: (n) => `idzie spędzić trochę czasu z rodziną (${n})`, wait: (n) => `czeka (${n})`, mem: (n) => `Dziś mam czas dla rodziny: ${n}. Robota i tak nie uciekła.` },
  },
  door: (n) => `idzie do drzwi: ${n} przychodzi z wizytą`,
  because: (intent, why) => `${intent} (${why})`,
  why: { news: "ma nowiny do opowiedzenia", cold: "na dworze jest za zimno", tired: "zmęczenie", sore: "ktoś tam potrzebuje towarzystwa", low: "nie chce być w samotności", quiet: "potrzebuje trochę spokoju" },
  peace: (a, b) => [`${a} i ${b}: koniec kłótni. Nikt już nie pamięta, od czego się zaczęła.`, `${a} i ${b} podają sobie ręce. Udaje się za trzecim razem, bo najpierw obie strony wyciągają lewą.`, `${a} puka do drzwi i przeprasza. ${b} otwiera, a sąsiedzi udają, że nie słuchają.`, `Kłótnia skończona. ${a} robi pierwszy krok, ${b} przynosi ciasto.`],
  lookedIn: (a, b) => [`${a} zagląda z wizytą i zostaje, aż dopali się świeca. ${b} nie narzeka.`, `${b} ma towarzystwo: ${a} przynosi zupę i plotki.`, `${a} i ${b} siedzą razem przez chwilę. Prawie nic nie mówią i tak jest dobrze.`],
  shown: (a, b) => [`${a} pyta o jedną sztuczkę, a ${b} pokazuje trzy, z czego dwie się przydają.`, `${b} pokazuje, jak to się robi. ${a} robi to teraz lepiej i nikomu nie mówi dlaczego.`, `${a} tak długo patrzy na cudzą robotę, aż ${b} wciska narzędzie w bezczynne ręce.`],
  subject: { child: "Dziecięce sprawy", loss: "Ci, których brakuje", heavy: "Ciężkie serca", idea: "Domysły i odkrycia", news: "Nowiny", job: "Praca", family: "Rodzina", goal: "Plany", council: "Rada", site: "Budowy", sky: "Pogoda", want: "Puste spiżarnie", ill: "Chorzy", Glaube: "Kościół i wiara", Teilen: "Dzielenie się", Fremde: "Nowi we wsi", Neues: "Nowe sposoby", Obrigkeit: "Zasady i podatki", aim_peace: "Godzenie się", aim_visit: "Odwiedziny", aim_help: "Pomoc", aim_learn: "Sztuczki w fachu", aim_meet: "Nowe znajomości", aim_family: "Czas dla rodziny" },
  said: (n, rows) => (rows ? `wracało często, a kłótnią skończyło się ${rows === 1 ? "raz" : `${rows} razy`}` : n > 20 ? "wracało raz po raz, bez kłótni" : "pojawiało się od czasu do czasu"),
};
export const M = tx({ en, de, pl });
