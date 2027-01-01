// [Smaller download] The models of the buildings only a grown town has (names: arten.ts). Everything around them, building site, scaffold and flags: entw.ts.
import type { Building } from "../../../shared/protocol.ts";
import type { BCtx } from "./kinds.ts";
import { maschinenhaus } from "./stadt-akademie.ts";
import { bahnhof, gaswerk, theater } from "./stadt-bahnhof.ts";
import { dampfersteg, palmenhaus, redaktion } from "./stadt-dampfer.ts";
import { dom, hochschule } from "./stadt-geist.ts";
import { kloster } from "./stadt-gewerbe.ts";
import { telegrafenamt } from "./stadt-hotel.ts";
import { kaffeehaus } from "./stadt-kaffee.ts";
import { druckerei } from "./stadt-kueste.ts";
import { fernsprechamt, kino, remise } from "./stadt-neuzeit.ts";
import { detektei, rohrpost, skihuette } from "./stadt-rohr.ts";
import { schokofabrik, seilbahn } from "./stadt-schoko.ts";
import { flugfeld } from "./stadt-sommer.ts";
import { dynamo } from "./stadt-tiergarten.ts";
import { baggerhalle, hangbuehne, vermessung } from "./stadt-umbau.ts";
import { botanik } from "./stadt-verbund.ts";
import { riesenrad, stadtpark } from "./stadt-vergnuegen.ts";
import { irrgarten, springbrunnen, wasserturm } from "./stadt-wasserspiel.ts";
import { garage, sendehaus } from "./stadt-zuhause.ts";
import { glockengiesserei, papiermuehle, saline } from "./stadt-gewerke.ts";

export function buildTown(c: BCtx, b: Building, W: number, D: number) {
  switch (b.kind) {
    case "saline": saline(c, W, D); break; // [Salt works]
    case "papiermuehle": papiermuehle(c, W, D); break; // [Paper mill]
    case "glockengiesserei": glockengiesserei(c, W, D); break; // [Bell foundry]
    case "kloster": kloster(c, W, D); break; // [Monastery]
    case "druckerei": druckerei(c, W, D); break; // [Printing]
    case "dom": dom(c, W, D); break; // [Great works]
    case "hochschule": hochschule(c, W, D); break; // [School of thought]
    case "kaffeehaus": kaffeehaus(c, W, D); break; // [Coffee]
    case "maschinenhaus": maschinenhaus(c, W, D); if ((b.ausbau ?? 1) > 1) dynamo(c, W, D); break; // [Electric light]
    case "bahnhof": bahnhof(c, W, D); break;
    case "gaswerk": gaswerk(c, W, D); break;
    case "theater": theater(c, W, D); break;
    case "telegrafenamt": telegrafenamt(c, W, D); break;
    case "fernsprechamt": fernsprechamt(c, W, D); break; // [Telephone]
    case "kino": kino(c, W, D); break; // [Moving pictures]
    case "remise": remise(c, W, D); break; // [Tram]
    case "sendehaus": sendehaus(c, W, D); break; // [Radio]
    case "garage": garage(c, W, D); break; // [Motor car]
    case "flugfeld": flugfeld(c, W, D); break; // [Flying machine]
    case "stadtpark": stadtpark(c, W, D); break; // [Town park]
    case "riesenrad": riesenrad(c, W, D); break; // [Ferris wheel]
    case "seilbahn": seilbahn(c, W, D); break; // [Cable car]
    case "palmenhaus": palmenhaus(c, W, D); break; // [Palm house]
    case "redaktion": redaktion(c, W, D); break; // [Newspaper office]
    case "dampfersteg": dampfersteg(c, W, D); break; // [Paddle steamer]
    case "detektei": detektei(c, W, D); break; // [Detective]
    case "skihuette": skihuette(c, W, D); break; // [Ski hill]
    case "botanik": botanik(c, W, D); break; // [Country]
    case "vermessung": vermessung(c, W, D); break; // [Surveyor]
    case "hangbuehne": hangbuehne(c, W, D); break; // [Hillside stage]
    case "baggerhalle": baggerhalle(c, W, D); break; // [Steam shovel]
    case "rohrpost": rohrpost(c, W, D); break; // [Tube mail]
    case "schokofabrik": schokofabrik(c, W, D); break; // [Chocolate factory]
    case "wasserturm": wasserturm(c, W, D); break; // [Water tower]
    case "springbrunnen": springbrunnen(c, W, D); break; // [Sculptor and fountain]
    case "irrgarten": irrgarten(c, W, D); break; // [Hedge maze]
  }
}
