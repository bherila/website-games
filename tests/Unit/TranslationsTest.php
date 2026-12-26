<?php

namespace Tests\Unit;

use App\Support\Locales;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** The Blade text in `resources/lang/*.json`; `tests-ts/translations.test.ts` covers the games' own text. */
class TranslationsTest extends TestCase
{
    private const ROOT = __DIR__.'/../../';

    /** Shown with `__(session(...))` on a translated page, so the text is found in these files instead. */
    private const FLASHED = ['app/Http/Controllers/GoogleLoginController.php', 'app/Services/Account/GoogleSignInRefused.php'];

    /** @return list<array{string}> */
    public static function translatedLocales(): array
    {
        return array_map(fn (string $locale): array => [$locale], array_values(array_diff(array_keys(Locales::NAMES), ['en'])));
    }

    #[DataProvider('translatedLocales')]
    public function test_every_sentence_is_translated(string $locale): void
    {
        $messages = json_decode((string) file_get_contents(self::ROOT."resources/lang/{$locale}.json"), true, flags: JSON_THROW_ON_ERROR);

        $views = '';
        foreach (['games/index', 'login', 'signing-out', 'partials/language-menu', 'partials/legal-links'] as $view) {
            $views .= file_get_contents(self::ROOT."resources/views/{$view}.blade.php");
        }
        preg_match_all("/__\\('((?:[^'\\\\]|\\\\.)+)'\\)/", $views, $used);
        $sentences = $used[1];
        foreach (self::FLASHED as $file) {
            preg_match_all("/(?:with\\('error', |new self\\()'([^']+)'/", (string) file_get_contents(self::ROOT.$file), $flashed);
            $this->assertNotEmpty($flashed[1], $file);
            array_push($sentences, ...$flashed[1]);
        }

        $this->assertNotEmpty($used[1]);
        $this->assertSame([], array_values(array_diff($sentences, array_keys($messages))), 'Sentences missing a translation');
        $this->assertNotContains('', array_map(trim(...), $messages));
    }

    public function test_every_language_has_the_same_sentences(): void
    {
        $keys = array_map(
            fn (array $locale): array => array_keys(json_decode((string) file_get_contents(self::ROOT."resources/lang/{$locale[0]}.json"), true, flags: JSON_THROW_ON_ERROR)),
            self::translatedLocales(),
        );

        $this->assertCount(1, array_unique($keys, SORT_REGULAR));
    }
}
