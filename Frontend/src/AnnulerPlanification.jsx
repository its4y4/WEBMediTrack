import { useState } from 'react'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'

export default function AnnulerPlanification({
  token,
  traitement,
  planificationAnnulee,
}) {
  const { t } = useLangue()
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState('')

  async function annuler() {
    const confirmation = window.confirm(
      t('Retirer définitivement cette planification de « {nom} » ?', { nom: traitement.medication_name })
    )
    if (!confirmation) return

    setEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch(
        `${urlApi}/schedules/${traitement.id}`,
        {
          method: 'DELETE',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (!reponse.ok) {
        const resultat = await reponse.json().catch(() => null)
        setMessage(
          resultat?.message ?? `Annulation impossible (HTTP ${reponse.status}).`
        )
        return
      }

      planificationAnnulee(traitement.id)
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div>
      <button type="button" className="mt-btn mt-btn--danger mt-btn--petit" onClick={annuler} disabled={enCours}>
        {t(enCours ? 'Annulation…' : 'Annuler la planification')}
      </button>

      {message && <p className="mt-alerte" data-ton="danger" role="alert">{t(message)}</p>}
    </div>
  )
}
