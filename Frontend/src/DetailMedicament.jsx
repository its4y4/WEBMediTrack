import { useEffect, useState } from 'react'
import { urlApi } from './apiMedicaments.js'
import { utiliserLangue } from './langue.js'

const types = {
  initial: 'Stock initial',
  refill: 'Réapprovisionnement',
  intake: 'Consommation',
  reversal: 'Annulation de mouvement',
  correction: 'Correction',
}

function afficherDateHeure(dateHeure, t) {
  const date = dateHeure.slice(0, 10).split('-').reverse().join('/')
  const heure = dateHeure.slice(11, 16)
  return `${date} ${t('à')} ${heure}`
}

export default function DetailMedicament({ token, apiParPatient, medicamentId, retournerListe }) {
  const { locale, t } = utiliserLangue()
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState(null)
  const [message, setMessage] = useState('Chargement de la fiche…')

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerFiche() {
      try {
        const chemin = apiParPatient
          ? `/medications/${medicamentId}`
          : `/stock/${medicamentId}/movements?page=${page}`
        const reponse = await fetch(urlApi + chemin, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          setMessage(`Chargement impossible (HTTP ${reponse.status}).`)
          return
        }

        const resultat = await reponse.json()
        if (controleur.signal.aborted) return

        const medication = apiParPatient ? resultat?.data : resultat?.medication
        const movements = apiParPatient ? null : resultat?.movements
        if (!medication || (!apiParPatient && !Array.isArray(movements?.data))) {
          setMessage('La réponse de Laravel contient un format inattendu.')
          return
        }

        setDetail({ medication, movements })
        setMessage('')
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    chargerFiche()
    return () => controleur.abort()
  }, [token, apiParPatient, medicamentId, page])

  function ouvrirPage(numero) {
    setDetail(null)
    setMessage('Chargement de la fiche…')
    setPage(numero)
  }

  const medicament = detail?.medication
  const mouvements = detail?.movements

  return (
    <main className="accueil">
      <h1>{medicament ? <bdi>{medicament.name}</bdi> : t('Détail du médicament')}</h1>

      <button type="button" onClick={retournerListe}>
        {t('Retour à mes médicaments')}
      </button>

      {message && <p role="status">{t(message)}</p>}

      {detail && (
        <>
          {medicament.dosage && <p>{t('Dosage indiqué')} {medicament.dosage}</p>}
          <p>
            {t('Stock restant')} {Number(medicament.current_stock).toLocaleString(locale)}{' '}
            {t(medicament.stock_unit)}
          </p>
          <p>
            {t('Autonomie estimée')}{' '}
            {medicament.estimated_days == null
              ? t('Indisponible')
              : new Intl.NumberFormat(locale, {
                  style: 'unit',
                  unit: 'day',
                  unitDisplay: 'long',
                  maximumFractionDigits: 1,
               }).format(medicament.estimated_days)}
           </p>
          <p>
            {t('Seuil de stock faible')} {Number(medicament.minimum_threshold).toLocaleString(locale)}{' '}
            {t(medicament.stock_unit)}
          </p>

          <h2>{t('Mouvements de stock')}</h2>

          {!mouvements && <p>{t('Les mouvements de stock sont indisponibles avec cette version de l’API.')}</p>}

          {mouvements?.data.length === 0 && (
            <p>{t('Aucun mouvement enregistré.')}</p>
          )}

          {mouvements?.data.length > 0 && (
            <ul>
              {mouvements.data.map((mouvement) => {
                const quantite = Number(mouvement.quantity_change)

                return (
                  <li key={mouvement.id}>
                    <strong>{t(types[mouvement.type] ?? mouvement.type)}</strong>
                    <p>{afficherDateHeure(mouvement.moved_at, t)}</p>
                    <p>
                      {quantite > 0 ? '+' : ''}
                      {quantite.toLocaleString(locale)}{' '}
                      {t(medicament.stock_unit)}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}

          {mouvements?.last_page > 1 && (
            <nav aria-label={t('Pages des mouvements de stock')}>
              <button
                type="button"
                disabled={page === 1}
                onClick={() => ouvrirPage(page - 1)}
              >
                {t('Précédent')}
              </button>
              <span> {t('Page')} {mouvements.current_page} {t('sur')} {mouvements.last_page} </span>
              <button
                type="button"
                disabled={page >= mouvements.last_page}
                onClick={() => ouvrirPage(page + 1)}
              >
                {t('Suivant')}
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  )
}
