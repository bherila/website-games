<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ParkingPickupPageTest extends TestCase
{
    use RefreshDatabase;

    public function test_parking_pickup_page_is_publicly_accessible(): void
    {
        $response = $this->get('/parking-pickup');

        $response->assertOk()
            ->assertSee('parking-pickup-root')
            ->assertSee('game-shell')
            ->assertDontSee('id="navbar"', false);
    }
}
