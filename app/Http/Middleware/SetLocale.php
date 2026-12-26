<?php

namespace App\Http\Middleware;

use App\Support\Locales;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\View;
use Symfony\Component\HttpFoundation\Response;

/**
 * Shows a page in the player's language. Only pages whose text is translated use this, so
 * `<html lang>` never claims a language that the page is not in.
 */
class SetLocale
{
    public function handle(Request $request, Closure $next): Response
    {
        app()->setLocale(Locales::forRequest($request));
        View::share('localized', true);

        // No Vary header: pages are private and uncached, and the service worker could not find
        // its stored copy of a page that varies.
        return $next($request);
    }
}
