<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\MedicationController;
use Illuminate\Support\Facades\Route;

// ---------- Public routes (no token needed) ----------
// throttle:5,1 = at most 5 attempts per minute (protection against password guessing)
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

// ---------- Protected routes (a valid token is required) ----------
// Access to each patient's data is checked by the Policies (app/Policies).
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);

    // Medications of a patient (the patient's id is in the URL)
    Route::get('/patients/{patient}/medications', [MedicationController::class, 'index']);
    Route::post('/patients/{patient}/medications', [MedicationController::class, 'store']);

    // One medication (it already knows its patient). No DELETE: we deactivate to keep the history.
    Route::get('/medications/{medication}', [MedicationController::class, 'show']);
    Route::patch('/medications/{medication}', [MedicationController::class, 'update']);
    Route::patch('/medications/{medication}/deactivate', [MedicationController::class, 'deactivate']);
});