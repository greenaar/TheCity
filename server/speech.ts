// Names and template-based speech (fallback when no dialogue model is available).
// All wording lives in text/speech.ts, per language.
import type { Emotion, Season } from "../shared/protocol.ts";
import type { Rng } from "./rng.ts";
import { T } from "./text/speech.ts";

export const MALE = T.male;
export const FEMALE = T.female;
export const STRANGER_SURNAMES = T.strangerSurnames;
export const HOUSE_SURNAMES = T.houseSurnames;

export const SEASON_LABEL: Record<Season, string> = T.season;

export type Topic =
  | "greeting" | "weather" | "work" | "food" | "faith" | "gossip" | "discovery"
  | "grief" | "feelings" | "stranger" | "festival" | "purse" | "fear" | "habit";

export interface SpeechCtx {
  listener: string;     // first name of the listener
  third?: string;       // a third person (gossip, a neighbour's habit, the partner)
  news?: string;        // short news text, or the habit phrase
  season: Season;
  job?: string;         // speaker's work, in the world's language
  romance?: boolean;    // talk about feelings for the partner
}

export type HabitKey = "church" | "nochurch" | "inn" | "solitary" | "river" | "dawn" | "coins" | "bolt";

/** the routine a villager is known for, if one stands out (small talk about neighbours) */
export function habitOf(a: { beliefs: Record<string, number>; info: { job: string; temperament: { sociability: number; curiosity: number; anxiety: number } } }): HabitKey | undefined {
  const g = a.beliefs.Glaube ?? 0, t = a.info.temperament, job = a.info.job;
  let best: HabitKey | undefined, v = 0; const c = (k: HabitKey, x: number) => { if (x > v) { v = x; best = k; } };
  c("church", g - 0.35); c("nochurch", -g - 0.35); c("inn", t.sociability - 0.65); c("solitary", 0.3 - t.sociability); c("river", t.curiosity - 0.65); c("bolt", t.anxiety - 0.65);
  if (job === "farmer" || job === "baker" || job === "woodcutter" || job === "miller") c("dawn", 0.2); else if (job === "merchant") c("coins", 0.2);
  return best;
}

type Tone = "pos" | "neg" | "angry" | "afraid";
export function toneOf(e: Emotion): Tone {
  switch (e) {
    case "joy": case "love": case "curious": case "calm": return "pos";
    case "sadness": case "grief": case "shame": return "neg";
    case "anger": return "angry";
    case "fear": return "afraid";
  }
}

export function speak(rng: Rng, topic: Topic, emotion: Emotion, ctx: SpeechCtx): string {
  const set: Partial<Record<Tone | "any" | "love", string[]>> = T.say[topic];
  const list = (ctx.romance ? set.love : undefined) ?? set.any ?? set[toneOf(emotion)] ?? set.pos ?? ["…"];
  return rng.pick(list)
    .replaceAll("{L}", ctx.listener)
    .replaceAll("{T}", ctx.third ?? T.fallbackThird)
    .replaceAll("{N}", ctx.news ?? T.fallbackNews)
    .replaceAll("{S}", SEASON_LABEL[ctx.season])
    .replaceAll("{J}", ctx.job ?? T.fallbackJob);
}

/** job label (masculine/neutral form); unknown jobs come back unchanged */
export const JOB_LABEL: Record<string, string> = T.job;

/** gendered job label where the language has one: "Heilerin", "Bäuerin", … */
export function jobLabel(job: string, sex: string): string {
  return (sex === "f" ? T.jobF[job] : T.jobM[job]) ?? JOB_LABEL[job] ?? job;
}

export const EMOTION_LABEL: Record<Emotion, string> = T.emotion;
