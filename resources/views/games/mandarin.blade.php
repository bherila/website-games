@extends('layouts.game')

@section('title', __('Mandarin Quest: The Seven-School Supper'))
@section('viewport-content', 'width=device-width, initial-scale=1, viewport-fit=cover')

@section('content')
  <div id="mandarin-game-root" data-runtime="{{ in_array($runtime ?? 'live', ['preview', 'live'], true) ? $runtime : 'live' }}"></div>
@endsection

@push('scripts')
  @vite('resources/js/games/mandarin/index.tsx')
@endpush
