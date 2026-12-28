@extends('layouts.game')

@section('title', __('Klondike Solitaire'))

{{-- The table and shared bottom toolbar pad themselves with env(safe-area-inset-*),
     so the playfield can safely extend under a notch / home indicator. --}}
@section('viewport-content', 'width=device-width, initial-scale=1, viewport-fit=cover')

@section('content')
  <div id="klondike-root"></div>
@endsection

@push('scripts')
  @vite('resources/js/games/klondike/index.tsx')
@endpush
