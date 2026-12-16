<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DoseController;
use App\Http\Controllers\Api\MedicationController;
use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\AccompagnementController;
use Illuminate\Support\Facades\Route;

// ---------- Public routes ----------
Route::post('/register', [AuthController::class, 'register'])
    ->middleware('throttle:10,1');

Route::post('/login', [AuthController::class, 'login'])
    ->middleware('throttle:5,1');

// ---------- Protected routes ----------
Route::middleware('auth:sanctum')->group(function () {

    // Authentication
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);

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
    // Accompagnement
    Route::get('/accompagnement/dashboard', [AccompagnementController::class, 'dashboard']);
    Route::get('/accompagnement/patients', [AccompagnementController::class, 'index']);
    Route::get('/accompagnement/patients/{patientId}', [AccompagnementController::class, 'show']);

});
