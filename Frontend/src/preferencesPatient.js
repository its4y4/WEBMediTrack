const preferencesParDefaut = {
  afficherRappels: true,
  afficherAlertesStock: true,
  // Off by default: once the patient turns it on, the home page stays simplified until they turn it off
  modeSimplifie: false,
  // 'grand' (default: the readable size for older patients) or 'standard' (more compact)
  tailleAffichage: 'grand',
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
      modeSimplifie: preferences?.modeSimplifie === true,
      tailleAffichage: preferences?.tailleAffichage === 'standard' ? 'standard' : 'grand',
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

// Changes one preference without touching the others
export function modifierPreferencePatient(idPatient, cle, valeur) {
  return enregistrerPreferencesPatient(idPatient, { ...lirePreferencesPatient(idPatient), [cle]: valeur })
}
