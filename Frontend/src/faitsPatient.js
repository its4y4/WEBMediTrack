// Shared by the tutor / supervisor home and the quick file (DossierRapide).

export const typesAlerte = {
  missed_dose: 'Prise non confirmée',
  repeated_missed_doses: 'Oublis répétés',
  low_stock: 'Stock faible',
}
export const gravites = { critical: 'Critique', warning: 'Avertissement', info: 'Information' }

export const droitsPossibles = [
  { cle: 'can_confirm_doses', libelle: 'Confirmer ses prises' },
  { cle: 'can_manage_medications', libelle: 'Ajouter et modifier ses médicaments' },
  { cle: 'can_manage_stock', libelle: 'Ajouter du stock (nouvelle boîte)' },
  { cle: 'can_manage_treatments', libelle: 'Saisir et modifier ses traitements' },
]

// The one fact shown on a patient's card or row, most important first
export function faitPrincipal(patient) {
  if (patient.niveau === 'inconnu') return { niveau: 'inconnu', texte: 'Suivi indisponible' }
  if (patient.sansReponse.length > 0) {
    return { niveau: 'urgent', texte: '{nombre} prise(s) sans réponse', valeurs: { nombre: patient.sansReponse.length } }
  }
  if (patient.alertesOuvertes.some((alerte) => alerte.type === 'low_stock' && alerte.severity === 'critical')) {
    return { niveau: 'urgent', texte: 'Stock épuisé' }
  }
  if (patient.aConfirmer.length > 0) {
    return { niveau: 'attention', texte: '{nombre} prise(s) à confirmer', valeurs: { nombre: patient.aConfirmer.length } }
  }
  if (patient.alertesOuvertes.length > 0) {
    return { niveau: 'attention', texte: '{nombre} alerte(s) ouverte(s)', valeurs: { nombre: patient.alertesOuvertes.length } }
  }
  if (patient.total > 0 && patient.confirmees === patient.total) return { niveau: 'ok', texte: 'Toutes les prises confirmées' }
  if (patient.total === 0) return { niveau: 'ok', texte: 'Aucune prise prévue aujourd’hui' }
  return { niveau: 'ok', texte: 'Aucune alerte ouverte' }
}
