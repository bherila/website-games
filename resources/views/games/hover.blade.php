@extends('layouts.game')

@section('title', __('Hover'))

@section('content')
  <div id="hover-game-root"></div>
@endsection

@push('scripts')
  @vite('resources/js/games/hover/index.tsx')
@endpush
