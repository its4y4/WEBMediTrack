<?php

namespace App\Services;

use App\Models\Medication;
use App\Models\TreatmentSchedule;
use Carbon\CarbonImmutable;

/**
 * Automatic low-stock threshold ("warn me X days before I run out").
 *
 *   threshold = the quantity the treatments will use during the next X days
 *
 * Computed day by day over those X days, so it handles on its own:
 *   - several treatments of the same medication (they add up),
 *   - "every 2 days" treatments (only the days when a dose is planned count),
 *   - a treatment that ends within the X days (counted until its end only),
 *   - a treatment that starts within the X days (counted from its start).
 *
 * This is a STOCK calculation, never medical advice: it only uses what was
 * entered from the prescription. Medications in 'manual' mode are never touched.
 */
class SeuilAutomatique
{
    public const JOURS_MIN = 1;
    public const JOURS_MAX = 60;

    public function __construct(private AlertService $alerts)
    {
    }

    /** Quantity needed during the next $jours days (from today included). */
    public function besoin(Medication $medication, int $jours): float
    {
        $debutFenetre = CarbonImmutable::today();
        $finFenetre = $debutFenetre->addDays($jours - 1);

        $traitements = $medication->treatmentSchedules()
            ->where('status', TreatmentSchedule::STATUS_ACTIVE)
            ->where('start_date', '<=', $finFenetre->toDateString())
            ->where(fn ($q) => $q->whereNull('end_date')->orWhere('end_date', '>=', $debutFenetre->toDateString()))
            ->where('interval_days', '>', 0)
            ->withCount('scheduleTimes')
            ->get();

        $total = 0.0;

        foreach ($traitements as $traitement) {
            $debut = CarbonImmutable::parse($traitement->start_date)->startOfDay();
            $fin = $traitement->end_date ? CarbonImmutable::parse($traitement->end_date)->startOfDay() : null;
            $parJourDePrise = (float) $traitement->quantity_per_dose * $traitement->schedule_times_count;

            for ($jour = $debutFenetre; $jour <= $finFenetre; $jour = $jour->addDay()) {
                if ($jour < $debut || ($fin && $jour > $fin)) {
                    continue;
                }

                // Doses are planned on the start day, then every interval_days days
                // (Carbon 3 returns days as a float: compare whole days)
                if (((int) round($debut->diffInDays($jour))) % $traitement->interval_days === 0) {
                    $total += $parJourDePrise;
                }
            }
        }

        return $total;
    }

    /**
     * Recomputes and saves the threshold of an 'auto' medication, then updates its
     * low-stock alert (created, or resolved if the stock is now enough).
     * Rounded UP to a whole unit: better one tablet early than one too late.
     */
    public function recalculer(Medication $medication): void
    {
        if ($medication->threshold_mode !== Medication::THRESHOLD_AUTO || ! $medication->alert_days) {
            return;
        }

        $seuil = ceil($this->besoin($medication, $medication->alert_days));

        if ((float) $medication->minimum_threshold !== (float) $seuil) {
            $medication->minimum_threshold = $seuil;
            $medication->save();
        }

        $this->alerts->syncLowStock($medication);
    }

    /** Same, from a medication id (used after a treatment change). */
    public function recalculerParId(?int $medicationId): void
    {
        if ($medicationId === null) {
            return;
        }

        $medication = Medication::find($medicationId);

        if ($medication) {
            $this->recalculer($medication);
        }
    }

    /** Every 'auto' medication: run once a day, because the X-day window moves forward. */
    public function recalculerTout(): int
    {
        $nombre = 0;

        Medication::query()
            ->where('threshold_mode', Medication::THRESHOLD_AUTO)
            ->where('status', Medication::STATUS_ACTIVE)
            ->chunkById(100, function ($medications) use (&$nombre) {
                foreach ($medications as $medication) {
                    $this->recalculer($medication);
                    $nombre++;
                }
            });

        return $nombre;
    }
}
