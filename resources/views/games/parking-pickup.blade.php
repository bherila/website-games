@extends('layouts.game')

@section('title', __('Parking Pickup'))

{{-- The game pads itself with env(safe-area-inset-*), so its background can extend under a
     notch and the home indicator. --}}
@section('viewport-content', 'width=device-width, initial-scale=1, viewport-fit=cover')

@section('content')
  <div id="parking-pickup-root"></div>
@endsection

@push('scripts')
  @vite('resources/js/games/parking-pickup/index.tsx')
@endpush
