<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AccompagnementController;
use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\StockController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\MedicationController;
use App\Http\Controllers\Api\DoseController;

// Public routes (no token needed)
// at most 5 attempts per min (protection against password guessing)
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

// Protected routes (a valid token is required) 
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/schedules/today', [ScheduleController::class, 'today']);Route::get('/schedules', [ScheduleController::class, 'index']);
    Route::post('/schedules/today/generate', [ScheduleController::class, 'generateToday']);
    Route::post('/schedules', [ScheduleController::class, 'store']);
    Route::get('/stock', [StockController::class, 'index']);
    Route::post('/stock/{id}/refill', [StockController::class, 'refill'])
        ->whereNumber('id');
    Route::post('/medications', [MedicationController::class, 'store']);
    Route::put('/medications/{id}', [MedicationController::class, 'update'])
        ->whereNumber('id');
    Route::delete('/medications/{id}', [MedicationController::class, 'destroy'])
        ->whereNumber('id');
    Route::post('/doses', [DoseController::class, 'store']);Route::get('/doses/history', [DoseController::class, 'history']);
    Route::get('/adherence', [DoseController::class, 'adherence']);
    Route::get('/stock/{id}/movements', [StockController::class, 'movements'])
        ->whereNumber('id');
    Route::patch('/schedules/{id}/end-date', [ScheduleController::class, 'updateEndDate'])
        ->whereNumber('id');
    Route::delete('/schedules/{id}', [ScheduleController::class, 'cancelUpcoming'])
        ->whereNumber('id');
    Route::patch('/schedules/{id}', [ScheduleController::class, 'update']);

    Route::get('/accompagnement/patients', [AccompagnementController::class, 'index']);
    Route::get('/accompagnement/patients/{id}', [AccompagnementController::class, 'show'])
        ->whereNumber('id');

    // All the next MediTrack routes (medications, doses...) will go inside this group
});
