import { useCallback, useEffect, useState } from 'react'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import { appelerCareLinks, autorisationsVisibles } from './apiAccompagnants.js'
import './Accompagnants.css'

// Same permissions, written from the tutor's point of view
const libellesTuteur = {
  can_confirm_doses: 'Confirmer ses prises',
  can_manage_medications: 'Ajouter et modifier ses médicaments',
  can_manage_treatments: 'Saisir et modifier ses traitements',
  can_manage_stock: 'Ajouter du stock (nouvelle boîte)',
}

function ListeAutorisations({ permissions }) {
  const { t } = useLangue()
  const accordees = autorisationsVisibles.filter(({ cle }) => permissions[cle])

  if (accordees.length === 0) {
    return <p className="accompagnants-explication">{t('Consultation uniquement.')}</p>
  }

  return (
    <ul className="accompagnants-droits">
      {accordees.map(({ cle }) => <li key={cle}>{t(libellesTuteur[cle])}</li>)}
    </ul>
  )
}

/**
 * Tutor side of feature B: answer invitations, and stop accompanying a patient.
 * "changement" tells the parent to reload the patient list after an action.
 * The permissions are chosen by the patient only: here they are read-only.
 */
// afficherGestion=false: the home page shows permissions and "stop" inside each patient card instead
// afficherVide: the Invitations page says so when there is nothing to answer
export default function InvitationsAccompagnement({ token, changement, afficherGestion = true, afficherVide = false }) {
  const { t } = useLangue()
  const [liens, setLiens] = useState(null)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')
  const [enCours, setEnCours] = useState(null)
  const [confirmerFin, setConfirmerFin] = useState(null)

  const recharger = useCallback(async () => {
    const resultat = await appelerCareLinks(token)

    if (resultat.ok && Array.isArray(resultat.donnees?.data?.links)) {
      setLiens(resultat.donnees.data.links)
      setErreur('')
    } else {
      setErreur(resultat.message || 'La réponse de Laravel contient un format inattendu.')
    }
  }, [token])

  useEffect(() => {
    // Loading data from Laravel when the page opens
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recharger()
  }, [recharger])

  async function agir(lien, action, texteReussite) {
    setEnCours(lien.id)
    setErreur('')
    setMessage('')
    const resultat = await appelerCareLinks(token, 'POST', `/${lien.id}/${action}`)
    setEnCours(null)
    setConfirmerFin(null)

    if (!resultat.ok) {
      setErreur(resultat.message)
      return
    }

    setMessage(texteReussite)
    await recharger()
    changement?.()
  }

  const invitations = liens?.filter((lien) => lien.status === 'pending') ?? []
  const actifs = liens?.filter((lien) => lien.status === 'active') ?? []

  return (
    <div className="accompagnants">
      {message && <p role="status" className="accompagnants-message">{t(message)}</p>}
      {erreur && <p role="alert">{t(erreur)}</p>}

      {afficherVide && liens !== null && invitations.length === 0 && (
        <div className="mt-vide">
          <IconeMediTrack nom="notifications" />
          <strong>{t('Aucune invitation en attente.')}</strong>
          <p>{t('Quand une personne vous invite depuis son espace « Mes accompagnants », son invitation apparaît ici.')}</p>
        </div>
      )}

      {invitations.length > 0 && (
        <section className="tableau-carte" aria-labelledby="tuteur-invitations">
          <h2 id="tuteur-invitations">{t('Invitations reçues')}</h2>

          <ul className="accompagnants-liste">
            {invitations.map((lien) => (
              <li key={lien.id} className="accompagnants-carte">
                <strong><bdi>{lien.patient.name}</bdi></strong>
                <p>{t('vous invite à l’accompagner, avec ces autorisations :')}</p>
                <ListeAutorisations permissions={lien.permissions} />

                <div className="accompagnants-actions">
                  <button
                    type="button"
                    className="accompagnants-bouton-principal"
                    onClick={() => agir(lien, 'accept', 'Invitation acceptée.')}
                    disabled={enCours !== null}
                  >
                    {t('Accepter')}
                  </button>
                  <button
                    type="button"
                    onClick={() => agir(lien, 'decline', 'Invitation refusée.')}
                    disabled={enCours !== null}
                  >
                    {t('Refuser')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {afficherGestion && actifs.length > 0 && (
        <details className="tableau-carte accompagnants-gestion">
          <summary>{t('Mes accompagnements et autorisations')}</summary>

          <ul className="accompagnants-liste">
            {actifs.map((lien) => (
              <li key={lien.id} className="accompagnants-carte">
                <strong><bdi>{lien.patient.name}</bdi></strong>
                <ListeAutorisations permissions={lien.permissions} />

                <div className="accompagnants-actions">
                  {confirmerFin !== lien.id && (
                    <button
                      type="button"
                      className="accompagnants-bouton-fin"
                      onClick={() => setConfirmerFin(lien.id)}
                      disabled={enCours !== null}
                    >
                      {t('Arrêter l’accompagnement')}
                    </button>
                  )}

                  {confirmerFin === lien.id && (
                    <span className="accompagnants-confirmation" role="group" aria-label={t('Confirmation')}>
                      {t('Confirmer ?')}
                      <button
                        type="button"
                        className="accompagnants-bouton-fin"
                        onClick={() => agir(lien, 'revoke', 'Vous n’accompagnez plus ce patient.')}
                        disabled={enCours !== null}
                      >
                        {t('Oui')}
                      </button>
                      <button type="button" onClick={() => setConfirmerFin(null)} disabled={enCours !== null}>
                        {t('Non')}
                      </button>
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
