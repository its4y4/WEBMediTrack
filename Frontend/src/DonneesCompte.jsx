import { useState } from 'react'
import ChampMotDePasse from './ChampMotDePasse.jsx'
import { appelerCompte } from './apiCompte.js'
import { urlApi } from './configApi.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import { desactiverPush } from './notificationsPush.js'
import { construireRapport, imprimerRapport } from './rapportDonnees.js'

/*
 * "Vos données" sections of "Mon profil" (see ProfilCompte.groupesDuCompte):
 *   - SectionExport      -> GET    /api/me/export, turned into a PDF report
 *   - SectionSuppression -> DELETE /api/me         (patient and tutor only)
 * Laravel checks everything again (password, role); these screens only explain and ask.
 */

// What disappears, in plain words, depending on the role
const effacementsParRole = {
  patient: [
    'vos médicaments, traitements et horaires ;',
    'votre historique de prises, vos alertes et votre journal ;',
    'l’accès de vos accompagnants et superviseurs (ils seront prévenus).',
  ],
  tutor: [
    'vos accompagnements : les patients seront prévenus que vous ne les accompagnez plus ;',
    'ce que vous avez fait pour eux reste dans leur historique, sans votre nom.',
  ],
}

// Reads the export with the token (a simple link cannot send the Authorization header)
async function lireExport(token) {
  try {
    const reponse = await fetch(`${urlApi}/me/export`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    })
    if (!reponse.ok) {
      return {
        erreur: reponse.status === 429
          ? 'Trop de tentatives. Patientez une minute puis réessayez.'
          : 'Export impossible. Réessayez dans un instant.',
      }
    }
    return { donnees: await reponse.json() }
  } catch {
    return { erreur: 'Impossible de contacter Laravel. Vérifiez que le serveur est démarré.' }
  }
}

export function SectionExport({ token }) {
  const { t, langue, locale } = useLangue()
  const [etat, setEtat] = useState({ enCours: false, ton: '', message: '' })

  async function exporter() {
    setEtat({ enCours: true, ton: '', message: '' })
    const { donnees, erreur } = await lireExport(token)

    if (erreur) {
      setEtat({ enCours: false, ton: 'danger', message: erreur })
      return
    }

    const jour = String(donnees.exporte_le ?? new Date().toISOString()).slice(0, 10)
    imprimerRapport(construireRapport(donnees, { t, langue, locale }), `MediTrack - ${t('Mes données')} - ${jour}`)
    setEtat({ enCours: false, ton: 'succes', message: 'Dans la fenêtre d’impression, choisissez « Enregistrer au format PDF ».' })
  }

  return (
    <div className="compte-formulaire">
      <p className="compte-explication">
        {t('Un document clair avec votre compte, vos médicaments, vos traitements, l’historique de vos prises, vos alertes et les personnes qui vous accompagnent.')}
      </p>
      <div>
        <button className="mt-btn mt-btn--primaire" type="button" onClick={exporter} disabled={etat.enCours}>
          <IconeMediTrack nom="telecharger" />
          {t(etat.enCours ? 'Préparation…' : 'Télécharger en PDF')}
        </button>
      </div>
      {etat.message && (
        <p className="mt-alerte" data-ton={etat.ton} role={etat.ton === 'danger' ? 'alert' : 'status'}>
          <IconeMediTrack nom={etat.ton === 'succes' ? 'confirmee' : 'alerte'} />
          <span>{t(etat.message)}</span>
        </p>
      )}
    </div>
  )
}

export function SectionSuppression({ token, utilisateur, role, compteSupprime }) {
  const { t } = useLangue()
  const [ouvert, setOuvert] = useState(false)
  const [compris, setCompris] = useState(false)
  const [suppression, setSuppression] = useState({ enCours: false, message: '', erreur: '' })
  const peutSupprimer = role === 'patient' || role === 'tutor'

  function fermer() {
    setOuvert(false)
    setCompris(false)
    setSuppression({ enCours: false, message: '', erreur: '' })
  }

  async function supprimer(evenement) {
    evenement.preventDefault()
    const motDePasse = new FormData(evenement.currentTarget).get('current_password')
    setSuppression({ enCours: true, message: '', erreur: '' })

    const resultat = await appelerCompte('/me', { methode: 'DELETE', token, corps: { current_password: motDePasse } })

    if (!resultat.ok) {
      setSuppression({
        enCours: false,
        message: resultat.erreurs?.current_password ? '' : resultat.message,
        erreur: resultat.erreurs?.current_password?.[0] ?? '',
      })
      return
    }

    // The account is gone: forget it in this browser too
    await desactiverPush(null).catch(() => {}) // Laravel already deleted the subscription
    try {
      window.localStorage.removeItem(`meditrack-preferences-patient-${utilisateur?.id}`)
    } catch { /* storage unavailable */ }
    compteSupprime?.()
  }

  if (!peutSupprimer) {
    return (
      <p className="compte-explication">
        {t('Les comptes superviseurs sont gérés par l’administrateur de MediTrack. Contactez-le pour fermer votre compte.')}
      </p>
    )
  }

  if (!ouvert) {
    return (
      <div className="compte-formulaire compte-zone-sensible">
        <p className="compte-explication">
          {t('La suppression est définitive : vos informations seront effacées et ne pourront pas être récupérées.')}
        </p>
        <div>
          <button className="mt-btn mt-btn--danger" type="button" onClick={() => setOuvert(true)}>
            <IconeMediTrack nom="corbeille" />
            {t('Supprimer mon compte…')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <form className="compte-formulaire compte-suppression compte-zone-sensible" onSubmit={supprimer} noValidate>
      <div className="compte-suppression-liste">
        <p><strong>{t('Seront effacés définitivement :')}</strong></p>
        <ul>
          {effacementsParRole[role].map((ligne) => <li key={ligne}>{t(ligne)}</li>)}
        </ul>
        <p>{t('Conseil : téléchargez d’abord vos données si vous souhaitez les garder.')}</p>
      </div>

      <ChampMotDePasse
        id="suppression-mot-de-passe"
        name="current_password"
        libelle="Mot de passe actuel"
        autoComplete="current-password"
        erreur={suppression.erreur}
      />

      <label className="compte-suppression-accord">
        <input type="checkbox" checked={compris} onChange={(evenement) => setCompris(evenement.target.checked)} />
        <span>{t('Je comprends que cette suppression est définitive.')}</span>
      </label>

      {suppression.message && (
        <p className="mt-alerte" data-ton="danger" role="alert">
          <IconeMediTrack nom="alerte" />
          <span>{t(suppression.message)}</span>
        </p>
      )}

      <div className="compte-suppression-actions">
        <button className="mt-btn mt-btn--danger" type="submit" disabled={!compris || suppression.enCours}>
          {t(suppression.enCours ? 'Suppression…' : 'Supprimer définitivement')}
        </button>
        <button className="mt-btn mt-btn--secondaire" type="button" onClick={fermer} disabled={suppression.enCours}>
          {t('Annuler')}
        </button>
      </div>
    </form>
  )
}
