import { urlApi } from './configApi.js'

function minutePrise(date) {
  if (typeof date !== 'string') return null

  const horodatage = date.trim().replace(' ', 'T')
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(horodatage)) return null

  const aUnFuseau = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(horodatage)
  // Les dates SQL sont comparées dans un repère commun, sans le fuseau du navigateur.
  const millisecondes = Date.parse(aUnFuseau ? horodatage : `${horodatage}Z`)
  return Number.isFinite(millisecondes) ? Math.floor(millisecondes / 60_000) : null
}

export function priseConfirmeeEnRetard(prise) {
  if (prise.status !== 'taken') return false

  const minutePrevue = minutePrise(prise.scheduled_at)
  const minuteReelle = minutePrise(prise.confirmed_at)

  return minutePrevue !== null && minuteReelle !== null && minuteReelle > minutePrevue
}

export async function completerHeuresConfirmation(prises, token, signal) {
  const prisesSansHeure = prises.filter((prise) => prise.status === 'taken' && !prise.confirmed_at)
  if (prisesSansHeure.length === 0) return prises

  const ids = new Set(prisesSansHeure.map((prise) => String(prise.id)))
  const premierJour = prisesSansHeure.map((prise) => prise.scheduled_at.slice(0, 10)).sort()[0]
  const heures = new Map()
  let page = 1
  let dernierePage = 1

  try {
    while (ids.size > 0 && page <= dernierePage) {
      const reponse = await fetch(`${urlApi}/doses/history?page=${page}`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal,
      })

      if (!reponse.ok || signal?.aborted) break

      const historique = await reponse.json()
      if (!Array.isArray(historique?.data) || historique.data.length === 0) break

      for (const prise of historique.data) {
        const id = String(prise.id)
        if (ids.delete(id)) heures.set(id, prise.confirmed_at)
      }

      const jourLePlusAncien = historique.data.at(-1).scheduled_at.slice(0, 10)
      if (jourLePlusAncien < premierJour) break

      dernierePage = historique.last_page
      page += 1
    }
  } catch {
    // Une erreur de lecture de l’historique ne doit pas masquer le planning.
  }

  return prises.map((prise) => {
    const heure = heures.get(String(prise.id))
    return heure ? { ...prise, confirmed_at: heure } : prise
  })
}
