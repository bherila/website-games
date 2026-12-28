<?php

namespace Tests\Feature;

use Tests\TestCase;

class BingoPageTest extends TestCase
{
    public function test_the_hub_links_to_the_public_generator_and_its_printable_blank_card(): void
    {
        $this->withoutVite();

        $this->get('/')->assertOk()->assertSee('href="'.route('games.bingo').'"', false);
        $html = $this->get('/bingo')->assertOk()
            ->assertSee('Bingo card generator')
            ->assertSee('Your list stays in this browser.')
            ->assertSee('id="bingo-blank"', false)
            ->assertSee('id="bingo-form" hidden', false)
            ->getContent();

        $this->assertIsString($html);
        $this->assertSame(25, substr_count($html, '<td></td>'));
        $this->assertDoesNotMatchRegularExpression('/<(?:input|textarea)\b[^>]*\bname=/i', $html);
    }

    public function test_bingo_uses_the_players_language_without_javascript(): void
    {
        $this->withoutVite();
        $this->get('/bingo', ['Accept-Language' => 'zh-TW'])
            ->assertOk()
            ->assertSee('lang="zh-Hant"', false)
            ->assertSee('賓果卡產生器')
            ->assertSee('列印這張空白卡');
    }
}
