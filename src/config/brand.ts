/**
 * The game's name and taglines. Every screen, menu and page title reads from
 * here, so the name only ever changes in this one file.
 *
 * - "Kanchay" (کنچے) is the name most widely known across Urdu speakers.
 *   It is the usual Pakistani English spelling; "Kanche" is the common Indian one.
 * - "Bantay" (بنٹے) is the Punjabi name.
 * - "Marbles" is the international name, for app stores and search.
 */
export const BRAND = {
  title: 'Desi Kanchay',
  subtitle: 'Bantay / Marbles game',
  /** The name in Urdu, shown on the splash screen. */
  urdu: 'دیسی کنچے',
  /** Home-screen name when installed as an app (kept short so phones do not cut it off). */
  shortName: 'Desi Kanchay',
  /** Store and search description; lists every spelling people search for. */
  description:
    'Desi Kanchay (Kanche, Bantay) — the traditional Pakistani courtyard marbles game.',
} as const;
