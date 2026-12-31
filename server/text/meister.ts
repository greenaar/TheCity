// Texts about pots, renowned makers and commissions (server/meister.ts), per language.
import { tx } from "../../shared/i18n.ts";
type S = Record<string, string>; type L = Record<string, string[]>;
const en = {
  potter: (n: string): string => `${n} sits down at the wheel and wants to learn the craft.`,
  clayWalk: "goes to the river for clay", clayDo: "digs potter's clay", walk: "goes to the pottery", work: ["turns jugs on the wheel", "fires the kiln", "kneads clay", "sets pots out to dry"], paint: "scratches patterns into the bowls",
  product: { smith: "ironwork", weaver: "cloth", carpenter: "joinery", potter: "pots", tanner: "leather", glassmaker: "glass" } as S,
  pieces: { smith: ["a wrought-iron gate", "a set of door hinges", "a church lamp"], weaver: ["a wedding cloth", "a banner for the town hall", "twelve napkins"], carpenter: ["a carved chest", "a cradle", "a lectern"], potter: ["a set of patterned jugs", "a tiled stove", "a baptismal bowl"], tanner: ["a saddle", "a book cover", "a pair of riding boots"], glassmaker: ["a coloured window", "six goblets", "a lantern"] } as L,
  known: (n: string, p: string): string => `People in the village ask for ${p} by ${n} and would rather wait than take anything else.`,
  famed: (n: string, p: string): string => `Even beyond the hills they know the name: ${p} by ${n} are passed on from hand to hand.`, famedMem: "They know my name even in other towns.",
  order: (t: string, n: string, p: string): string => `A messenger from ${t} asks for ${n} by name: the town wants ${p}, and nobody else will do.`,
  delivered: (n: string, p: string, t: string, c: number): string => `${n} has finished ${p} for ${t}. The town pays ${c} coins and sends its compliments.`, orderMem: (t: string): string => `${t} asked for my work by name.`,
  cancelled: (t: string, n: string): string => `The order from ${t} comes to nothing: ${n} can no longer do it.`,
  noteKnown: (p: string): string => `Known in the village for good ${p}`, noteFamed: (p: string): string => `Famous beyond the village for ${p}`, noteOrder: (p: string, t: string): string => `Is working on ${p} for ${t}`,
};
const de: typeof en = {
  potter: (n) => `${n} setzt sich an die Scheibe und will das Handwerk lernen.`,
  clayWalk: "geht zum Fluss, um Ton zu holen", clayDo: "sticht Töpferton", walk: "geht in die Töpferei", work: ["dreht Krüge auf der Scheibe", "heizt den Brennofen", "knetet Ton", "stellt Töpfe zum Trocknen auf"], paint: "ritzt Muster in die Schalen",
  product: { smith: "Schmiedearbeit", weaver: "Tuch", carpenter: "Tischlerarbeit", potter: "Töpferware", tanner: "Leder", glassmaker: "Glas" },
  pieces: { smith: ["ein schmiedeeisernes Tor", "einen Satz Türbeschläge", "eine Kirchenlampe"], weaver: ["ein Hochzeitstuch", "ein Banner für das Rathaus", "zwölf Mundtücher"], carpenter: ["eine geschnitzte Truhe", "eine Wiege", "ein Lesepult"], potter: ["einen Satz gemusterter Krüge", "einen Kachelofen", "eine Taufschale"], tanner: ["einen Sattel", "einen Bucheinband", "ein Paar Reitstiefel"], glassmaker: ["ein buntes Fenster", "sechs Kelche", "eine Laterne"] },
  known: (n, p) => `Im Dorf fragt man nach ${p} von ${n} und wartet lieber, als etwas anderes zu nehmen.`,
  famed: (n, p) => `Sogar hinter den Hügeln kennt man den Namen: ${p} von ${n} geht dort von Hand zu Hand.`, famedMem: "Meinen Namen kennt man sogar in anderen Städten.",
  order: (t, n, p) => `Ein Bote aus ${t} fragt namentlich nach ${n}: Die Stadt möchte ${p}, und von niemand anderem.`,
  delivered: (n, p, t, c) => `${n} hat ${p} für ${t} fertiggestellt. Die Stadt zahlt ${c} Taler und lässt grüßen.`, orderMem: (t) => `${t} hat namentlich nach meiner Arbeit gefragt.`,
  cancelled: (t, n) => `Aus dem Auftrag aus ${t} wird nichts: ${n} kann ihn nicht mehr ausführen.`,
  noteKnown: (p) => `Im Dorf bekannt für gute Arbeit: ${p}`, noteFamed: (p) => `Weit über das Dorf hinaus berühmt für ${p}`, noteOrder: (p, t) => `Fertigt gerade ${p} für ${t}`,
};
const pl: typeof en = {
  potter: (n) => `${n} siada do koła i chce się uczyć rzemiosła.`,
  clayWalk: "idzie nad rzekę po glinę", clayDo: "kopie glinę garncarską", walk: "idzie do garncarni", work: ["toczy dzbany na kole", "pali w piecu", "ugniata glinę", "ustawia garnki do suszenia"], paint: "ryje wzory na misach",
  product: { smith: "wyroby kowalskie", weaver: "tkaniny", carpenter: "wyroby stolarskie", potter: "garnki", tanner: "skóry", glassmaker: "szkło" },
  pieces: { smith: ["kuta brama", "komplet okuć do drzwi", "lampa kościelna"], weaver: ["tkanina weselna", "chorągiew na ratusz", "dwanaście serwet"], carpenter: ["rzeźbiona skrzynia", "kołyska", "pulpit do czytania"], potter: ["komplet wzorzystych dzbanów", "piec kaflowy", "misa chrzcielna"], tanner: ["siodło", "oprawa księgi", "para butów do jazdy konnej"], glassmaker: ["barwne okno", "sześć kielichów", "latarnia"] },
  known: (n, p) => `We wsi wszyscy pytają o ${p}, które robi ${n}, i wolą poczekać, niż wziąć coś innego.`,
  famed: (n, p) => `Nawet za wzgórzami znają to imię: ${n}. Tamtejsze ${p} przechodzą z rąk do rąk.`, famedMem: "Moje imię znają nawet w innych miastach.",
  order: (t, n, p) => `Posłaniec z miasta ${t} pyta o konkretną osobę: ${n}. Zamówienie: ${p}, i nikt inny się nie nada.`,
  delivered: (n, p, t, c) => `Gotowe zamówienie dla miasta ${t}: ${p}. Wykonanie: ${n}. Miasto płaci ${c} talarów i przesyła pozdrowienia.`, orderMem: (t) => `Miasto ${t} poprosiło właśnie o moją pracę.`,
  cancelled: (t, n) => `Zamówienie z miasta ${t} przepada: ${n} nie może go już wykonać.`,
  noteKnown: (p) => `We wsi cenione: ${p}`, noteFamed: (p) => `Sława daleko poza wsią: ${p}`, noteOrder: (p, t) => `Pracuje nad zamówieniem dla miasta ${t}: ${p}`,
};
export const T = tx({ en, de, pl });
