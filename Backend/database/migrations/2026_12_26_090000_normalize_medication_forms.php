<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * DATA migration (no table or column changes).
 *
 * medications.form used to be free text ("comprimé", "Sirop"…). It is now a code chosen
 * from a list (App\Support\FormesMedicament). Common old texts are converted to the code;
 * anything else is left untouched (and shown as written).
 */
return new class extends Migration
{
    private const CORRESPONDANCES = [
        'comprime' => ['comprimé', 'comprimés', 'comprime', 'comprimes', 'tablet'],
        'gelule' => ['gélule', 'gélules', 'gelule', 'gelules', 'capsule'],
        'sirop' => ['sirop', 'syrup'],
        'gouttes' => ['goutte', 'gouttes', 'drops'],
        'injection' => ['injection', 'injectable', 'injections'],
        'creme' => ['crème', 'creme', 'pommade', 'crème / pommade', 'cream', 'ointment'],
        'inhalateur' => ['inhalateur', 'inhaler'],
        'suppositoire' => ['suppositoire', 'suppositoires'],
        'poudre' => ['poudre', 'sachet', 'sachets', 'poudre / sachet'],
        'patch' => ['patch', 'patchs', 'patch transdermique'],
    ];

    public function up(): void
    {
        foreach (self::CORRESPONDANCES as $code => $textes) {
            DB::table('medications')
                ->whereIn(DB::raw('LOWER(TRIM(form))'), $textes)
                ->update(['form' => $code]);
        }
    }

    public function down(): void
    {
        // Not reversible: the original spelling is not kept
    }
};
