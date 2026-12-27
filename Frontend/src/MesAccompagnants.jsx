import { useCallback, useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import { appelerCareLinks, autorisationsVides, autorisationsVisibles } from './apiAccompagnants.js'
import './Accompagnants.css'

const statuts = {
  pending: 'En attente de réponse',
  active: 'Actif',
}

/**
 * Patient page "Mes accompagnants" (feature B).
 * The patient invites a tutor by email, chooses the permissions (all off by default),
 * changes them at any time, and can end the link. Supervisors are shown read-only.
 */
export default function MesAccompagnants({ token, retournerTableauDeBord }) {
  const { t } = useLangue()

  const [liste, setListe] = useState(null)
  const [erreurListe, setErreurListe] = useState('')
  const [message, setMessage] = useState('')

  const recharger = useCallback(async () => {
    const resultat = await appelerCareLinks(token)

    if (resultat.ok && Array.isArray(resultat.donnees?.data?.tutors)) {
      setListe(resultat.donnees.data)
      setErreurListe('')
    } else {
      setErreurListe(resultat.message || 'La réponse de Laravel contient un format inattendu.')
    }
  }, [token])

  useEffect(() => {
    // Loading data from Laravel when the page opens
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recharger()
  }, [recharger])

  return (
    <main className="accueil accompagnants mt-zone">
      <header className="accompagnants-tete">
        <div>
          <h1>{t('Mes accompagnants')}</h1>
          <p className="accompagnants-explication">
            {t('Invitez un proche à vous accompagner. Vous choisissez ce qu’il peut faire, et vous pouvez modifier ou retirer cet accès à tout moment.')}
          </p>
        </div>
        <button type="button" className="mt-btn mt-btn--secondaire" onClick={retournerTableauDeBord}>
          {t('Retour au tableau de bord')}
        </button>
      </header>

      {message && <p role="status" className="mt-alerte accompagnants-message" data-ton="succes">{t(message)}</p>}

      <div className="accompagnants-disposition">
      <div className="accompagnants-listes">
      <section aria-labelledby="accompagnants-tuteurs">
        <h2 id="accompagnants-tuteurs">{t('Mes tuteurs')}</h2>

        {erreurListe && <p role="alert">{t(erreurListe)}</p>}
        {!liste && !erreurListe && <p role="status">{t('Chargement…')}</p>}
        {liste?.tutors.length === 0 && <p>{t('Aucun tuteur pour le moment.')}</p>}

        {liste?.tutors.length > 0 && (
          <ul className="accompagnants-liste">
            {liste.tutors.map((lien) => (
              <CarteTuteur
                key={`${lien.id}-${lien.status}`}
                lien={lien}
                token={token}
                lienModifie={(texte) => {
                  setMessage(texte)
                  recharger()
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="accompagnants-superviseurs">
        <h2 id="accompagnants-superviseurs">{t('Mes superviseurs')}</h2>
        <p className="accompagnants-explication">
          {t('Un superviseur est un professionnel affecté à votre suivi. Il consulte vos informations et examine les alertes.')}
        </p>

        {liste?.supervisors.length === 0 && <p>{t('Aucun superviseur affecté.')}</p>}

        {liste?.supervisors.length > 0 && (
          <ul className="accompagnants-liste">
            {liste.supervisors.map((superviseur, index) => (
              <li key={index} className="mt-carte accompagnants-carte">
                <div className="accompagnants-entete">
                  <span className="accompagnants-initiales" aria-hidden="true">{initiales(superviseur.name)}</span>
                  <div>
                    <strong><bdi>{superviseur.name}</bdi></strong>
                    <p>{t('Superviseur')}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>

      <FormulaireInvitation
        token={token}
        invitationEnvoyee={(texte) => {
          setMessage(texte)
          recharger()
        }}
      />
      </div>
    </main>
  )
}

function initiales(nom = '') {
  return nom.split(/\s+/).filter(Boolean).slice(0, 2).map((mot) => mot[0].toUpperCase()).join('')
}

function CasesAutorisations({ valeurs, changer, desactive, prefixe }) {
  const { t } = useLangue()

  return (
    <fieldset className="accompagnants-autorisations" disabled={desactive}>
      <legend>{t('Autorisations')}</legend>
      {autorisationsVisibles.map(({ cle, libelle }) => {
        // "Médicaments" includes "stock": the stock box is then ticked and locked
        const inclus = cle === 'can_manage_stock' && valeurs.can_manage_medications
        return (
          <label key={cle} htmlFor={`${prefixe}-${cle}`} data-inclus={inclus || undefined}>
            <input
              id={`${prefixe}-${cle}`}
              type="checkbox"
              checked={inclus || valeurs[cle]}
              disabled={inclus}
              onChange={(event) => {
                const suivant = { ...valeurs, [cle]: event.target.checked }
                if (cle === 'can_manage_medications' && event.target.checked) suivant.can_manage_stock = true
                changer(suivant)
              }}
            />
            <span>
              {t(libelle)}
              {inclus && <small className="accompagnants-inclus"> {t('(inclus avec les médicaments)')}</small>}
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

function FormulaireInvitation({ token, invitationEnvoyee }) {
  const { t } = useLangue()
  const [email, setEmail] = useState('')
  const [autorisations, setAutorisations] = useState(autorisationsVides)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  async function envoyer(event) {
    event.preventDefault()
    setEnvoi(true)
    setErreur('')

    const resultat = await appelerCareLinks(token, 'POST', '', { email: email.trim(), permissions: autorisations })
    setEnvoi(false)

    if (!resultat.ok) {
      setErreur(resultat.message)
      return
    }

    setEmail('')
    setAutorisations(autorisationsVides)
    invitationEnvoyee('Invitation envoyée. Le tuteur doit l’accepter avant d’accéder à vos informations.')
  }

  return (
    <form className="mt-carte accompagnants-formulaire" onSubmit={envoyer}>
      <h2>{t('Inviter un tuteur')}</h2>

      <div className="mt-champ">
      <label htmlFor="accompagnants-email">{t('Adresse e-mail de son compte tuteur MediTrack')}</label>
      <input
        id="accompagnants-email"
        type="email"
        required
        maxLength={255}
        autoComplete="off"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      </div>

      <CasesAutorisations
        valeurs={autorisations}
        changer={setAutorisations}
        desactive={envoi}
        prefixe="invitation"
      />

      {erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(erreur)}</p>}

      <button type="submit" className="mt-btn mt-btn--primaire mt-btn--bloc" disabled={envoi}>
        {t(envoi ? 'Envoi…' : 'Envoyer l’invitation')}
      </button>
    </form>
  )
}

function CarteTuteur({ lien, token, lienModifie }) {
  const { t } = useLangue()
  const [autorisations, setAutorisations] = useState(lien.permissions)
  const [enCours, setEnCours] = useState(false)
  const [confirmerFin, setConfirmerFin] = useState(false)
  const [erreur, setErreur] = useState('')

  const modifie = autorisationsVisibles.some(({ cle }) => autorisations[cle] !== lien.permissions[cle])
  const enAttente = lien.status === 'pending'

  async function enregistrer() {
    setEnCours(true)
    setErreur('')
    const resultat = await appelerCareLinks(token, 'PATCH', `/${lien.id}/permissions`, { permissions: autorisations })
    setEnCours(false)

    if (!resultat.ok) {
      setErreur(resultat.message)
      return
    }

    lienModifie('Autorisations enregistrées.')
  }

  async function terminer() {
    setEnCours(true)
    setErreur('')
    const resultat = await appelerCareLinks(token, 'POST', `/${lien.id}/revoke`)
    setEnCours(false)

    if (!resultat.ok) {
      setErreur(resultat.message)
      setConfirmerFin(false)
      return
    }

    lienModifie(enAttente ? 'Invitation annulée.' : 'Accès retiré. Ce tuteur ne voit plus vos informations.')
  }

  return (
    <li className="mt-carte accompagnants-carte">
      <div className="accompagnants-entete">
        <span className="accompagnants-initiales" aria-hidden="true">{initiales(lien.tutor.name)}</span>
        <div>
          <strong><bdi>{lien.tutor.name}</bdi></strong>
          <p><bdi>{lien.tutor.email}</bdi></p>
        </div>
        <span className={`accompagnants-statut est-${lien.status}`}>{t(statuts[lien.status] ?? lien.status)}</span>
      </div>

      <CasesAutorisations
        valeurs={autorisations}
        changer={setAutorisations}
        desactive={enCours}
        prefixe={`lien-${lien.id}`}
      />

      {erreur && <p className="mt-alerte" data-ton="danger" role="alert">{t(erreur)}</p>}

      <div className="accompagnants-actions">
        <button type="button" className="mt-btn mt-btn--primaire mt-btn--petit" onClick={enregistrer} disabled={!modifie || enCours}>
          {t('Enregistrer les autorisations')}
        </button>

        {!confirmerFin && (
          <button type="button" className="mt-btn mt-btn--discret mt-btn--petit accompagnants-bouton-fin" onClick={() => setConfirmerFin(true)} disabled={enCours}>
            {t(enAttente ? 'Annuler l’invitation' : 'Retirer l’accès')}
          </button>
        )}

        {confirmerFin && (
          <span className="accompagnants-confirmation" role="group" aria-label={t('Confirmation')}>
            {t('Confirmer ?')}
            <button type="button" className="mt-btn mt-btn--danger mt-btn--petit" onClick={terminer} disabled={enCours}>
              {t('Oui')}
            </button>
            <button type="button" className="mt-btn mt-btn--secondaire mt-btn--petit" onClick={() => setConfirmerFin(false)} disabled={enCours}>
              {t('Non')}
            </button>
          </span>
        )}
      </div>
    </li>
  )
}
