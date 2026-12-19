import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'

function afficherDate(date) {
  return date.split('-').reverse().join('/')
}

export default function IndicateurObservance({ token, recevoirIndicateur }) {
  const { locale, t } = useLangue()
  const [indicateur, setIndicateur] = useState(null)
  const [message, setMessage] = useState('Chargement de l’indicateur…')

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerObservance() {
      try {
        const reponse = await fetch(`${urlApi}/doses/adherence`, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          setMessage([404, 405].includes(reponse.status)
            ? 'L’indicateur d’observance est indisponible avec cette version de l’API.'
            : `Chargement impossible (HTTP ${reponse.status}).`)
          return
        }

        const resultat = await reponse.json()
        if (controleur.signal.aborted) return

        setIndicateur(resultat.data)
        recevoirIndicateur?.(resultat.data)
        setMessage('')
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    chargerObservance()
    return () => controleur.abort()
  }, [token, recevoirIndicateur])

  return (
    <section>
      <h2>{t('Observance sur 7 jours')}</h2>

      {message && <p role="status">{t(message)}</p>}

      {indicateur && (
        <>
          <p>
            {t('Du {debut} au {fin}', {
              debut: afficherDate(indicateur.start_date),
              fin: afficherDate(indicateur.end_date),
            })}
          </p>

          {indicateur.rate === null ? (
            <p>{t('Aucune prise renseignée sur cette période.')}</p>
          ) : (
            <>
              <p><strong>{indicateur.rate.toLocaleString(locale)} %</strong></p>
              <p>
                {t('{confirmees} prise(s) confirmée(s) sur {total} renseignée(s)', {
                  confirmees: indicateur.confirmed,
                  total: indicateur.total,
                })}
              </p>
            </>
          )}
        </>
      )}
      {indicateur && (
        <div>
          <h3>{t('Oublis répétés')}</h3>

          {indicateur.repeated_misses?.length > 0 ? (
            <ul>
              {indicateur.repeated_misses.map((oubli) => (
                <li key={oubli.intake_time}>
                  <strong dir="ltr">{oubli.intake_time}</strong>
                  {' · '}
                  {t('Oubli signalé sur {jours} jours', { jours: oubli.missed_days })}
                </li>
              ))}
            </ul>
          ) : (
            <p>{t('Aucun horaire avec des oublis répétés sur cette période.')}</p>
          )}
        </div>
      )}
    </section>
  )
}
