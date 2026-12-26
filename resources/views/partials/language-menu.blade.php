{{-- Buttons in a native disclosure rather than a <select>: picking a language reloads the page, and
     moving through a closed <select> with the arrow keys would do that on the first key press. --}}
<details id="language-menu" class="relative">
    <summary class="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
        <svg xmlns="http://www.w3.org/2000/svg" class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
        <span class="sr-only">{{ __('Language') }}:</span>
        <span lang="{{ App\Support\Locales::htmlLang(app()->getLocale()) }}" data-current-language>{{ App\Support\Locales::NAMES[app()->getLocale()] ?? 'English' }}</span>
    </summary>
    <ul class="absolute right-0 z-50 mt-1 min-w-44 rounded-lg border border-border bg-card p-1 shadow-lg">
        @foreach (App\Support\Locales::NAMES as $__locale => $__name)
            <li>
                <button type="button" lang="{{ App\Support\Locales::htmlLang($__locale) }}" data-locale="{{ App\Support\Locales::htmlLang($__locale) }}" @if ($__locale === app()->getLocale()) aria-current="true" @endif class="block min-h-11 w-full cursor-pointer whitespace-nowrap rounded px-3 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current]:font-bold aria-[current]:text-foreground">{{ $__name }}</button>
            </li>
        @endforeach
    </ul>
</details>
<script>
  (function () {
    var menu = document.getElementById('language-menu');
    menu.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-locale]');
      if (button && window.bwhLocale) window.bwhLocale.choose(button.dataset.locale);
    });
    {{-- A page the service worker stored before the choice changed marks the old language. --}}
    var current = menu.querySelector('[data-locale="' + document.documentElement.lang + '"]');
    if (!current || current.hasAttribute('aria-current')) return;
    menu.querySelector('[aria-current]')?.removeAttribute('aria-current');
    current.setAttribute('aria-current', 'true');
    var name = menu.querySelector('[data-current-language]');
    name.textContent = current.textContent;
    name.lang = current.lang;
  })();
</script>
