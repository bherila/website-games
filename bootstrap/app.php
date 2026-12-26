<?php

use App\Http\Middleware\RenewRememberCookie;
use App\Http\Middleware\RequireIdentityProviderSession;
use App\Http\Middleware\SetLocale;
use App\Support\Locales;
use BWH\Auth\Http\Middleware\RequireActiveProviderSession;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->authenticateSessions();
        // Provider identity enforcement on every web request, so no signed-in route can miss it;
        // a pass-through for guests, unbound (Google-only) accounts, and until enforcement is on.
        // See docs/provider-identity.md.
        $middleware->web(append: [RenewRememberCookie::class, RequireActiveProviderSession::class]);
        $middleware->alias([
            'identity-provider-session' => RequireIdentityProviderSession::class,
            'locale' => SetLocale::class,
        ]);
        $middleware->validateCsrfTokens(except: ['__e2e/login']);
        // The theme and language cookies are written by client JS (shared across *.bherila.net),
        // so they must stay readable server-side without Laravel's encryption.
        $middleware->encryptCookies(except: ['theme', Locales::COOKIE]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*'),
        );
    })->create();
