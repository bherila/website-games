<?php

namespace Tests\Unit;

use App\Support\Locales;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class LocalesTest extends TestCase
{
    /** @return array<string, array{string, ?string}> */
    public static function tags(): array
    {
        return [
            'exact' => ['fr', 'fr'],
            'region' => ['es-MX', 'es'],
            'unsupported' => ['da', null],
            'empty' => ['', null],
            'Chinese alone' => ['zh', 'zh_Hans'],
            'China' => ['zh-CN', 'zh_Hans'],
            'Singapore' => ['zh_SG', 'zh_Hans'],
            'Taiwan' => ['zh-TW', 'zh_Hant'],
            'Hong Kong' => ['zh_HK', 'zh_Hant'],
            'Traditional' => ['zh-Hant', 'zh_Hant'],
            'Traditional in Hong Kong' => ['zh-Hant-HK', 'zh_Hant'],
            'script over region' => ['zh-Hans-HK', 'zh_Hans'],
        ];
    }

    #[DataProvider('tags')]
    public function test_a_language_tag_matches_the_closest_language(string $tag, ?string $locale): void
    {
        $this->assertSame($locale, Locales::match($tag));
    }

    /** @return array<string, array{?string, string, string}> */
    public static function requests(): array
    {
        return [
            'the choice comes first' => ['zh-Hant', 'fr', 'zh_Hant'],
            'the first supported browser language' => [null, 'da, fr;q=0.8, es;q=0.5', 'fr'],
            'an unknown choice is ignored' => ['tlh', 'es-MX', 'es'],
            'English when nothing fits' => [null, 'da', 'en'],
        ];
    }

    #[DataProvider('requests')]
    public function test_a_request_gets_the_players_choice_then_the_browsers(?string $cookie, string $accept, string $locale): void
    {
        $request = Request::create('/', cookies: $cookie === null ? [] : [Locales::COOKIE => $cookie], server: ['HTTP_ACCEPT_LANGUAGE' => $accept]);

        $this->assertSame($locale, Locales::forRequest($request));
    }
}
