// Texts of the duck race (server/entenrennen.ts), per language.
import { tx } from "../../shared/i18n.ts";
type M = { title: string; yes: string; no: string; lage: string };
const en = {
  names: ["Admiral Quack", "Soggy Bottom", "The Baker's Revenge", "Splinter", "Lady Paddle", "Number Seven", "Bread Thief", "Old Reliable", "Not A Goose", "Left Turn"],
  today: [(n: string, k: number) => `Duck race today! ${k} wooden ducks are at the pond, and ${n} already looks as if it had won.`, (n: string, k: number) => `The pond is swept, ${k} ducks are waxed. Bets are being taken, most of them on ${n}, which leans a little.`],
  won: [(n: string, a: string, w: number) => `${n} wins the duck race! ${a} says it was all in the carving. ${w ? `Right bets: ${w}.` : "Nobody had bet on it."}`, (n: string, a: string) => `By a beak: ${n} is first at the reeds. ${a} carries the duck home on a cushion.`],
  away: ["A real duck swims past, and the whole field follows it into the reeds. The judges confer; the duck does not comment.", "Halfway across, the ducks of the pond join in, take the lead and turn left. The wooden ones turn left as well.", "The race has been taken over by a mother duck with nine young. It is the most orderly start of the day."],
  motion: (c: number): M => ({ title: `Buy a net for the duck race, for ${c} coins?`, yes: "Yes, live ducks on the other side", no: "No, that was the best part", lage: "The real ducks have taken part in the race and changed its direction." }), motionYes: "The net is hanging. The ducks are studying it.", motionNo: "The ducks may go on taking part.",
  walk: "goes to the duck race", watch: ["shouts at a piece of wood", "has bet on the wrong duck and knows it", "blows, although that is forbidden", "explains the current"], own: ["whispers instructions to a wooden duck", "looks away and asks how it stands", "swears the duck winked"],
  parade: "Eleven ducks walk across the square, one behind the other, and have the right of way.", tub: "Somebody lets two wooden ducks race in a washtub. After an hour half the village stands around it.", note: (n: string) => `Has a wooden duck in the race: ${n}.`,
};
const de: typeof en = {
  names: ["Admiral Quak", "Nasser Hintern", "Die Rache des Bäckers", "Splitter", "Lady Paddel", "Nummer Sieben", "Brotdieb", "Alte Zuverlässige", "Keine Gans", "Linksabbieger"],
  today: [(n, k) => `Heute ist Entenrennen! ${k} Holzenten liegen am Teich, und ${n} sieht schon jetzt nach Sieg aus.`, (n, k) => `Der Teich ist gefegt, ${k} Enten sind gewachst. Gewettet wird vor allem auf ${n}, obwohl die Ente etwas schief liegt.`],
  won: [(n, a, w) => `${n} gewinnt das Entenrennen! Alles eine Frage des Schnitzens, sagt ${a}. ${w ? `Richtige Wetten: ${w}.` : "Darauf hatte niemand gewettet."}`, (n, a) => `Um einen Schnabel: ${n} ist als erste Ente im Schilf. ${a} trägt sie auf einem Kissen nach Hause.`],
  away: ["Eine echte Ente schwimmt vorbei, und das ganze Feld folgt ihr ins Schilf. Die Jury berät sich; die Ente äußert sich nicht.", "Auf halber Strecke schwimmen die Enten vom Teich mit, übernehmen die Führung und biegen links ab. Die hölzernen biegen auch links ab.", "Eine Entenmutter mit neun Küken hat das Rennen übernommen. Es ist der geordnetste Start des Tages."],
  motion: (c) => ({ title: `Ein Netz für das Entenrennen kaufen, für ${c} Taler?`, yes: "Ja, lebende Enten auf die andere Seite", no: "Nein, das war das Beste daran", lage: "Die echten Enten sind mitgeschwommen und haben die Richtung geändert." }), motionYes: "Das Netz hängt. Die Enten sehen es sich genau an.", motionNo: "Die Enten dürfen weiter mitmachen.",
  walk: "geht zum Entenrennen", watch: ["brüllt ein Stück Holz an", "hat auf die falsche Ente gesetzt und weiß es", "pustet, obwohl das verboten ist", "erklärt die Strömung"], own: ["flüstert einer Holzente Anweisungen zu", "schaut weg und fragt, wie es steht", "schwört, die Ente habe gezwinkert"],
  parade: "Elf Enten gehen hintereinander über den Platz und haben Vorfahrt.", tub: "Jemand lässt zwei Holzenten in einem Waschzuber um die Wette schwimmen. Nach einer Stunde steht das halbe Dorf drumherum.", note: (n) => `Hat eine Holzente im Rennen: ${n}.`,
};
const pl: typeof en = {
  names: ["Admirał Kwak", "Mokry Kuper", "Zemsta Piekarza", "Drzazga", "Lady Płetwa", "Numer Siedem", "Złodziej Chleba", "Stara Pewna", "Nie Gęś", "Skręt w Lewo"],
  today: [(n, k) => `Dziś wyścig kaczek! Drewniane kaczki czekają nad stawem (${k}), a ${n} już teraz wygląda na zwycięstwo.`, (n, k) => `Staw zamieciony, kaczki nawoskowane (${k}). Najwięcej zakładów zbiera ${n}, choć trochę się przechyla.`],
  won: [(n, a, w) => `${n} wygrywa wyścig kaczek! Wszystko zależy od strugania, mówi ${a}. ${w ? `Trafione zakłady: ${w}.` : "Nikt na nią nie stawiał."}`, (n, a) => `O dziób: ${n} pierwsza w trzcinach. ${a} niesie kaczkę do domu na poduszce.`],
  away: ["Obok przepływa prawdziwa kaczka i cała stawka płynie za nią w trzciny. Sędziowie się naradzają; kaczka nie komentuje.", "W połowie drogi dołączają kaczki ze stawu, obejmują prowadzenie i skręcają w lewo. Drewniane też skręcają w lewo.", "Wyścig przejęła kacza mama z dziewiątką młodych. To najporządniejszy start dnia."],
  motion: (c) => ({ title: `Kupić siatkę na wyścig kaczek? Koszt w talarach: ${c}.`, yes: "Tak, żywe kaczki na drugą stronę", no: "Nie, to było najlepsze", lage: "Prawdziwe kaczki wzięły udział w wyścigu i zmieniły jego kierunek." }), motionYes: "Siatka wisi. Kaczki dokładnie ją oglądają.", motionNo: "Kaczki mogą dalej brać udział.",
  walk: "idzie na wyścig kaczek", watch: ["krzyczy na kawałek drewna", "ma zakład na złą kaczkę i o tym wie", "dmucha, choć to zabronione", "tłumaczy, jak działa prąd"], own: ["szepcze drewnianej kaczce wskazówki", "patrzy w bok i pyta, jak idzie", "przysięga, że kaczka mrugnęła"],
  parade: "Jedenaście kaczek przechodzi gęsiego przez plac i ma pierwszeństwo.", tub: "Ktoś puszcza w balii dwie drewniane kaczki na wyścigi. Po godzinie stoi dookoła pół wsi.", note: (n) => `Ma w wyścigu drewnianą kaczkę: ${n}.`,
};
export const T = tx({ en, de, pl });
