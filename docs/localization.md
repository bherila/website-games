# Languages

The site is in English, Spanish (`es`), French (`fr`), Simplified Chinese (`zh-Hans`) and
Traditional Chinese (`zh-Hant`). Part of the point is language practice: a player learning
Mandarin can put the whole site in Chinese.

## How a page gets its language

1. The player's own choice, from the language menu on the home page. It is a `locale` cookie
   holding an `<html lang>` code, shared across `*.bherila.net` like `theme`, so sibling sites
   follow it too. Page script writes it, so Laravel doesn't encrypt it.
2. The browser's languages, in order.
3. English.

`App\Http\Middleware\SetLocale` (route middleware `locale`) applies this and sets `<html lang>`.
Only translated pages use it: any other page stays in English and says so, because a screen
reader picks its voice from `<html lang>`. Game code reads the language with `currentLocale()`.

The list of languages, their names and the matching rules (`zh-TW` reads Traditional) are the ones
the BWH sites share, from `bwh-ui/locale`. Laravel's half is `App\Support\Locales`; `LocalesTest`
covers the same cases.

The service worker keeps one copy of each page. Changing the language refreshes the copies, and
a script in the layout corrects `<html lang>` on a copy made before the change. Offline, that
gives the game its text in the new language, but text from Blade stays in the old one until the
next visit online. So visible Blade text on a stored page has its own `lang`.

## Text

The English sentence is the key, in both halves. A missing translation shows English.

- **Games:** `t`, `tn` and `msg` from `@/i18n/translate`, with a `lang/<language>.json` in the
  game's folder. Shared parts and `components/` use `games/_shared/lang/`.
- **Blade and flashed messages:** `__()` with `resources/lang/<locale>.json` (`zh_Hans`, `zh_Hant`).
  Not a top-level `lang/`: the deploy doesn't upload one.

```tsx
t('Undo')
t('Start a new :size game?', { size: '5×5' })   // numbers get the language's own format
tn(':count star|:count stars', stars)           // Chinese has one form and no "|"
const TITLE = msg('Plate Escape')               // marks text defined away from where t() shows it
```

- Never call `t` or `tn` while a module loads: the translations arrive just before the first render.
- Translate whole sentences. Never join translated pieces, since word order differs.
- Use `formatNumber` instead of `toLocaleString`, which follows the browser rather than the page.
- A sentence with an element in it, such as a link: `tRich('Sign in at :link.', { link: <a …/> })`
  from `@/i18n/rich`.
- Text a game *teaches* is content, not interface. Don't put it through `t`; give it its own `lang`.
  The completeness test skips anything inside `lang="en"`, which also suits test-only tools.

## Mandarin Quest

The buttons and instructions follow the language; the course (story, questions, answers and word
meanings) stays in English. The questions ask what the Chinese means, so a Chinese interface must
never turn the meanings into Chinese too. Course text is wrapped in `CourseText` or `lang="en"`.

## Translating a game

1. Put its text through `t`, `tn` or `msg`, including `aria-label`s and text from the engine.
2. Add `lang/es.json`, `fr.json`, `zh-Hans.json` and `zh-Hant.json`, and pass
   `` (locale) => import(`./lang/${locale}.json`) `` as the last argument of `mountPersistedGame`.
3. Put the page title in `__()` and add the `locale` middleware to its route. Add the
   route to `TRANSLATED_GAMES` in `tests/e2e/site-accessibility.spec.ts`.
4. Run `pnpm exec jest tests-ts/translations.test.ts`. It lists missing and unused sentences,
   placeholders that don't match, and visible text that skips translation.
5. Play it in the longest language (French) and in Chinese on a phone-sized screen.

## Wording

Informal address (`tú`, `tu`, `你`). Traditional Chinese uses Taiwan's vocabulary (螢幕, 儲存,
帳號), not converted Simplified. Game names stay in English in Spanish and French, and have a
Chinese name in Chinese.

The translations were written by an AI model and have not been checked by fluent readers.
