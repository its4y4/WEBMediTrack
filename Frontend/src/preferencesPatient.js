const preferencesParDefaut = {
  afficherRappels: true,
  afficherAlertesStock: true,
}

function clePreferences(idPatient) {
  return `meditrack-preferences-patient-${idPatient}`
}

export function lirePreferencesPatient(idPatient) {
  if (idPatient == null) return preferencesParDefaut

  try {
    const preferences = JSON.parse(window.localStorage.getItem(clePreferences(idPatient)))
    return {
      afficherRappels: preferences?.afficherRappels !== false,
      afficherAlertesStock: preferences?.afficherAlertesStock !== false,
    }
  } catch {
    return preferencesParDefaut
  }
}

export function enregistrerPreferencesPatient(idPatient, preferences) {
  if (idPatient == null) return false

  try {
    window.localStorage.setItem(clePreferences(idPatient), JSON.stringify(preferences))
    return true
  } catch {
    return false
  }
}
