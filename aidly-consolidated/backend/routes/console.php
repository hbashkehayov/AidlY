<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Fetch emails every 5 minutes
Schedule::command('emails:fetch')
    ->everyFiveMinutes()
    ->withoutOverlapping()
    ->runInBackground();

// Auto-close tickets without customer reply for 2+ days (runs daily at 2 AM)
Schedule::command('tickets:auto-close --days=2')
    ->dailyAt('02:00')
    ->withoutOverlapping()
    ->runInBackground();
