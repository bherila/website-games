@extends('layouts.game')

@section('title', __('Parking Pickup'))

{{-- The portrait shell keeps controls inside all four safe-area insets. --}}
@section('viewport-content', 'width=device-width, initial-scale=1, viewport-fit=cover')

@section('content')
  <div id="parking-pickup-root"></div>
@endsection

@push('scripts')
  @vite('resources/js/games/parking-pickup/index.tsx')
@endpush
