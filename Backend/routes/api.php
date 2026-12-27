<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DoseController;
use App\Http\Controllers\Api\EmailVerificationController;
use App\Http\Controllers\Api\MedicationController;
use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\AccompagnementController;
use App\Http\Controllers\Api\AlertController;
use App\Http\Controllers\Api\CareLinkController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\StockController;
use App\Http\Controllers\Api\PushActionController;
use App\Http\Controllers\Api\PushSubscriptionController;
use Illuminate\Support\Facades\Route;

// ---------- Public routes ----------
Route::post('/register', [AuthController::class, 'register'])
    ->middleware('throttle:10,1');

Route::post('/login', [AuthController::class, 'login'])
    ->middleware('throttle:5,1');

// Forgotten password (public): same answer whether the email exists or not
Route::post('/forgot-password', [PasswordResetController::class, 'forgot'])
    ->middleware('throttle:5,1');

Route::post('/reset-password', [PasswordResetController::class, 'reset'])
    ->middleware('throttle:5,1');

// Email confirmation: the link in the email (signed, checked in the controller) and "send it again"
Route::get('/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verify'])
    ->whereNumber('id')
    ->middleware('throttle:10,1')
    ->name('verification.verify');

Route::post('/email/verification-notification', [EmailVerificationController::class, 'resend'])
    ->middleware('throttle:3,1');

// Web Push buttons (Step 3): no login token (the service worker has none).
// Protected by a signed link that expires at the end of the dose's day (PushActionLinks).
Route::post('/push-actions/doses/{dose}/{status}/{user}', [PushActionController::class, 'answerDose'])
    ->whereIn('status', ['taken', 'skipped'])
    ->middleware(['signed', 'throttle:30,1'])
    ->name('push.dose-answer');

// ---------- Protected routes ----------
Route::middleware('auth:sanctum')->group(function () {

    // Authentication
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);

    // "Mon profil" (3 roles): own account only
    Route::patch('/me', [AccountController::class, 'update']);
    Route::put('/me/password', [AccountController::class, 'updatePassword'])
        ->middleware('throttle:6,1');
    Route::get('/me/export', [AccountController::class, 'export'])->middleware('throttle:6,1');
    Route::delete('/me', [AccountController::class, 'destroy'])->middleware('throttle:5,1');

    // Daily schedules
    Route::get('/schedules/today', [ScheduleController::class, 'today']);
    Route::get('/schedules/week', [ScheduleController::class, 'week']);
    Route::post('/schedules/today/generate', [ScheduleController::class, 'generateToday']);

    // Dose management
    Route::post('/doses', [DoseController::class, 'store']);
    Route::get('/doses/history', [DoseController::class, 'history']);
    Route::get('/doses/adherence', [DoseController::class, 'adherence']);

    // Patient medications
    Route::get('/patients/{patient}/medications', [MedicationController::class, 'index']);
    Route::post('/patients/{patient}/medications', [MedicationController::class, 'store']);

    // Individual medication
    Route::get('/medications/{medication}', [MedicationController::class, 'show']);
    Route::patch('/medications/{medication}', [MedicationController::class, 'update']);
    Route::patch('/medications/{medication}/deactivate', [MedicationController::class, 'deactivate']);

    // Treatment schedules
    Route::get('/schedules', [ScheduleController::class, 'index']);
    Route::post('/schedules', [ScheduleController::class, 'store']);

    Route::patch('/schedules/{id}', [ScheduleController::class, 'update']);
    Route::patch('/schedules/{id}/end-date', [ScheduleController::class, 'updateEndDate']);
    Route::delete('/schedules/{id}', [ScheduleController::class, 'cancelUpcoming']);

    // Accompagnement
    Route::get('/accompagnement/dashboard', [AccompagnementController::class, 'dashboard']);
    Route::get('/accompagnement/patients', [AccompagnementController::class, 'index']);
    Route::get('/accompagnement/patients/{patientId}', [AccompagnementController::class, 'show']);

    // Patient-tutor links (feature B): rules in CareRelationshipPolicy + CareLinkService
    Route::get('/care-links', [CareLinkController::class, 'index']);
    Route::post('/care-links', [CareLinkController::class, 'store'])->middleware('throttle:10,1'); // limits email guessing
    Route::patch('/care-links/{careLink}/permissions', [CareLinkController::class, 'updatePermissions']);
    Route::post('/care-links/{careLink}/accept', [CareLinkController::class, 'accept']);
    Route::post('/care-links/{careLink}/decline', [CareLinkController::class, 'decline']);
    Route::post('/care-links/{careLink}/revoke', [CareLinkController::class, 'revoke']);

    // Stock (access checked by MedicationPolicy: patient, or tutor with can_manage_stock)
    Route::get('/stock', [StockController::class, 'index']);
    Route::post('/stock/{medication}/refill', [StockController::class, 'refill']);
    Route::get('/stock/{medication}/movements', [StockController::class, 'movements']);

    // Alerts: review by the assigned supervisor (AlertPolicy)
    Route::patch('/alerts/{alert}/review', [AlertController::class, 'review']);

    // In-app notifications (the bell): each user only sees their own
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']); // before {id}
    Route::patch('/notifications/{id}/read', [NotificationController::class, 'markRead']);

    // Web Push: save / remove this browser's subscription (Step 3)
    Route::post('/push-subscriptions', [PushSubscriptionController::class, 'store']);
    Route::post('/push-subscriptions/check', [PushSubscriptionController::class, 'check']);
    Route::delete('/push-subscriptions', [PushSubscriptionController::class, 'destroy']);

});
