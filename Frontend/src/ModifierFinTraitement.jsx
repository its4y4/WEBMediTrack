import { useState } from 'react'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'

export default function ModifierFinTraitement({ token, traitement, traitementModifie }) {
  const { t } = useLangue()
  const [ouvert, setOuvert] = useState(false)
  const [dateFin, setDateFin] = useState('')
  const [message, setMessage] = useState('')
  const [enCours, setEnCours] = useState(false)

  function ouvrirFormulaire() {
    setDateFin(traitement.end_date?.slice(0, 10) ?? '')
    setMessage('')
    setOuvert(true)
  }

  async function enregistrer(event) {
    event.preventDefault()
    if (enCours) return

    setEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch(`${urlApi}/schedules/${traitement.id}/end-date`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ end_date: dateFin || null }),
      })

      const resultat = await reponse.json().catch(() => null)

      if (!reponse.ok) {
        setMessage(resultat?.errors?.end_date?.[0] || resultat?.message || `Modification impossible (HTTP ${reponse.status}).`)
        return
      }

      if (resultat?.data?.end_date === undefined) {
        setMessage('La réponse de Laravel contient un format inattendu.')
        return
      }

      traitementModifie(resultat.data)
      setOuvert(false)
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setEnCours(false)
    }
  }

  if (!ouvert) {
    return (
      <button type="button" onClick={ouvrirFormulaire}>
        {t('Modifier la date de fin')}
      </button>
    )
  }

  return (
    <form onSubmit={enregistrer}>
      <p>
        <label>
          {t('Date de fin')}{' '}
          <input
            type="date"
            value={dateFin}
            onChange={(event) => setDateFin(event.target.value)}
            disabled={enCours}
          />
        </label>
      </p>
      <p>{t('Laisse le champ vide pour retirer la date de fin.')}</p>

      {message && <p role="alert">{t(message)}</p>}

      <button type="submit" disabled={enCours}>
        {t(enCours ? 'Enregistrement…' : 'Enregistrer')}
      </button>
      <button type="button" disabled={enCours} onClick={() => setOuvert(false)}>
        {t('Fermer')}
      </button>
    </form>
  )
}
