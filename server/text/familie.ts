// Texts of the life story (server/familie.ts), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  date: (y: number, d: number): string => `Year ${y}, day ${d}`,
  before: (n: number): string => n <= 1 ? "Born shortly before the village chronicle begins." : `Born about ${n} years before the village chronicle begins.`,
  end: (left: boolean, cause: string): string => left ? `Left the village (${cause}).` : `Died (${cause}).`,
};
const de: typeof en = {
  date: (y, d) => `Jahr ${y}, Tag ${d}`,
  before: (n) => n <= 1 ? "Geboren kurz bevor die Dorfchronik beginnt." : `Geboren etwa ${n} Jahre bevor die Dorfchronik beginnt.`,
  end: (left, cause) => left ? `Hat das Dorf verlassen (${cause}).` : `Gestorben (${cause}).`,
};
const pl: typeof en = {
  date: (y, d) => `Rok ${y}, dzień ${d}`,
  before: (n) => n <= 1 ? "Narodziny tuż przed początkiem kroniki wsi." : `Narodziny przed początkiem kroniki wsi (lata: ${n}).`,
  end: (left, cause) => left ? `Odejście ze wsi (${cause}).` : `Śmierć (${cause}).`,
};
export const T = tx({ en, de, pl });
