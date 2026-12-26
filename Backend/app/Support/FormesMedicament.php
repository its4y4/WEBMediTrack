<?php

namespace App\Support;

/**
 * Pharmaceutical forms (the "type" of a medication) and the stock units that make sense for each.
 *
 * Stored in medications.form (code) and medications.stock_unit (unit text).
 * The same list exists for the React form in Frontend/src/formesMedicament.js: keep them in step.
 *
 * Why units depend on the form: "30 mL of tablets" must be impossible, because stock
 * deductions and low-stock alerts would then be wrong.
 */
class FormesMedicament
{
    /** form code => allowed stock units (the first one is the default) */
    public const UNITES_PAR_FORME = [
        'comprime' => ['comprimé'],
        'gelule' => ['gélule'],
        'sirop' => ['mL', 'dose'],
        'gouttes' => ['goutte', 'mL'],
        'injection' => ['mL', 'unité', 'UI', 'injection', 'dose'],
        'creme' => ['application', 'g'],
        'inhalateur' => ['bouffée', 'dose'],
        'suppositoire' => ['suppositoire'],
        'poudre' => ['sachet', 'g'],
        'patch' => ['patch'],
    ];

    /** Units for the dosage text ("500 mg", "75 µg", "100 UI/mL" stays free text after the number) */
    public const UNITES_DOSAGE = ['mg', 'g', 'µg', 'UI', 'mL'];

    public static function codes(): array
    {
        return array_keys(self::UNITES_PAR_FORME);
    }

    /** Every stock unit offered by at least one form */
    public static function unitesDeStock(): array
    {
        return array_values(array_unique(array_merge(...array_values(self::UNITES_PAR_FORME))));
    }

    public static function uniteAutorisee(string $forme, string $unite): bool
    {
        return in_array($unite, self::UNITES_PAR_FORME[$forme] ?? [], true);
    }
}
