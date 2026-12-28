<?php

namespace Tests\Feature;

use Tests\TestCase;

class KlondikeGamePageTest extends TestCase
{
    public function test_the_page_is_public_and_follows_the_players_language(): void
    {
        $this->get('/klondike')->assertOk()
            ->assertSee('klondike-root')
            ->assertSee('<title>Klondike Solitaire</title>', false);

        $this->withUnencryptedCookie('locale', 'es')->get('/klondike')->assertOk()
            ->assertSee('<title>Solitario Klondike</title>', false);
    }
}
