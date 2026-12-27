@extends('layouts.game')

@section('title', __('Bingo card generator').' | '.__('Games'))

@push('head')
    <meta name="description" content="{{ __('Print unique Bingo cards with numbers or your own words. Your list stays in this browser.') }}">
    @vite('resources/js/games/bingo/index.ts')
    <style>
        .bingo-card { break-inside: avoid; }
        .bingo-card + .bingo-card { break-before: page; }
        .bingo-card td {
            height: min(17vw, 1.3in);
            border: 1px solid currentColor;
            overflow-wrap: anywhere;
            padding: .25rem;
            text-align: center;
        }
        @media print {
            body.game-shell, main { display: block; min-height: 0; background: white; color: black; }
            .bingo-card td { height: 1.3in; }
        }
    </style>
@endpush

@section('content')
    <div class="mx-auto max-w-4xl px-4 py-8 sm:px-6 print:p-0">
        <div lang="{{ App\Support\Locales::htmlLang(app()->getLocale()) }}" class="no-print">
            <a href="{{ route('games.index') }}" class="inline-flex items-center gap-2 font-medium">
                <span aria-hidden="true">←</span> {{ __('Games') }}
            </a>
            <h1 class="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">{{ __('Bingo card generator') }}</h1>
            <p class="mt-3 max-w-2xl leading-7">{{ __('Print unique Bingo cards with numbers or your own words. Your list stays in this browser.') }}</p>

            {{-- Unnamed fields keep the list out of even a native form submission. --}}
            <form id="bingo-form" hidden autocomplete="off" class="my-6 grid gap-5 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2 sm:gap-8 sm:p-7">
                <div class="min-w-0">
                    <label for="itemsList" class="block font-semibold">{{ __('List of items') }}</label>
                    <p id="items-hint" class="mt-1 text-sm">{{ __('Keep these numbers or enter at least 25 different items, one per line.') }}</p>
                    <textarea id="itemsList" rows="8" required spellcheck="false" aria-describedby="items-hint bingo-error"
                        class="mt-3 w-full rounded-lg border border-input bg-background px-3 py-2">{{ implode("\n", range(0, 98)) }}</textarea>
                </div>
                <div class="min-w-0 space-y-5">
                    <div>
                        <label for="numCards" class="block font-semibold">{{ __('Number of cards') }}</label>
                        <input id="numCards" type="number" required min="1" max="1000" value="10"
                            class="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2">
                    </div>
                    <label class="flex cursor-pointer items-center gap-3">
                        <input id="activateFreeSpace" type="checkbox" class="size-5 shrink-0 accent-primary">
                        {{ __('Use a free space in the center') }}
                    </label>
                    <button type="submit" class="w-full cursor-pointer rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground">
                        {{ __('Generate cards') }}
                    </button>
                    <p id="bingo-error" role="alert" class="text-foreground"></p>
                </div>
            </form>
            <div class="flex flex-wrap items-center justify-between gap-3">
                <p id="bingo-status" role="status"></p>
                <button type="button" id="bingo-print" hidden class="cursor-pointer rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground">{{ __('Print cards') }}</button>
            </div>
        </div>

        {{-- The blank sheet doubles as the template once the generator loads. --}}
        <div id="bingo-blank" lang="{{ App\Support\Locales::htmlLang(app()->getLocale()) }}">
            <p class="no-print mt-4">{{ __('Print this blank card and fill it in by hand, or enable JavaScript to generate cards.') }}</p>
            <table class="bingo-card mx-auto w-full max-w-2xl table-fixed border-collapse">
                <caption class="py-5 text-center text-2xl font-semibold">{{ __('Bingo') }}</caption>
                <tbody>
                    @for ($row = 0; $row < 5; $row++)
                        <tr>
                            @for ($column = 0; $column < 5; $column++)
                                <td></td>
                            @endfor
                        </tr>
                    @endfor
                </tbody>
            </table>
        </div>
        <div id="bingo-cards"></div>
    </div>
@endsection
