import { urlApi } from './configApi.js'

/**
 * Account calls (3 roles): profile, password change, forgotten password.
 * Returns { ok, status, donnees, message, erreurs } and never throws.
 *   message : one sentence to show when something went wrong (or Laravel's success message)
 *   erreurs : Laravel's validation errors per field, e.g. { current_password: ['…'] }
 */
export async function appelerCompte(chemin, { methode = 'POST', corps = null, token = null } = {}) {
  try {
    const reponse = await fetch(`${urlApi}${chemin}`, {
      method: methode,
      headers: {
        Accept: 'application/json',
        ...(corps ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: corps ? JSON.stringify(corps) : undefined,
    })

    const donnees = await reponse.json().catch(() => null)
    const erreurs = donnees?.errors ?? {}
    const premiereErreur = Object.values(erreurs)[0]?.[0]

    let message = donnees?.message ?? ''
    if (!reponse.ok) {
      message = reponse.status === 429
        ? 'Trop de tentatives. Patientez une minute puis réessayez.'
        : premiereErreur ?? donnees?.message ?? `Action impossible (HTTP ${reponse.status}).`
    }

    return { ok: reponse.ok, status: reponse.status, donnees, message, erreurs }
  } catch {
    return {
      ok: false,
      status: 0,
      donnees: null,
      message: 'Impossible de contacter Laravel. Vérifiez que le serveur est démarré.',
      erreurs: {},
    }
  }
}
