import { urlApi } from './configApi.js'

export { urlApi } // kept so existing imports from this file still work

export function cheminMedicamentsDuPatient(idPatient) {
  return `/patients/${encodeURIComponent(idPatient)}/medications`
}

export async function lireMedicaments({ token, idPatient, signal }) {
  const options = {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    signal,
  }

  let apiParPatient = Boolean(idPatient)
  let reponse

  if (apiParPatient) {
    reponse = await fetch(urlApi + cheminMedicamentsDuPatient(idPatient), options)
    // Les anciennes versions de MediTrack fournissent la liste via /stock.
    apiParPatient = reponse.status !== 404
  }

  if (!apiParPatient) {
    reponse = await fetch(`${urlApi}/stock`, options)
  }

  if (!reponse.ok) {
    return { reponse, apiParPatient, medicaments: null }
  }

  const resultat = await reponse.json()
  const medicaments = Array.isArray(resultat?.data)
    ? resultat.data
        .filter((medicament) => medicament.status !== 'inactive')
        .map((medicament) => ({
          ...medicament,
          stock_low: medicament.is_low_stock ?? medicament.stock_low,
        }))
    : null

  return { reponse, apiParPatient, medicaments }
}
