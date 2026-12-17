import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import { priseConfirmeeEnRetard } from './retardPrise.js'
import { urlApi } from './configApi.js'

const statuts = {
  taken: 'Confirmée',
  missed: 'Sans réponse',
  skipped: 'Non prise',
}

function afficherDateHeure(dateHeure, t) {
  const date = dateHeure.slice(0, 10).split('-').reverse().join('/')
  const heure = dateHeure.slice(11, 16)
  return `${date} ${t('à')} ${heure}`
}

export default function HistoriquePrises({ token, retournerTableauDeBord }) {
  const { t } = useLangue()
  const [page, setPage] = useState(1)
  const [historique, setHistorique] = useState(null)
  const [message, setMessage] = useState('Chargement de l’historique…')

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerHistorique() {
      try {
        const reponse = await fetch(`${urlApi}/doses/history?page=${page}`, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          setMessage([404, 405].includes(reponse.status)
            ? 'L’historique des prises est indisponible avec cette version de l’API.'
            : `Chargement impossible (HTTP ${reponse.status}).`)
          return
        }

        const resultat = await reponse.json()
        if (controleur.signal.aborted) return

        if (!Array.isArray(resultat?.data)) {
          setMessage('La réponse de Laravel contient un format inattendu.')
          return
        }

        setHistorique(resultat)
        setMessage(resultat.data.length === 0 ? 'Aucune prise enregistrée.' : '')
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    chargerHistorique()
    return () => controleur.abort()
  }, [token, page])

  function ouvrirPage(numero) {
    setHistorique(null)
    setMessage('Chargement de l’historique…')
    setPage(numero)
  }

  return (
    <main className="accueil">
      <h1>{t('Historique des prises')}</h1>

      <button type="button" onClick={retournerTableauDeBord}>
        {t('Retour au tableau de bord')}
      </button>

      {message && <p role="status">{t(message)}</p>}

      {historique?.data.length > 0 && (
        <ul>
          {historique.data.map((prise) => {
            const enRetard = priseConfirmeeEnRetard(prise)
            const libelle = enRetard ? 'Confirmée en retard' : (statuts[prise.status] ?? prise.status)

            return (
              <li key={prise.id}>
                <strong>{prise.medication_name}</strong>
                {prise.dosage && ` (${prise.dosage})`}
                <p>{t('Prévue le')} {afficherDateHeure(prise.scheduled_at, t)}</p>
                <p>{t(libelle)}</p>

                {prise.status === 'taken' && prise.confirmed_at && (
                  <p>{t('Confirmation le')} {afficherDateHeure(prise.confirmed_at, t)}</p>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {historique && historique.last_page > 1 && (
        <nav aria-label={t('Pages de l’historique')}>
          <button
            type="button"
            disabled={page === 1}
            onClick={() => ouvrirPage(page - 1)}
          >
            {t('Précédent')}
          </button>

          <span> {t('Page')} {historique.current_page} {t('sur')} {historique.last_page} </span>

          <button
            type="button"
            disabled={page >= historique.last_page}
            onClick={() => ouvrirPage(page + 1)}
          >
            {t('Suivant')}
          </button>
        </nav>
      )}
    </main>
  )
}
