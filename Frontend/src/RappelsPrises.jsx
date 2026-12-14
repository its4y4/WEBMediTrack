import { useEffect, useState } from 'react'
import { utiliserLangue } from './langue.js'

export default function RappelsPrises({ token }) {
  const { t } = utiliserLangue()
  const [rappels, setRappels] = useState([])
  const [message, setMessage] = useState('Chargement des rappels…')

  useEffect(() => {
    const controleur = new AbortController()
    let minuteur

    async function chargerRappels() {
      try {
        const reponse = await fetch('http://127.0.0.1:8000/api/schedules/today', {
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

        const prisesDues = resultat.data.filter(
          (prise) => prise.status === 'pending' && prise.can_mark_missed
        )

        setRappels(prisesDues)
        setMessage('')
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible de charger les rappels depuis Laravel.')
        }
      } finally {
        if (!controleur.signal.aborted) {
          minuteur = window.setTimeout(chargerRappels, 30_000)
        }
      }
    }

    chargerRappels()

    return () => {
      controleur.abort()
      window.clearTimeout(minuteur)
    }
  }, [token])

  return (
    <section>
      <h2>{t('Rappels de prise')}</h2>

      <div aria-live="polite">
        {message && <p>{t(message)}</p>}

        {!message && rappels.length === 0 && <p>{t('Aucun rappel en cours.')}</p>}

        {!message && rappels.length > 0 && (
          <ul>
            {rappels.map((prise) => (
              <li key={prise.id}>
                <strong dir="ltr">{prise.scheduled_at.slice(11, 16)}</strong>
                {' · '}
                {prise.medication_name}
                {prise.dosage && ` (${prise.dosage})`}
                {' · '}{t('À confirmer')}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
