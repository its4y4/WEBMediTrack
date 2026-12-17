import { useState } from 'react'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'

export default function ModifierTraitement({ token, traitement, retournerListe, traitementModifie }) {
  const { t } = useLangue()
  const [frequence, setFrequence] = useState(String(traitement.interval_days))
  const [quantite, setQuantite] = useState(String(traitement.quantity_per_dose))
  const [horaires, setHoraires] = useState(() =>
    traitement.intake_times?.length > 0
      ? traitement.intake_times.map((heure) => heure.slice(0, 5))
      : ['']
  )
  const [message, setMessage] = useState('')
  const [enCours, setEnCours] = useState(false)

  async function enregistrer(event) {
    event.preventDefault()
    if (enCours) return

    setEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch(`${urlApi}/schedules/${traitement.id}`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          interval_days: Number(frequence),
          quantity_per_dose: quantite,
          intake_times: horaires,
        }),
      })

      const resultat = await reponse.json().catch(() => null)

      if (!reponse.ok) {
        const erreurs = Object.values(resultat?.errors ?? {}).flat()
        setMessage(erreurs[0] || resultat?.message || `Modification impossible (HTTP ${reponse.status}).`)
        return
      }

      if (!resultat?.data) {
        setMessage('La réponse de Laravel contient un format inattendu.')
        return
      }

      traitementModifie(resultat.data)
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <main className="accueil">
      <h1>{t('Modifier le traitement')}</h1>
      <p>{traitement.medication_name}</p>

      <form onSubmit={enregistrer}>
        <fieldset disabled={enCours}>
          <legend>{t('Paramètres de la planification')}</legend>

          <p>
            <label>
              {t('Fréquence en jours')}{' '}
              <input
                type="number"
                min="1"
                max="255"
                step="1"
                required
                value={frequence}
                onChange={(event) => setFrequence(event.target.value)}
              />
            </label>
          </p>

          <p>
            <label>
              {t('Quantité par prise')}{' '}
              <input
                type="number"
                min="0.01"
                max="999999.99"
                step="0.01"
                required
                value={quantite}
                onChange={(event) => setQuantite(event.target.value)}
              />{' '}
              {t(traitement.stock_unit)}
            </label>
          </p>

          {horaires.map((heure, index) => (
            <p key={index}>
              <label>
                {t('Horaire')} {index + 1}{' '}
                <input
                  type="time"
                  required
                  value={heure}
                  onChange={(event) => {
                    const valeur = event.target.value
                    setHoraires((liste) => liste.map((element, position) =>
                      position === index ? valeur : element
                    ))
                  }}
                />
              </label>
              {horaires.length > 1 && (
                <button
                  type="button"
                  aria-label={`${t('Retirer l’horaire')} ${index + 1}`}
                  onClick={() => setHoraires((liste) => liste.filter((_, position) => position !== index))}
                >
                  {t('Retirer')}
                </button>
              )}
            </p>
          ))}

          <button type="button" onClick={() => setHoraires((liste) => [...liste, ''])}>
            {t('Ajouter un horaire')}
          </button>
        </fieldset>

        {message && <p role="alert">{t(message)}</p>}

        <button type="submit" disabled={enCours}>
          {t(enCours ? 'Enregistrement…' : 'Enregistrer')}
        </button>
        <button type="button" disabled={enCours} onClick={retournerListe}>
          {t('Retour aux traitements')}
        </button>
      </form>
    </main>
  )
}
