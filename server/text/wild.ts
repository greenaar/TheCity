// Texts about the animals of the woods (server/wild.ts), per language.
import { tx } from "../../shared/i18n.ts";
const en = {
  empty: "The woods have gone quiet. No deer at the clearing, no tracks in the mud; the hunters come home with an empty bag and a bad temper.",
  open: (n: number): string => `The closed season is over. At dusk deer stand at the edge of the forest again${n > 3 ? `, about ${n} are said to live in the woods` : ""}.`,
  boars: (hunter: boolean): string => `Boar have been in the field at night. In the morning it looks as if somebody had ploughed with their eyes shut.${hunter ? " The hunters load up on spears." : ""}`,
  fox: (f: string): string => `Feathers all over the yard of ${f}: the fox has been in the henhouse.`,
  motion: { title: "A closed season for game?", yes: "Leave the deer alone until they are back", no: "Hunt as before", lage: "The woods are almost empty of game. If nobody shoots deer or boar for a few months, they can recover; until then there is less meat." },
  motionYes: "For half a year nobody may take deer or boar. Hares do not count.", motionNo: "Hunting goes on. Soon there may be nothing left to hunt.",
  returns: "In the morning mist whole herds cross the clearing. The old people say it was like that when they were children.", boarsGod: "A whole herd of boar breaks out of the forest and turns four fields upside down in a single night.",
};
const de: typeof en = {
  empty: "Im Wald ist es still geworden. Kein Reh auf der Lichtung, keine Fährte im Schlamm; von der Jagd kommt man mit leerem Beutel und schlechter Laune heim.",
  open: (n) => `Die Schonzeit ist vorbei. In der Dämmerung stehen wieder Rehe am Waldrand${n > 3 ? `, etwa ${n} sollen es im ganzen Wald sein` : ""}.`,
  boars: (hunter) => `Nachts waren Wildschweine im Feld. Am Morgen sieht es aus, als hätte jemand mit geschlossenen Augen gepflügt.${hunter ? " Auf der Jagd nimmt man jetzt mehr Spieße mit." : ""}`,
  fox: (f) => `Federn auf dem ganzen Hof (${f}): Der Fuchs war im Hühnerstall.`,
  motion: { title: "Eine Schonzeit für das Wild?", yes: "Das Wild in Ruhe lassen, bis es zurück ist", no: "Weiter jagen wie bisher", lage: "Im Wald gibt es kaum noch Wild. Wenn ein paar Monate niemand Rehe oder Wildschweine erlegt, kann es sich erholen; bis dahin gibt es weniger Fleisch." },
  motionYes: "Ein halbes Jahr lang darf niemand Rehe oder Wildschweine erlegen. Hasen zählen nicht.", motionNo: "Die Jagd geht weiter. Bald gibt es vielleicht nichts mehr zu jagen.",
  returns: "Im Morgennebel ziehen ganze Rudel über die Lichtung. So sei es gewesen, als sie Kinder waren, sagen die Alten.", boarsGod: "Eine ganze Rotte Wildschweine bricht aus dem Wald und stellt in einer einzigen Nacht vier Felder auf den Kopf.",
};
const pl: typeof en = {
  empty: "W lesie zrobiło się cicho. Ani sarny na polanie, ani tropów w błocie; z polowania wraca się z pustą torbą i w złym humorze.",
  open: (n) => `Okres ochronny się skończył. O zmierzchu na skraju lasu znów stoją sarny${n > 3 ? `, podobno w całym lesie jest ich około ${n}` : ""}.`,
  boars: (hunter) => `W nocy na polu były dziki. Rano wygląda to tak, jakby ktoś orał z zamkniętymi oczami.${hunter ? " Na polowanie zabiera się teraz więcej włóczni." : ""}`,
  fox: (f) => `Pióra na całym podwórzu (${f}): lis był w kurniku.`,
  motion: { title: "Okres ochronny dla zwierzyny?", yes: "Zostawić zwierzynę w spokoju, aż wróci", no: "Polować jak dotąd", lage: "W lesie prawie nie ma zwierzyny. Jeśli przez kilka miesięcy nikt nie będzie polował na sarny ani dziki, może się odrodzić; do tego czasu będzie mniej mięsa." },
  motionYes: "Przez pół roku nie wolno polować na sarny ani dziki. Zające się nie liczą.", motionNo: "Polowania trwają. Wkrótce może nie być na co polować.",
  returns: "W porannej mgle przez polanę przechodzą całe stada. Starsi mówią, że tak było, gdy byli dziećmi.", boarsGod: "Całe stado dzików wypada z lasu i w jedną noc przewraca do góry nogami cztery pola.",
};
export const T = tx({ en, de, pl });
