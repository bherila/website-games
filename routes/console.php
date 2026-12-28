<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Expired delegated access nonces, and operation receipts past their 30 days.
Schedule::command('bherila-auth:prune-delegated-nonces')->daily();

Schedule::command('tower-defense:balance --prune')->daily();

// Combines accounts here (App\Services\Account\CombineMergedIdentities) when two accounts of one
// person are merged at the identity provider.
Schedule::command('bherila-auth:consume-identity-merges')->everyFiveMinutes()->withoutOverlapping(30)->runInBackground();
