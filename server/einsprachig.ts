// [Performance] The browser gets the texts of one language only. A world has exactly one language (shared/i18n.ts), but every text module holds all three;
// this plugin for Bun.build turns `tx({ en, de, pl })` into the table of that language, and the bundler then drops the other two.
import type { BunPlugin } from "bun";
import type { Lang } from "../shared/lang.ts";

export const oneLanguage = (lang: Lang): BunPlugin => ({
  name: "one-language",
  setup(build) {
    build.onLoad({ filter: /[\\/]client[\\/]text[\\/][^\\/]+\.ts$/ }, async ({ path }) => ({ loader: "ts", contents: (await Bun.file(path).text()).replace(/\btx\(\{ en, de, pl \}\)/g, lang) }));
  },
});
