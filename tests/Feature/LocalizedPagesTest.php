<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LocalizedPagesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_the_chosen_language_wins_over_the_browsers(): void
    {
        $response = $this->withUnencryptedCookie('locale', 'zh-Hans')->get('/', ['Accept-Language' => 'fr'])
            ->assertOk()
            ->assertSee('<html lang="zh-Hans"', false)
            ->assertSee('登录以同步进度');

        $this->assertMatchesRegularExpression('/data-locale="zh-Hans"\s+aria-current="true"/', (string) $response->getContent());
    }

    public function test_the_browsers_language_is_the_default(): void
    {
        $this->get('/login', ['Accept-Language' => 'fr-CA'])
            ->assertOk()
            ->assertSee('<html lang="fr"', false)
            ->assertSee('Se connecter avec bherila ID');
    }

    public function test_a_page_that_is_not_translated_stays_english(): void
    {
        $this->withUnencryptedCookie('locale', 'es')->get('/privacy')
            ->assertOk()
            ->assertSee('<html lang="en"', false);
    }

    public function test_mandarin_quest_follows_the_chosen_language(): void
    {
        $this->withUnencryptedCookie('locale', 'zh-Hant')->get('/mandarin')
            ->assertOk()
            ->assertSee('<html lang="zh-Hant"', false)
            ->assertSee('<title>中文大冒險</title>', false);
    }

    public function test_a_flashed_sign_in_error_is_translated(): void
    {
        $this->withUnencryptedCookie('locale', 'es')
            ->withSession(['error' => 'Google sign-in did not complete. Try again.'])
            ->get('/login')
            ->assertSee('No se completó el inicio de sesión con Google.');
    }
}
