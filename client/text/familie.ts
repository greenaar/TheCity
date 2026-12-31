import { tx } from "../../shared/i18n.ts";
import type { FamilyView, KinView } from "../../shared/protocol.ts";

const en = {
  rows: { grandparents: "Grandparents", parents: "Parents", siblings: "Siblings", partners: "Partner", children: "Children", grandchildren: "Grandchildren" } as Record<keyof FamilyView, string>,
  end: { dead: "deceased", left: "moved away" } as Record<NonNullable<KinView["end"]>, string>,
  rep: (v: number): string => `The family is ${v > 0.25 ? "held in high regard" : v > 0 ? "well thought of" : v > -0.25 ? "looked at with some doubt" : "in bad repute"}.`,
  none: "No relatives in the village.", noStory: "Nothing has been written down about this life yet.",
};
const de: typeof en = {
  rows: { grandparents: "Großeltern", parents: "Eltern", siblings: "Geschwister", partners: "Partner", children: "Kinder", grandchildren: "Enkel" },
  end: { dead: "verstorben", left: "fortgezogen" },
  rep: (v) => `Die Familie ${v > 0.25 ? "steht in hohem Ansehen" : v > 0 ? "ist gut angesehen" : v > -0.25 ? "wird mit etwas Zweifel betrachtet" : "hat einen schlechten Ruf"}.`,
  none: "Keine Verwandten im Dorf.", noStory: "Über dieses Leben ist noch nichts aufgeschrieben.",
};
const pl: typeof en = {
  rows: { grandparents: "Dziadkowie", parents: "Rodzice", siblings: "Rodzeństwo", partners: "Partnerstwo", children: "Dzieci", grandchildren: "Wnuki" },
  end: { dead: "nie żyje", left: "wyjazd ze wsi" },
  rep: (v) => `Rodzina ${v > 0.25 ? "cieszy się wielkim szacunkiem" : v > 0 ? "ma dobrą opinię" : v > -0.25 ? "budzi pewne wątpliwości" : "ma złą sławę"}.`,
  none: "Brak krewnych we wsi.", noStory: "O tym życiu nic jeszcze nie zapisano.",
};
export const T = tx({ en, de, pl });
