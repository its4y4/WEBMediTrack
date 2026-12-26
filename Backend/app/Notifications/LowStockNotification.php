<?php

namespace App\Notifications;

use App\Models\Alert;
use App\Models\Medication;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * "Stock faible" / "Stock épuisé", sent by AlertService when a low-stock alert
 * is CREATED, and once more if the stock then runs out (never at every dose).
 * One notification, worded for each recipient:
 *   - the patient    : their own medication; "Voir" opens Mes médicaments
 *   - a tutor        : "Voir" opens the patient's file on the alert, where
 *                      "Ajouter du stock" is offered if the patient allowed it
 *   - a supervisor   : "Voir" opens the alert (read-only)
 * Browser push (decision D6): the patient sees the medication on their own device;
 * tutors and supervisors only see the patient's first name, never the medication.
 * A stock reminder, never a medical instruction.
 */
class LowStockNotification extends Notification
{
    public const AUDIENCE_PATIENT = 'patient';
    public const AUDIENCE_TUTOR = 'tutor';
    public const AUDIENCE_SUPERVISOR = 'supervisor';

    public function __construct(
        public Medication $medication,
        public Alert $alert,
        public string $audience,
    ) {
    }

    public function via(object $notifiable): array
    {
        // Stock is never urgent at night (e.g. the nightly threshold recalculation at 00:10):
        // between 22:00 and 07:00 it only goes to the bell, without waking anyone up.
        $heure = now()->hour;
        $heuresCalmes = $heure >= 22 || $heure < 7;

        return $heuresCalmes ? ['database'] : ['database', WebPushChannel::class];
    }

    private function epuise(): bool
    {
        return (float) $this->medication->current_stock <= 0;
    }

    public function toWebPush(object $notifiable, $notification): WebPushMessage
    {
        if ($this->audience === self::AUDIENCE_PATIENT) {
            $data = $this->toArray($notifiable);
            $titre = $data['title'];
            $texte = $data['message'];
        } else {
            $prenom = Str::before(trim($this->medication->patient->name), ' ');
            $titre = $this->epuise() ? 'Stock épuisé' : 'Stock faible';
            $texte = "Un médicament de {$prenom} arrive à la fin de son stock. Ouvrez MediTrack pour voir le détail.";
        }

        return (new WebPushMessage)
            ->title($titre)
            ->body($texte)
            ->icon('/icon-192.png')
            ->tag('meditrack-stock-' . $this->medication->id)
            ->renotify(true)
            ->options(['TTL' => 86400])
            ->action('Voir', 'open')
            ->data(['open_path' => '/']);
    }

    public function toArray(object $notifiable): array
    {
        $patient = $this->medication->patient;
        $nom = trim($this->medication->name . ' ' . ($this->medication->dosage ?? ''));
        $reste = sprintf(
            '%s %s',
            rtrim(rtrim(number_format((float) $this->medication->current_stock, 2, '.', ''), '0'), '.'),
            $this->medication->stock_unit
        );

        if ($this->audience === self::AUDIENCE_PATIENT) {
            [$titre, $message] = $this->epuise()
                ? ['Stock épuisé', "Il ne reste plus de {$nom}. Pensez à renouveler votre stock."]
                : ['Stock faible', "Il reste {$reste} de {$nom}. Pensez à renouveler votre stock."];
            $actions = ['view_medications'];
        } else {
            [$titre, $message] = $this->epuise()
                ? ["Stock épuisé — {$patient->name}", "{$patient->name} n’a plus de {$nom}."]
                : ["Stock faible — {$patient->name}", "Il reste {$reste} de {$nom} à {$patient->name}."];
            $actions = ['view_alert'];
        }

        return [
            'kind' => 'low_stock',
            'audience' => $this->audience,
            'title' => $titre,
            'message' => $message,
            'patient_id' => $patient->id,
            'medication_id' => $this->medication->id,
            'alert_id' => $this->alert->id,
            'actions' => $actions,
        ];
    }
}
