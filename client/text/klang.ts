import { tx } from "../../shared/i18n.ts";
const en = { label: "Sound", on: "Turn the sound of the village on", off: "Turn the sound of the village off" };
const de: typeof en = { label: "Klang", on: "Klang des Dorfes einschalten", off: "Klang des Dorfes ausschalten" };
const pl: typeof en = { label: "Dźwięk", on: "Włącz dźwięki wioski", off: "Wyłącz dźwięki wioski" };
export const T = tx({ en, de, pl });
