import { urlApi } from './configApi.js'

// The 3 permissions the patient can grant (feature B).
// can_manage_stock exists in the database but is never offered (Laravel refuses it).
export const autorisationsVisibles = [
  { cle: 'can_confirm_doses', libelle: 'Peut confirmer mes prises' },
  { cle: 'can_manage_medications', libelle: 'Peut ajouter et modifier mes médicaments' },
  { cle: 'can_manage_treatments', libelle: 'Peut saisir et modifier mes traitements' },
]

export const autorisationsVides = {
  can_confirm_doses: false,
  can_manage_medications: false,
  can_manage_treatments: false,
}

/**
 * One call to /api/care-links...
 * Returns { ok, status, donnees, message } and never throws:
 * "message" is the text to show when something went wrong.
 */
export async function appelerCareLinks(token, methode = 'GET', suffixe = '', corps = null) {
  try {
    const reponse = await fetch(`${urlApi}/care-links${suffixe}`, {
      method: methode,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(corps ? { 'Content-Type': 'application/json' } : {}),
      },
      body: corps ? JSON.stringify(corps) : undefined,
    })

    const donnees = await reponse.json().catch(() => null)

    let message = ''
    if (!reponse.ok) {
      const premiereErreur = donnees?.errors && Object.values(donnees.errors)[0]?.[0]
      message = reponse.status === 429
        ? 'Trop de tentatives. Patientez une minute puis réessayez.'
        : premiereErreur ?? donnees?.message ?? `Action impossible (HTTP ${reponse.status}).`
    }

    return { ok: reponse.ok, status: reponse.status, donnees, message }
  } catch {
    return { ok: false, status: 0, donnees: null, message: 'Impossible d’obtenir une réponse de Laravel.' }
  }
}
