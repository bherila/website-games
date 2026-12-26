<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * The interface languages. Keep in step with `resources/js/i18n/locale.ts`.
 */
final class Locales
{
    /** The player's choice: an `<html lang>` code, written by the page and shared across *.bherila.net. */
    public const COOKIE = 'locale';

    /** Each language's own name, by Laravel locale. English is the source text; the rest have a `resources/lang/*.json`. */
    public const NAMES = [
        'en' => 'English',
        'es' => 'Español',
        'fr' => 'Français',
        'zh_Hans' => '简体中文',
        'zh_Hant' => '繁體中文',
    ];

    /** The player's own choice, then the browser's languages in order, then English. */
    public static function forRequest(Request $request): string
    {
        $choice = $request->cookie(self::COOKIE);
        foreach ([is_string($choice) ? $choice : '', ...$request->getLanguages()] as $tag) {
            $locale = self::match($tag);
            if ($locale !== null) {
                return $locale;
            }
        }

        return 'en';
    }

    /**
     * The supported language for a language tag, or null when there is none. Chinese is matched by
     * script: Taiwan, Hong Kong and Macau read Traditional, everywhere else Simplified.
     * The browser half uses `matchLocale` from `bwh-ui/locale`, which has the same rules.
     */
    public static function match(string $tag): ?string
    {
        $subtags = preg_split('/[-_]/', strtolower($tag)) ?: [];
        $language = array_shift($subtags);
        if ($language === 'zh') {
            if (in_array('hans', $subtags, true)) {
                return 'zh_Hans';
            }

            return array_intersect($subtags, ['hant', 'tw', 'hk', 'mo']) !== [] ? 'zh_Hant' : 'zh_Hans';
        }

        return array_key_exists((string) $language, self::NAMES) ? $language : null;
    }

    /** The `<html lang>` code for a Laravel locale. */
    public static function htmlLang(string $locale): string
    {
        return str_replace('_', '-', $locale);
    }
}
