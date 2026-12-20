// ONE rule for the whole application (dashboard, planning, tutor view):
//   - before its scheduled time, a dose is "À venir": no button at all;
//   - once its time has arrived and it has no answer, it is "À confirmer":
//     "Confirmer la prise" and "J'ai oublié" become available;
//   - once answered, only its final state is shown.
// Laravel applies the same rule on its side (DoseAnswerService): an early
// answer is refused with an HTTP 409, even if a button were shown by mistake.

// Laravel stores the times in UTC ("YYYY-MM-DD HH:MM:SS"), the dashboard uses the same clock
export const horlogeServeur = (instant = Date.now()) =>
  new Date(instant).toISOString().slice(0, 19).replace('T', ' ')

// Has the scheduled time arrived? (the server flag counts too, in case the clocks differ slightly)
export function heureArrivee(prise, maintenant = horlogeServeur()) {
  return Boolean(prise.can_mark_missed) || prise.scheduled_at.slice(0, 19) <= maintenant
}

// Can the patient (or an authorised tutor) answer this dose now?
export function estRepondable(prise, maintenant = horlogeServeur()) {
  if (prise.status === 'missed') {
    // A dose without answer can still be confirmed later the SAME day
    return prise.scheduled_at.slice(0, 10) === maintenant.slice(0, 10)
  }

  return prise.status === 'pending' && heureArrivee(prise, maintenant)
}

// The state shown to the user
//   taken / skipped / missed : answered (or closed by the system)
//   due      : "À confirmer"  (time arrived, no answer yet)
//   upcoming : "À venir"      (time not arrived yet)
//   past     : "Non suivie"   (a past slot with no dose record)
export function etatPrise(prise, maintenant = horlogeServeur()) {
  if (prise.status === 'taken' || prise.status === 'skipped' || prise.status === 'missed') {
    return prise.status
  }

  if (prise.status === 'scheduled') {
    return prise.scheduled_at.slice(0, 10) < maintenant.slice(0, 10) ? 'past' : 'upcoming'
  }

  return heureArrivee(prise, maintenant) ? 'due' : 'upcoming'
}

export const libellesEtat = {
  taken: 'Confirmée',
  due: 'À confirmer',
  upcoming: 'À venir',
  skipped: 'Non prise',
  missed: 'Sans réponse',
  past: 'Non suivie',
}
