<?php

namespace Tests\Feature;

use App\Models\TowerSaveSlot;
use App\Models\User;
use BWH\Auth\OAuth\Impersonation\ImpersonationContext;
use BWH\Auth\OAuth\Impersonation\ImpersonationLaunch;
use BWH\Auth\OAuth\ProviderApplications;
use Illuminate\Auth\SessionGuard;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class OAuthLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Config::set('bherila-auth.oauth_client', [
            'provider' => 'bherila',
            'base_url' => 'https://identity.example.test',
            'client_id' => 'games-client',
            'client_secret' => 'games-secret',
            'redirect_uri' => 'http://localhost/oauth/callback',
            'scope' => 'identity:read',
            'authorize_path' => '/oauth/authorize',
            'token_path' => '/oauth/token',
            'identity_path' => '/api/oauth/user',
            // This application's own config does not restate `oauth_client`, so it inherits
            // the package's paths. This setUp *does* restate it, and `mergeConfigFrom` is a
            // shallow merge, so an omitted key here would be blank rather than inherited and
            // `endSessionUrl()` would abort 503.
            'end_session_path' => '/oauth/end-session',
        ]);
    }

    public function test_signing_out_without_an_html_preference_redirects_to_the_provider(): void
    {
        // Bound to the identity provider; an account without that binding signed in with Google.
        $user = User::factory()->create(['oauth_provider' => 'bherila', 'oauth_subject' => 'signing-out-subject']);

        // Ending only the local session leaves the provider still recognising this person,
        // so the next sign-in returns them with no prompt and the button reads as a no-op.
        $this->actingAs($user)
            ->post('/logout', [], ['Accept' => '*/*'])
            ->assertRedirect(
                'https://identity.example.test/oauth/end-session?client_id=games-client&post_logout_redirect_uri=http%3A%2F%2Flocalhost',
            );

        $this->assertGuest();
    }

    public function test_browser_sign_out_opens_the_provider_in_a_fresh_navigation_after_local_logout(): void
    {
        $user = User::factory()->create(['oauth_provider' => 'bherila', 'oauth_subject' => 'browser-subject']);
        $target = 'https://identity.example.test/oauth/end-session?client_id=games-client&post_logout_redirect_uri=http%3A%2F%2Flocalhost';

        $response = $this->actingAs($user)->withSession(['old' => true])
            ->post('/logout', ['redirect' => 'https://other.example.test'], ['Accept' => 'text/html,application/xhtml+xml,*/*;q=0.8'])
            ->assertOk()->assertViewIs('bherila-auth::signing-out')->assertSessionMissing('old')
            ->assertHeader('Referrer-Policy', 'no-referrer')
            ->assertSee('http-equiv="refresh" content="0;url='.e($target).'"', false)
            ->assertSee('href="'.e($target).'"', false)
            ->assertSeeText('Continue signing out')
            ->assertDontSee('other.example.test');
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        $this->assertGuest();
    }

    public function test_browser_sign_out_redirects_locally_for_google_but_navigates_separately_to_stop_impersonation(): void
    {
        $headers = ['Accept' => 'text/html'];
        $user = User::factory()->create(['oauth_subject' => null]);
        $this->actingAs($user)->post('/logout', [], $headers)->assertRedirect('/');

        $target = 'https://identity.example.test/oauth/end-session?client_id=games-client&'.ImpersonationLaunch::PARAMETER.'=view-session';
        $this->actingAs($user)->withSession([ImpersonationContext::SESSION_KEY => [
            'user' => (string) $user->getKey(), 'subject' => 'viewed', 'actor_subject' => 'operator',
            'actor_name' => 'Operator', 'id' => 'view-session', 'reason' => 'Support',
            'expires_at' => now()->addMinutes(5)->getTimestamp(), 'checked_at' => now()->getTimestamp(),
        ]])->post('/logout', [], $headers)
            ->assertOk()->assertHeaderMissing('Location')
            ->assertSee('content="0;url='.e($target).'"', false)
            ->assertSee('href="'.e($target).'"', false)
            ->assertSeeText('Stop viewing as')
            ->assertDontSee('post_logout_redirect_uri');
        $this->assertGuest();
    }

    public function test_inertia_logout_keeps_its_external_location_response(): void
    {
        $user = User::factory()->create(['oauth_provider' => 'bherila', 'oauth_subject' => 'inertia-subject']);
        $this->actingAs($user)->post('/logout', [], ['Accept' => 'text/html', 'X-Inertia' => 'true'])
            ->assertStatus(409)
            ->assertHeader('X-Inertia-Location', 'https://identity.example.test/oauth/end-session?client_id=games-client&post_logout_redirect_uri=http%3A%2F%2Flocalhost');
        $this->assertGuest();
    }

    public function test_signing_out_stays_local_when_no_provider_is_configured(): void
    {
        Config::set('bherila-auth.oauth_client.client_id', '');

        $user = User::factory()->create();

        // Handing off to a provider that was never configured aborts 503, which would make
        // signing out fail outright — worse than signing out only locally.
        $this->actingAs($user)->post('/logout')->assertRedirect('/');
        $this->assertGuest();
    }

    public function test_the_home_page_lists_the_applications_the_provider_reported(): void
    {
        $this->withoutVite();
        $user = User::factory()->create();

        $this->actingAs($user)
            ->withSession([ProviderApplications::SESSION_KEY => [
                ['key' => 'phr', 'name' => 'Health', 'url' => 'https://phr.example.test'],
            ]])
            ->get('/')
            ->assertOk()
            ->assertSee('https://phr.example.test')
            ->assertSee('Health');
    }

    public function test_an_anonymous_visitor_is_told_nothing_about_the_other_applications(): void
    {
        $this->withoutVite();

        // Which applications exist is not public: rendering the list to anyone who merely
        // loads the page would publish it.
        $this->withSession([ProviderApplications::SESSION_KEY => [
            ['key' => 'phr', 'name' => 'Health', 'url' => 'https://phr.example.test'],
        ]])
            ->get('/')
            ->assertOk()
            ->assertDontSee('https://phr.example.test');
    }

    public function test_home_page_has_an_explicit_sign_in_link(): void
    {
        $this->withoutVite();

        $this->get('/')
            ->assertOk()
            ->assertSee('Sign in')
            ->assertSee(route('login'));
        // The sign-in page offers the identity provider (and Google when configured).
        $this->get('/login')->assertOk()->assertSee(route('oauth.redirect'));
    }

    public function test_account_switch_and_logout_follow_the_chosen_language(): void
    {
        $this->withoutVite();
        $this->withUnencryptedCookie('locale', 'fr')->get('/login')->assertSeeText('Utiliser un autre compte');

        $user = User::factory()->create(['oauth_subject' => 'localised-account']);
        $this->actingAs($user)->post('/logout', [], ['Accept' => 'text/html'])
            ->assertOk()->assertSee('<html lang="fr"', false)->assertSeeText('Poursuivre la déconnexion');
    }

    public function test_a_guest_can_end_a_remembered_provider_session_and_return_to_the_game(): void
    {
        $this->withoutVite();

        // Only the fixed sign-in entry point crosses origins. The game stays in this session.
        $endSession = 'https://identity.example.test/oauth/end-session?client_id=games-client&post_logout_redirect_uri='
            .urlencode(route('oauth.redirect'));
        $this->get('/login?next=/mandarin')
            ->assertOk()
            ->assertSeeText('Use another account')
            ->assertSee('href="'.e($endSession).'"', false)
            ->assertSessionHas('url.intended', url('/mandarin'))
            ->assertSessionMissing('oauth.login.state');

        $this->get('/oauth/redirect')
            ->assertRedirect()
            ->assertSessionHas('oauth.login.state')
            ->assertSessionHas('oauth.login.code_verifier')
            ->assertSessionHas('url.intended', url('/mandarin'));
    }

    public function test_switching_accounts_is_only_offered_to_guests_with_a_configured_provider(): void
    {
        $this->withoutVite();
        $this->actingAs(User::factory()->create())->get('/login')
            ->assertOk()->assertDontSee('Use another account')->assertDontSee('/oauth/end-session');

        Auth::logout();
        Config::set('bherila-auth.oauth_client.client_id', '');
        $this->get('/login')
            ->assertOk()->assertDontSee('Use another account')->assertDontSee('/oauth/end-session');
    }

    public function test_authenticated_home_page_has_an_explicit_sign_out_form(): void
    {
        $this->withoutVite();
        $user = User::factory()->create(['name' => 'Signed In Player']);

        $this->actingAs($user)
            ->get('/')
            ->assertOk()
            ->assertSee('"authenticated":true', false)
            ->assertSee('Sign out')
            ->assertSee((string) json_encode(route('logout')), false);
    }

    public function test_sign_in_click_starts_authorization_code_flow_with_pkce(): void
    {
        $response = $this->get('/oauth/redirect');

        $response->assertRedirect();
        $location = $response->headers->get('Location');
        $this->assertIsString($location);
        $this->assertStringStartsWith('https://identity.example.test/oauth/authorize?', $location);
        parse_str((string) parse_url($location, PHP_URL_QUERY), $query);

        $this->assertSame('code', $query['response_type'] ?? null);
        $this->assertSame('S256', $query['code_challenge_method'] ?? null);
        $this->assertSame('identity:read', $query['scope'] ?? null);
        $this->assertArrayNotHasKey('prompt', $query);
        $this->assertSame(session('oauth.login.state'), $query['state'] ?? null);
        $this->assertNotSame('', session('oauth.login.code_verifier'));
    }

    public function test_callback_resolves_by_subject_and_refreshes_provider_profile(): void
    {
        $user = User::factory()->create([
            'name' => 'Old Name',
            'email' => 'old-address@example.test',
            // Unconfirmed, so the provider's address still applies.
            'email_verified_at' => null,
        ]);
        $user->forceFill([
            'oauth_provider' => 'bherila',
            'oauth_subject' => 'provider-subject-42',
        ])->save();

        $this->fakeProvider('provider-subject-42', 'Updated Name', 'updated-address@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $this->assertAuthenticatedAs($user);
        $this->assertDatabaseHas('users', [
            'id' => $user->getKey(),
            'oauth_provider' => 'bherila',
            'oauth_subject' => 'provider-subject-42',
            'name' => 'Updated Name',
            'email' => 'updated-address@example.test',
        ]);
    }

    public function test_first_login_creates_a_subject_bound_account(): void
    {
        $this->fakeProvider('new-provider-subject', 'New Account', 'new-account@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $newUser = User::query()
            ->where('oauth_provider', 'bherila')
            ->where('oauth_subject', 'new-provider-subject')
            ->sole();

        $this->assertAuthenticatedAs($newUser);
        $this->assertNull($newUser->email_verified_at);
    }

    public function test_sign_in_survives_an_expired_session_and_renews_the_remember_cookie(): void
    {
        $this->freezeTime();
        Config::set('session.secure', true);
        $this->fakeProvider('remembered-player', 'Player', 'player@example.test');

        $response = $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $guard = Auth::guard();
        $this->assertInstanceOf(SessionGuard::class, $guard);
        $name = $guard->getRecallerName();
        $cookie = $response->getCookie($name);
        $this->assertNotNull($cookie);
        $this->assertSame(now()->addDays(365)->getTimestamp(), $cookie->getExpiresTime());
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertTrue($cookie->isSecure());
        $this->assertSame('lax', $cookie->getSameSite());
        $this->assertEmpty($cookie->getDomain());
        $this->assertNotSame($cookie->getValue(), $response->getCookie($name, false)?->getValue());
        $user = User::query()->where('oauth_subject', 'remembered-player')->sole();

        // Model a returning browser with only its remember cookie: no surviving server
        // session and no in-memory guard or queued cookies from the previous request.
        $this->travel(30)->days();
        $this->forgetBrowserSession();
        $restored = $this->withCookie($name, $cookie->getValue())
            ->get('/api/games/data', ['Accept' => 'application/json'])
            ->assertOk()
            ->assertCookie($name, $cookie->getValue());

        $this->assertAuthenticatedAs($user);
        $this->assertTrue(Auth::viaRemember());
        $this->assertSame(now()->addDays(365)->getTimestamp(), $restored->getCookie($name)?->getExpiresTime());
    }

    public function test_active_visits_extend_remembering_without_rotating_the_session_or_csrf_token(): void
    {
        $this->freezeTime();
        $this->fakeProvider('active-player', 'Player', 'player@example.test');
        $response = $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code');
        $guard = Auth::guard();
        $this->assertInstanceOf(SessionGuard::class, $guard);
        $name = $guard->getRecallerName();
        $cookie = $response->getCookie($name);
        $this->assertNotNull($cookie);
        $sessionId = session()->getId();
        $csrfToken = csrf_token();
        $this->clearQueuedCookies();
        Auth::forgetGuards();
        $this->travel(1)->minutes();

        $renewed = $this->withCookies([
            $name => $cookie->getValue(),
            config('session.cookie') => $sessionId,
        ])->get('/api/games/data', ['Accept' => 'application/json'])
            ->assertOk()
            ->assertCookie($name, $cookie->getValue());

        $this->assertFalse(Auth::viaRemember());
        $this->assertSame($sessionId, session()->getId());
        $this->assertSame($csrfToken, csrf_token());
        $this->assertSame(now()->addDays(365)->getTimestamp(), $renewed->getCookie($name)?->getExpiresTime());
    }

    public function test_sign_out_expires_the_remember_cookie_and_rejects_replaying_it(): void
    {
        $this->fakeProvider('signing-out-player', 'Player', 'player@example.test');
        $response = $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code');
        $guard = Auth::guard();
        $this->assertInstanceOf(SessionGuard::class, $guard);
        $name = $guard->getRecallerName();
        $cookie = $response->getCookie($name);
        $this->assertNotNull($cookie);
        $user = User::query()->where('oauth_subject', 'signing-out-player')->sole();
        $token = $user->getRememberToken();
        $this->forgetBrowserSession();

        $this->withCookie($name, $cookie->getValue())
            ->post('/logout')
            ->assertOk()->assertSeeText('Continue signing out')
            ->assertCookieExpired($name);
        $this->assertGuest();
        $this->assertNotSame($token, $user->fresh()?->getRememberToken());

        $this->forgetBrowserSession();
        $this->get('/api/games/data', ['Accept' => 'application/json'])
            ->assertUnauthorized()
            ->assertCookieMissing($name);
        $this->assertGuest();
    }

    public function test_anonymous_requests_do_not_receive_a_remember_cookie(): void
    {
        $this->withoutVite();
        $guard = Auth::guard();
        $this->assertInstanceOf(SessionGuard::class, $guard);
        $name = $guard->getRecallerName();

        $this->get('/')->assertOk()->assertCookieMissing($name);
        $this->withCookie($name, '1|invalid-token|invalid-hash')
            ->get('/api/games/data', ['Accept' => 'application/json'])
            ->assertUnauthorized()
            ->assertCookieMissing($name);
    }

    /**
     * Accounts are created for whoever the provider vouches for, so creation must never confer
     * authority — not even on the very first account in an empty database, where "first user
     * becomes admin" would hand the app to whoever happened to sign in before the operator.
     */
    public function test_first_sign_in_never_creates_an_administrator(): void
    {
        $this->assertSame(0, User::query()->count());
        $this->fakeProvider('first-ever-subject', 'First Account', 'first-account@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $newUser = User::query()->where('oauth_subject', 'first-ever-subject')->sole();
        $this->assertFalse($newUser->isAdministrator());
        $this->assertFalse((bool) DB::table('users')->where('id', $newUser->getKey())->value('is_admin'));
    }

    public function test_signing_in_keeps_an_existing_administrator_an_administrator(): void
    {
        $admin = User::factory()->administrator()->create(['oauth_subject' => 'admin-subject']);
        $this->fakeProvider('admin-subject', 'Renamed Admin', 'renamed-admin@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $this->assertAuthenticatedAs($admin);
        $this->assertTrue($admin->fresh()?->isAdministrator());
    }

    public function test_callback_refuses_to_normalize_provider_whitespace(): void
    {
        Config::set('bherila-auth.oauth_client.provider', ' bherila ');
        $this->fakeProvider('provider-subject', 'Account', 'account@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertServiceUnavailable();

        $this->assertGuest();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_subject_resolution_is_case_sensitive(): void
    {
        $existingUser = User::factory()->create(['email' => 'upper-subject@example.test']);
        $existingUser->forceFill([
            'oauth_provider' => 'bherila',
            'oauth_subject' => 'CaseSensitiveSubject',
        ])->save();
        $this->fakeProvider('casesensitivesubject', 'Different Account', 'lower-subject@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $newUser = User::query()
            ->where('oauth_subject', 'casesensitivesubject')
            ->sole();
        $this->assertAuthenticatedAs($newUser);
        $this->assertNotSame($existingUser->getKey(), $newUser->getKey());
        $this->assertDatabaseCount('users', 2);
    }

    public function test_subject_resolution_preserves_trailing_spaces(): void
    {
        $existingUser = User::factory()->create(['email' => 'plain-subject@example.test']);
        $existingUser->forceFill([
            'oauth_provider' => 'bherila',
            'oauth_subject' => 'subject-with-space',
        ])->save();
        $this->fakeProvider('subject-with-space ', 'Different Account', 'spaced-subject@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $newUser = User::query()
            ->where('oauth_subject', 'subject-with-space ')
            ->sole();
        $this->assertAuthenticatedAs($newUser);
        $this->assertNotSame($existingUser->getKey(), $newUser->getKey());
        $this->assertDatabaseCount('users', 2);
    }

    public function test_an_email_confirmed_here_is_not_replaced_by_the_provider(): void
    {
        $confirmedAt = now()->subDay()->startOfSecond();
        $user = User::factory()->create([
            'email' => 'confirmed-address@example.test',
            'email_verified_at' => $confirmedAt,
        ]);
        $user->forceFill([
            'oauth_provider' => 'bherila',
            'oauth_subject' => 'provider-subject-with-new-email',
        ])->save();
        $this->fakeProvider('provider-subject-with-new-email', 'Updated Name', 'unverified-address@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        // The account page owns a confirmed address; the provider still refreshes the name.
        $fresh = $user->fresh();
        $this->assertSame('confirmed-address@example.test', $fresh?->email);
        $this->assertEquals($confirmedAt, $fresh?->email_verified_at);
        $this->assertSame('Updated Name', $fresh?->name);
    }

    public function test_matching_email_never_rebinds_a_different_account(): void
    {
        $existingUser = User::factory()->create(['email' => 'reused-address@example.test']);
        $this->fakeProvider('different-provider-subject', 'Different Account', 'reused-address@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertConflict();

        $this->assertGuest();
        $this->assertNull($existingUser->fresh()?->oauth_subject);
        $this->assertDatabaseMissing('users', [
            'oauth_provider' => 'bherila',
            'oauth_subject' => 'different-provider-subject',
        ]);
    }

    /**
     * The refusal above is correct but was silent, which is why the live failure took a
     * database inspection to explain. It now leaves a trail — carrying row ids only, never
     * the address or the subject, because this app's log is not a safe place for either.
     */
    public function test_an_unlinked_local_account_is_refused_with_a_redacted_explanation(): void
    {
        $existingUser = User::factory()->create(['email' => 'copied-account@example.test']);
        $this->fakeProvider('unlinked-provider-subject', 'Copied Account', 'copied-account@example.test');

        Log::spy();

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertConflict();

        $this->assertGuest();

        Log::shouldHaveReceived('warning')->once()->withArgs(function (string $message, array $context) use ($existingUser): bool {
            $this->assertSame('OAuth sign-in could not be given an account.', $message);
            $this->assertSame('bherila', $context['provider']);
            $this->assertNull($context['subject_bound_to']);
            $this->assertSame($existingUser->getKey(), $context['email_held_by']);
            $this->assertStringContainsString('oauth:bind-subject', $context['explanation']);

            $encoded = json_encode($context);
            $this->assertIsString($encoded);
            $this->assertStringNotContainsString('copied-account@example.test', $encoded);
            $this->assertStringNotContainsString('unlinked-provider-subject', $encoded);

            return true;
        });
    }

    /**
     * The end of the live failure: an account copied across from the provider's database
     * before OAuth existed, linked once by an operator, then signing in normally and
     * keeping the saved games it already owned.
     */
    public function test_an_account_signs_in_once_an_operator_has_linked_its_subject(): void
    {
        $copiedUser = User::factory()->create([
            'name' => 'Copied Account',
            'email' => 'copied-account@example.test',
        ]);
        $save = TowerSaveSlot::factory()->for($copiedUser)->create();

        $this->artisan('oauth:bind-subject', [
            'user' => $copiedUser->getKey(),
            'subject' => 'restored-provider-subject',
        ])->assertSuccessful();

        $this->fakeProvider('restored-provider-subject', 'Copied Account', 'copied-account@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $this->assertAuthenticatedAs($copiedUser);
        $this->assertDatabaseCount('users', 1);
        $this->assertSame($copiedUser->getKey(), $save->fresh()?->user_id);
    }

    /**
     * A second request for the same subject may lose the race to insert it. That is a
     * benign collision, not the conflict above, and the loser should
     * simply adopt the row the winner created rather than refuse a legitimate sign-in.
     */
    public function test_a_lost_race_to_create_the_same_subject_adopts_the_winning_row(): void
    {
        $this->fakeProvider('raced-provider-subject', 'Raced Account', 'raced-account@example.test');

        $winnerAttributes = [
            'name' => 'Raced Account',
            'email' => 'raced-account@example.test',
            'email_verified_at' => now(),
            'password' => Hash::make('irrelevant'),
            'oauth_provider' => 'bherila',
            'oauth_subject' => 'raced-provider-subject',
            'created_at' => now(),
            'updated_at' => now(),
        ];

        /**
         * A real race runs on a second connection, which the test suite's single in-memory
         * database cannot provide. The competing row is committed between this request's
         * subject lookup and its write. The shared resolver finds it when it reads the
         * address under lock and adopts it because it already asserts this profile; the
         * insert-collision path of the same rule is covered by the package's own tests.
         */
        $raced = false;
        DB::listen(function (QueryExecuted $query) use (&$raced, $winnerAttributes): void {
            if ($raced || ! str_starts_with($query->sql, 'select') || ! str_contains($query->sql, 'oauth_subject')) {
                return;
            }

            $raced = true;
            DB::table('users')->insert($winnerAttributes);
        });

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertRedirect('/');

        $this->assertTrue($raced, 'The competing row must land before the insert for this to test anything.');
        $winner = User::query()
            ->where('oauth_provider', 'bherila')
            ->where('oauth_subject', 'raced-provider-subject')
            ->sole();
        $this->assertAuthenticatedAs($winner);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_bound_account_is_not_logged_in_with_a_stale_profile_when_email_refresh_conflicts(): void
    {
        $boundUser = User::factory()->create(['email' => 'old-bound-address@example.test', 'email_verified_at' => null]);
        $boundUser->forceFill([
            'oauth_provider' => 'bherila',
            'oauth_subject' => 'bound-provider-subject',
        ])->save();
        User::factory()->create(['email' => 'claimed-address@example.test']);
        $this->fakeProvider('bound-provider-subject', 'Updated Name', 'claimed-address@example.test');

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')
            ->assertConflict();

        $this->assertGuest();
        $this->assertSame('old-bound-address@example.test', $boundUser->fresh()?->email);
    }

    public function test_state_mismatch_is_rejected_before_contacting_the_provider(): void
    {
        Http::fake();

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=wrong-state&code=authorization-code')
            ->assertForbidden();

        $this->assertGuest();
        Http::assertNothingSent();
    }

    public function test_rejected_authorization_code_does_not_create_or_authenticate_an_account(): void
    {
        Http::fake([
            'https://identity.example.test/oauth/token' => Http::response([
                'error' => 'invalid_grant',
            ], 400),
        ]);

        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=rejected-code')
            ->assertStatus(502);

        $this->assertGuest();
        $this->assertDatabaseCount('users', 0);
        Http::assertSentCount(1);
    }

    /**
     * @return array<string, string>
     */
    private function oauthSession(): array
    {
        return [
            'oauth.login.state' => 'expected-state',
            'oauth.login.code_verifier' => str_repeat('v', 64),
        ];
    }

    private function forgetBrowserSession(): void
    {
        $this->flushSession();
        Auth::forgetGuards();
        $this->clearQueuedCookies();
    }

    private function clearQueuedCookies(): void
    {
        foreach (Cookie::getQueuedCookies() as $cookie) {
            Cookie::unqueue($cookie->getName(), $cookie->getPath());
        }
    }

    public function test_local_password_confirmation_and_passkey_routes_remain_absent(): void
    {
        $user = User::factory()->create();
        $this->assertFalse((bool) config('bherila-auth.routes.confirm_password'));
        foreach (['/api/auth/confirm-password', '/api/passkeys/register/options', '/api/passkeys/confirm/options'] as $path) {
            $this->actingAs($user)->postJson($path, ['password' => 'password'])->assertNotFound();
        }
    }

    public function test_an_explicitly_unverified_provider_address_cannot_create_an_account(): void
    {
        $this->fakeProvider('unverified-subject', 'Account', 'unverified@example.test', emailVerified: false);
        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')->assertForbidden();

        $this->assertGuest();
        $this->assertSame(0, User::query()->count());
    }

    public function test_legacy_provider_without_verification_claim_can_still_sign_in(): void
    {
        $this->fakeProvider('legacy-subject', 'Account', 'legacy@example.test', emailVerified: null);
        $this->withSession($this->oauthSession())
            ->get('/oauth/callback?state=expected-state&code=authorization-code')->assertRedirect('/');

        $this->assertAuthenticated();
        $this->assertSame(1, User::query()->count());
    }

    public function test_a_session_with_an_old_password_hash_is_retired(): void
    {
        $this->withoutVite();
        $user = User::factory()->create();
        $oldHash = $user->password;
        $user->forceFill(['password' => bcrypt('replacement-password')])->save();
        $this->actingAs($user)->withSession(['password_hash_web' => $oldHash])
            ->getJson('/api/games/data')->assertUnauthorized();
        $this->assertGuest();
    }

    private function fakeProvider(string $subject, string $name, string $email, ?bool $emailVerified = true): void
    {
        Http::fake(function (Request $request) use ($subject, $name, $email, $emailVerified) {
            if ($request->url() === 'https://identity.example.test/oauth/token') {
                $this->assertSame('authorization_code', $request['grant_type']);
                $this->assertSame('authorization-code', $request['code']);
                $this->assertSame(str_repeat('v', 64), $request['code_verifier']);

                return Http::response(['access_token' => 'test-access-token'], 200);
            }

            if ($request->url() === 'https://identity.example.test/api/oauth/user') {
                $this->assertSame('Bearer test-access-token', $request->header('Authorization')[0] ?? null);

                return Http::response(array_filter([
                    'sub' => $subject, 'name' => $name, 'email' => $email, 'email_verified' => $emailVerified,
                ], static fn (mixed $value): bool => $value !== null), 200);
            }

            return Http::response([], 404);
        });
    }
}
