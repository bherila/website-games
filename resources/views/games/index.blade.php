@extends('layouts.game')

@section('title', __('Games').' | '.config('app.name', 'Ben Herila'))

@section('content')
    {{-- The text from here is marked with its own language: offline, a stored copy of this page can be
         older than the player's choice, which the layout puts on <html>. --}}
    <div lang="{{ App\Support\Locales::htmlLang(app()->getLocale()) }}" class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4">
        <a href="https://bherila.net" class="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:no-underline">
            <svg xmlns="http://www.w3.org/2000/svg" class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
            bherila.net
        </a>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
            @auth
                @php($__apps = \BWH\Auth\OAuth\ProviderApplications::forRequest(request()))
                @if ($__apps !== [])
                    {{-- The sibling applications the identity provider reports for this person
                         at sign-in. Rendered server-side and only when signed in, so which
                         applications exist is not published to anonymous visitors and is not
                         compiled into a bundle anyone can read. A native disclosure, so it
                         needs no script of its own. --}}
                    <details class="relative">
                        <summary class="cursor-pointer list-none text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">{{ __('Apps') }}</summary>
                        <div class="absolute right-0 z-50 mt-2 min-w-44 rounded-lg border border-border bg-card p-1 shadow-lg">
                            @foreach ($__apps as $__app)
                                <a href="{{ $__app['url'] }}" class="block whitespace-nowrap rounded px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground hover:no-underline">{{ $__app['name'] }}</a>
                            @endforeach
                        </div>
                    </details>
                @endif
                <a href="{{ route('account.show') }}" class="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:no-underline" data-testid="account-link">
                    {{ __('Account') }}
                    @if (auth()->user()->email_verified_at === null)
                        {{-- An unconfirmed address cannot yet identify the account elsewhere. --}}
                        <span class="rounded-full bg-amber-100 px-1.5 text-xs text-amber-900 dark:bg-amber-900 dark:text-amber-100">{{ __('Confirm email') }}</span>
                    @endif
                </a>
            @endauth
            @can('administer')
                {{-- Server-rendered for administrators only; everyone else never receives the link. --}}
                <a href="{{ route('admin.index') }}" class="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:no-underline" data-testid="admin-link">{{ __('Admin') }}</a>
            @endcan
            <div id="account-auth-action">
                @guest
                    <a href="{{ route('login') }}" class="font-medium text-primary hover:underline">
                        {{ __('Sign in to sync progress') }}
                    </a>
                @endguest
            </div>
            <script>
              (function () {
                var root = document.getElementById('account-auth-action');
                var dataElement = document.getElementById('app-initial-data');
                if (!root || !dataElement) return;

                var data;
                try { data = JSON.parse(dataElement.textContent || '{}'); } catch (e) { data = {}; }

                if (data.authenticated) {
                  var form = document.createElement('form');
                  form.method = 'POST';
                  form.action = {!! json_encode(route('logout')) !!};

                  var token = document.createElement('input');
                  token.type = 'hidden';
                  token.name = '_token';
                  token.value = document.querySelector('meta[name="csrf-token"]')?.content || '';

                  var button = document.createElement('button');
                  button.type = 'submit';
                  button.className = 'font-medium text-primary hover:underline';
                  button.textContent = @json(__('Sign out'));

                  var message = document.createElement('p');
                  message.hidden = true;
                  message.setAttribute('role', 'alert');
                  message.className = 'max-w-xs text-sm font-medium text-amber-800 dark:text-amber-200';
                  message.textContent = @json(__('Sign-out paused. Reconnect and let your games sync, then try again.'));

                  form.append(token, button, message);
                  root.append(form);
                  return;
                }

                if (root.firstElementChild) return;

                var link = document.createElement('a');
                link.href = {!! json_encode(route('login')) !!};
                link.className = 'font-medium text-primary hover:underline';
                link.textContent = @json(__('Sign in to sync progress'));
                root.append(link);
              })();
            </script>
            @include('partials.language-menu')
            @php($theme = in_array($cookieTheme = request()->cookie('theme'), ['light', 'dark'], true) ? $cookieTheme : 'system')
            {{-- Segmented control from real radios: native arrow-key navigation and
                 checked-state announcements, no hover needed to read the state. --}}
            <fieldset id="theme-switcher" class="inline-flex items-center rounded-full border border-border bg-muted/40 p-1">
                <legend class="sr-only">{{ __('Color theme') }}</legend>
                <label class="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                    <input type="radio" name="theme" value="system" class="sr-only" @checked($theme === 'system')>
                    <svg xmlns="http://www.w3.org/2000/svg" class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
                    <span class="hidden sm:inline">{{ __('System') }}<span data-system-resolved></span></span>
                    <span class="sr-only sm:hidden">{{ __('System') }}</span>
                </label>
                <label class="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                    <input type="radio" name="theme" value="light" class="sr-only" @checked($theme === 'light')>
                    <svg xmlns="http://www.w3.org/2000/svg" class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
                    <span class="hidden sm:inline">{{ __('Light') }}</span>
                    <span class="sr-only sm:hidden">{{ __('Light') }}</span>
                </label>
                <label class="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                    <input type="radio" name="theme" value="dark" class="sr-only" @checked($theme === 'dark')>
                    <svg xmlns="http://www.w3.org/2000/svg" class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                    <span class="hidden sm:inline">{{ __('Dark') }}</span>
                    <span class="sr-only sm:hidden">{{ __('Dark') }}</span>
                </label>
            </fieldset>
            <span class="sr-only" role="status" data-theme-announce></span>
            <script>
              (function () {
                var fieldset = document.getElementById('theme-switcher');
                if (!fieldset || !window.bwhTheme) return;
                var media = window.matchMedia('(prefers-color-scheme: dark)');
                var announce = document.querySelector('[data-theme-announce]');
                var resolved = fieldset.querySelector('[data-system-resolved]');
                var text = {{ Illuminate\Support\Js::from([
                    'resolved' => ['light' => __('(light)'), 'dark' => __('(dark)')],
                    'system' => ['light' => __('Theme set to system, currently light'), 'dark' => __('Theme set to system, currently dark')],
                    'light' => __('Theme set to light'),
                    'dark' => __('Theme set to dark'),
                ]) }};
                var systemTheme = function () { return media.matches ? 'dark' : 'light'; };
                var check = function (theme) {
                  var input = fieldset.querySelector('input[value="' + theme + '"]');
                  if (input) input.checked = true;
                };
                var renderResolved = function () {
                  if (resolved) resolved.textContent = ' ' + text.resolved[systemTheme()];
                };
                fieldset.addEventListener('change', function (event) {
                  var theme = event.target.value;
                  window.bwhTheme.save(theme);
                  window.bwhTheme.apply(theme);
                  if (announce) {
                    announce.textContent = theme === 'system' ? text.system[systemTheme()] : text[theme];
                  }
                });
                media.addEventListener('change', renderResolved);
                {{-- Cross-tab sync; the layout script already re-applies the page theme. --}}
                window.addEventListener('storage', function (event) {
                  if (event.key === 'theme') check(window.bwhTheme.read());
                });
                {{-- The cookie can disagree with cached/SSR markup; the client value wins. --}}
                check(window.bwhTheme.read());
                renderResolved();
              })();
            </script>
        </div>
    </div>
    @if (session('status'))
        <p role="status" lang="{{ App\Support\Locales::htmlLang(app()->getLocale()) }}" class="mx-auto mt-3 max-w-5xl px-4 text-sm text-muted-foreground" data-testid="home-status">{{ __(session('status')) }}</p>
    @endif
    {{-- Mirrors the runtime /mandarin mounts, so the Mandarin card summarizes the same partition. --}}
    <div id="game-select-root" data-mandarin-runtime="{{ config('mandarin.runtime', 'live') === 'preview' ? 'preview' : 'live' }}"></div>
    <div lang="{{ App\Support\Locales::htmlLang(app()->getLocale()) }}" class="mx-auto max-w-5xl px-4 pb-4">
        <a href="{{ route('games.bingo') }}" class="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 font-semibold">
            <svg aria-hidden="true" viewBox="0 0 24 24" class="size-6 shrink-0" fill="none" stroke="currentColor" stroke-width="1.75">
                <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>
            </svg>
            {{ __('Make printable Bingo cards') }}
            <span aria-hidden="true" class="ml-auto">→</span>
        </a>
    </div>
    <footer lang="{{ App\Support\Locales::htmlLang(app()->getLocale()) }}" class="mx-auto max-w-5xl px-4 pb-8 pt-4 text-center text-xs text-muted-foreground">
        @include('partials.legal-links')
    </footer>
@endsection

@push('scripts')
    @viteReactRefresh
    @vite(['resources/js/games/game-select/index.tsx'])
@endpush
