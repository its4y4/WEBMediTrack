<?php

/*
 * MediTrack settings.
 * Read in the code with config('meditrack.reminders.follow_up_after_minutes'), etc.
 */
return [

    // Address of the React app: used in the "forgotten password" email link
    'frontend_url' => env('FRONTEND_URL', 'http://localhost:5173'),

    'reminders' => [
        // D1: no answer this many minutes after the reminder -> follow-up reminder
        'follow_up_after_minutes' => 15,

        // D2: still no answer this many minutes AFTER D1 -> "Sans réponse" (missed),
        // the tutors and supervisors are notified (so 15 + 30 = 45 minutes after the planned time)
        'missed_after_follow_up_minutes' => 30,
    ],

];
