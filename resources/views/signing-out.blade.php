<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <meta http-equiv="refresh" content="0;url={{ $destination }}">
    <title>{{ __('Signing out') }}</title>
</head>
<body>
    <main>
        <p>{{ __('Signing out of bherila ID…') }}</p>
        <a href="{{ $destination }}" rel="nofollow noreferrer">{{ __('Continue signing out') }}</a>
    </main>
</body>
</html>
