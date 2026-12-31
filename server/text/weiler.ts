// Texts of the hamlets and villages (server/weiler.ts), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  names: ["Oakham", "Brookend", "Fallowfield", "Larkstead", "Stonecroft", "Ashby", "Willowmere", "Highcombe", "Thornwick", "Meadowbrook", "Foxley", "Hazelton", "Birchover", "Ravensholt", "Applegarth", "Farthing Green"],
  founded: (n: string, houses: number, people: number) => `${houses} houses stand together out there now, ${people} people live in them. They have given their hamlet a name: ${n}.`,
  foundedMem: (n: string) => `Our hamlet has a name now: ${n}.`,
  building: { well: (n: string) => `Well of ${n}`, chapel: (n: string) => `Chapel of ${n}`, market: (n: string) => `Market of ${n}` },
  start: {
    well: (n: string) => `${n} is tired of hauling water: the neighbours begin to dig a well of their own.`,
    chapel: (n: string) => `The way to church is long. ${n} lays the foundation stone for a chapel.`,
    market: (n: string) => `${n} has its market right and puts up the first stalls.`,
  },
  done: {
    well: (n: string, _p: number) => `Clear water at last: ${n} draws from its own well. From now on people meet there in the evening.`,
    chapel: (n: string, _p: number) => `A small bell rings over ${n}: the chapel is finished, and the priest will ride out to it.`,
    market: (n: string, p: number) => `${n} holds its first market day. With ${p} inhabitants, a well, a chapel and a market, the hamlet has become a village.`,
  },
  doneMem: { well: (n: string) => `We dug the well of ${n} ourselves.`, chapel: (n: string) => `${n} has its own chapel now.`, market: (n: string) => `${n} is a real village now.` },
  buildWalk: { well: (n: string) => `goes to help dig the well of ${n}`, chapel: (n: string) => `goes to help build the chapel of ${n}`, market: (n: string) => `goes to put up stalls in ${n}` },
  buildDo: { well: "digs the well", chapel: "lays stones for the chapel", market: "nails market stalls together" },
  priestWalk: (n: string) => `rides out to the chapel of ${n}`, priestDo: (n: string) => `reads mass in the chapel of ${n}`,
  trader: (who: string, n: string) => `${who} opens a stall at the market of ${n}.`,
  motion: (n: string, people: number) => ({ title: `Shall ${n} get the right to hold a market?`, yes: "grant the market right", no: "keep the market by the plaza", lage: `${people} people live in ${n} and walk a long way for every purchase.` }),
  motionDone: (n: string, ok: boolean) => ok ? `${n} may hold its own market.` : `${n} has to do without a market for now.`,
  needHouses: (n: number) => `${n} houses`, needPeople: (n: number) => `${n} inhabitants`, needRight: "the council's market right", needGoods: "stone, boards and coins",
};
const de: typeof en = {
  names: ["Eichenweiler", "Bachend", "Brachfeld", "Lerchenau", "Steinhof", "Eschbach", "Weidenau", "Hochheim", "Dornbach", "Wiesental", "Fuchsried", "Haselbach", "Birkenau", "Rabenholz", "Apfelgarten", "Pfennigsgrün"],
  founded: (n, houses, people) => `${houses} Häuser stehen dort draußen nun beisammen, ${people} Menschen wohnen darin. Sie haben ihrem Weiler einen Namen gegeben: ${n}.`,
  foundedMem: (n) => `Unser Weiler hat jetzt einen Namen: ${n}.`,
  building: { well: (n) => `Brunnen von ${n}`, chapel: (n) => `Kapelle von ${n}`, market: (n) => `Markt von ${n}` },
  start: {
    well: (n) => `${n} hat das Wasserschleppen satt: Die Nachbarn beginnen, einen eigenen Brunnen zu graben.`,
    chapel: (n) => `Der Weg zur Kirche ist weit. ${n} legt den Grundstein für eine Kapelle.`,
    market: (n) => `${n} hat das Marktrecht und stellt die ersten Stände auf.`,
  },
  done: {
    well: (n) => `Endlich klares Wasser: ${n} schöpft aus dem eigenen Brunnen. Abends trifft man sich nun dort.`,
    chapel: (n) => `Eine kleine Glocke läutet über ${n}: Die Kapelle ist fertig, und der Priester wird hinausreiten.`,
    market: (n, p) => `${n} hält seinen ersten Markttag. Mit ${p} Einwohnern, Brunnen, Kapelle und Markt ist aus dem Weiler ein Dorf geworden.`,
  },
  doneMem: { well: (n) => `Den Brunnen von ${n} haben wir selbst gegraben.`, chapel: (n) => `${n} hat jetzt eine eigene Kapelle.`, market: (n) => `${n} ist jetzt ein richtiges Dorf.` },
  buildWalk: { well: (n) => `geht beim Brunnen von ${n} mitgraben`, chapel: (n) => `geht an der Kapelle von ${n} mitbauen`, market: (n) => `geht in ${n} Marktstände aufstellen` },
  buildDo: { well: "gräbt am Brunnen", chapel: "mauert an der Kapelle", market: "zimmert Marktstände" },
  priestWalk: (n) => `reitet hinaus zur Kapelle von ${n}`, priestDo: (n) => `liest die Messe in der Kapelle von ${n}`,
  trader: (who, n) => `${who} eröffnet einen Stand auf dem Markt von ${n}.`,
  motion: (n, people) => ({ title: `Soll ${n} das Marktrecht bekommen?`, yes: "das Marktrecht gewähren", no: "der Markt bleibt am Dorfplatz", lage: `${people} Menschen wohnen in ${n} und gehen für jeden Einkauf weit.` }),
  motionDone: (n, ok) => ok ? `${n} darf einen eigenen Markt halten.` : `${n} muss vorerst ohne Markt auskommen.`,
  needHouses: (n) => `${n} Häuser`, needPeople: (n) => `${n} Einwohner`, needRight: "das Marktrecht des Rates", needGoods: "Stein, Bretter und Taler",
};
const pl: typeof en = {
  names: ["Dąbrówka", "Zarzecze", "Ugorek", "Skowronki", "Kamionka", "Jesionka", "Wierzbowa", "Wysoka", "Cierniówka", "Podlesie", "Lisia Góra", "Leszczynka", "Brzezinka", "Krucze", "Jabłonka", "Groszówka"],
  founded: (n, houses, people) => `Stoi tam już razem kilka domów (${houses}), a mieszkańców jest ${people}. Nadali swojemu przysiółkowi nazwę: ${n}.`,
  foundedMem: (n) => `Nasz przysiółek ma już nazwę: ${n}.`,
  building: { well: (n) => `Studnia (${n})`, chapel: (n) => `Kaplica (${n})`, market: (n) => `Targ (${n})` },
  start: {
    well: (n) => `Przysiółek ${n} ma dość noszenia wody: sąsiedzi zaczynają kopać własną studnię.`,
    chapel: (n) => `Droga do kościoła jest daleka. Przysiółek ${n} kładzie kamień węgielny pod kaplicę.`,
    market: (n) => `Przysiółek ${n} ma prawo targu i stawia pierwsze stragany.`,
  },
  done: {
    well: (n) => `Nareszcie czysta woda: przysiółek ${n} czerpie z własnej studni. Odtąd wieczorami tam się spotykają.`,
    chapel: (n) => `Nad przysiółkiem ${n} dzwoni mały dzwon: kaplica gotowa, a ksiądz będzie tam dojeżdżał.`,
    market: (n, p) => `${n}: pierwszy dzień targowy. Mieszkańców jest ${p}, są studnia, kaplica i targ, więc przysiółek stał się wsią.`,
  },
  doneMem: { well: (n) => `Studnia (${n}) to nasze własne dzieło.`, chapel: (n) => `Mamy własną kaplicę: ${n}.`, market: (n) => `${n} to teraz prawdziwa wieś.` },
  buildWalk: { well: (n) => `idzie pomóc przy kopaniu studni (${n})`, chapel: (n) => `idzie pomóc przy budowie kaplicy (${n})`, market: (n) => `idzie stawiać stragany (${n})` },
  buildDo: { well: "kopie studnię", chapel: "muruje kaplicę", market: "zbija stragany" },
  priestWalk: (n) => `jedzie do kaplicy (${n})`, priestDo: (n) => `odprawia mszę w kaplicy (${n})`,
  trader: (who, n) => `${who} otwiera stragan na targu (${n}).`,
  motion: (n, people) => ({ title: `Czy ${n} ma dostać prawo targu?`, yes: "nadać prawo targu", no: "targ zostaje przy placu", lage: `Mieszkańców jest tam ${people}, a po każdy zakup mają daleko.` }),
  motionDone: (n, ok) => ok ? `${n} może mieć własny targ.` : `${n} na razie musi obyć się bez targu.`,
  needHouses: (n) => `domy: ${n}`, needPeople: (n) => `mieszkańcy: ${n}`, needRight: "prawo targu od rady", needGoods: "kamień, deski i talary",
};
export const T = tx({ en, de, pl });
