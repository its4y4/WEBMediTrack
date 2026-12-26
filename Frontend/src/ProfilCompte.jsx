import { useRef, useState } from 'react'
import ChampMotDePasse from './ChampMotDePasse.jsx'
import DonneesCompte from './DonneesCompte.jsx'
import { appelerCompte } from './apiCompte.js'
import { AvatarMediTrack, IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import './ProfilCompte.css'

/*
 * Account section of "Mon profil", the same for the 3 roles:
 *   1. personal information (name, phone, language) -> PATCH /api/me
 *   2. password change                              -> PUT /api/me/password
 *   3-4. export my data / delete my account         -> DonneesCompte.jsx
 * The email (login) and the role (permissions) are shown but cannot be changed here.
 */

const libellesRole = { patient: 'Patient', tutor: 'Tuteur', supervisor: 'Superviseur' }

export default function ProfilCompte({ token, utilisateur, mettreAJourUtilisateur, compteSupprime }) {
  const { t, changerLangue } = useLangue()
  const [infos, setInfos] = useState({ enCours: false, ton: '', message: '', erreurs: {} })
  const [secu, setSecu] = useState({ enCours: false, ton: '', message: '', erreurs: {} })
  const formulaireMotDePasse = useRef(null)
  const role = String(utilisateur?.role ?? '').toLowerCase()

  async function enregistrerInfos(evenement) {
    evenement.preventDefault()
    const champs = new FormData(evenement.currentTarget)
    setInfos({ enCours: true, ton: '', message: '', erreurs: {} })

    const resultat = await appelerCompte('/me', {
      methode: 'PATCH',
      token,
      corps: { name: champs.get('name'), phone: champs.get('phone'), language: champs.get('language') },
    })

    if (!resultat.ok) {
      setInfos({ enCours: false, ton: 'danger', message: resultat.message, erreurs: resultat.erreurs })
      return
    }

    const utilisateurModifie = resultat.donnees?.user
    if (utilisateurModifie) {
      mettreAJourUtilisateur?.(utilisateurModifie)
      changerLangue(utilisateurModifie.language === 'ar' ? 'ar' : 'fr') // the interface follows the account
    }
    setInfos({ enCours: false, ton: 'succes', message: 'Vos informations ont été enregistrées.', erreurs: {} })
  }

  async function changerMotDePasse(evenement) {
    evenement.preventDefault()
    const champs = new FormData(evenement.currentTarget)
    const corps = {
      current_password: champs.get('current_password'),
      password: champs.get('password'),
      password_confirmation: champs.get('password_confirmation'),
    }

    if (corps.password !== corps.password_confirmation) {
      setSecu({ enCours: false, ton: '', message: '', erreurs: { password_confirmation: ['Les deux nouveaux mots de passe ne sont pas identiques.'] } })
      return
    }

    setSecu({ enCours: true, ton: '', message: '', erreurs: {} })
    const resultat = await appelerCompte('/me/password', { methode: 'PUT', token, corps })

    if (!resultat.ok) {
      setSecu({ enCours: false, ton: 'danger', message: resultat.message, erreurs: resultat.erreurs })
      return
    }

    formulaireMotDePasse.current?.reset()
    setSecu({ enCours: false, ton: 'succes', message: resultat.message, erreurs: {} })
  }

  const erreurChamp = (etat, champ) => etat.erreurs?.[champ]?.[0] ?? ''

  return (
    <div className="compte">
      {/* ---------- 1. Personal information ---------- */}
      <section className="mt-carte compte-carte" aria-labelledby="compte-infos-titre">
        <div className="compte-identite">
          <AvatarMediTrack nom={utilisateur?.name ?? ''} />
          <div>
            <strong><bdi>{utilisateur?.name}</bdi></strong>
            <span className="compte-role">{t(libellesRole[role] ?? role)}</span>
          </div>
        </div>

        <h2 id="compte-infos-titre" className="mt-carte-titre">{t('Mes informations')}</h2>

        <form className="compte-formulaire" onSubmit={enregistrerInfos} key={utilisateur?.id}>
          <label className="mt-champ">
            {t('Nom complet')}
            <input
              name="name"
              type="text"
              defaultValue={utilisateur?.name ?? ''}
              autoComplete="name"
              dir="auto"
              required
              minLength={2}
              maxLength={255}
              aria-invalid={erreurChamp(infos, 'name') ? true : undefined}
            />
            {erreurChamp(infos, 'name') && <small className="mt-champ-erreur">{t(erreurChamp(infos, 'name'))}</small>}
          </label>

          <label className="mt-champ">
            {t('Adresse e-mail')}
            <input type="email" value={utilisateur?.email ?? ''} readOnly dir="ltr" aria-describedby="compte-email-aide" />
            <small id="compte-email-aide" className="mt-champ-aide">
              {t('Elle sert à vous connecter : elle ne peut pas être modifiée ici.')}
            </small>
          </label>

          <label className="mt-champ">
            {t('Téléphone (facultatif)')}
            <input
              name="phone"
              type="tel"
              defaultValue={utilisateur?.phone ?? ''}
              autoComplete="tel"
              dir="ltr"
              maxLength={20}
              placeholder="+212 6 12 34 56 78"
              aria-invalid={erreurChamp(infos, 'phone') ? true : undefined}
            />
            {erreurChamp(infos, 'phone') && <small className="mt-champ-erreur">{t(erreurChamp(infos, 'phone'))}</small>}
          </label>

          <fieldset className="compte-langues">
            <legend>{t('Langue de l’application')}</legend>
            {[['fr', 'Français'], ['ar', 'العربية']].map(([code, nom]) => (
              <label key={code} className="compte-langue">
                <input type="radio" name="language" value={code} defaultChecked={(utilisateur?.language ?? 'fr') === code} />
                <span lang={code}>{nom}</span>
              </label>
            ))}
          </fieldset>

          <button className="mt-btn mt-btn--primaire" type="submit" disabled={infos.enCours}>
            {t(infos.enCours ? 'Enregistrement…' : 'Enregistrer mes informations')}
          </button>

          {infos.message && (
            <p className="mt-alerte" data-ton={infos.ton} role={infos.ton === 'danger' ? 'alert' : 'status'}>
              <IconeMediTrack nom={infos.ton === 'succes' ? 'confirmee' : 'alerte'} />
              <span>{t(infos.message)}</span>
            </p>
          )}
        </form>
      </section>

      {/* ---------- 2. Password ---------- */}
      <section className="mt-carte compte-carte" aria-labelledby="compte-secu-titre">
        <h2 id="compte-secu-titre" className="mt-carte-titre">{t('Mot de passe')}</h2>
        <p className="compte-explication">
          {t('Pour votre sécurité, les autres appareils connectés à votre compte seront déconnectés.')}
        </p>

        <form className="compte-formulaire" onSubmit={changerMotDePasse} ref={formulaireMotDePasse}>
          <ChampMotDePasse
            id="compte-actuel"
            name="current_password"
            libelle="Mot de passe actuel"
            autoComplete="current-password"
            erreur={erreurChamp(secu, 'current_password')}
          />
          <ChampMotDePasse
            id="compte-nouveau"
            name="password"
            libelle="Nouveau mot de passe"
            autoComplete="new-password"
            minLength={8}
            aide="Au moins 8 caractères."
            erreur={erreurChamp(secu, 'password')}
          />
          <ChampMotDePasse
            id="compte-confirmation"
            name="password_confirmation"
            libelle="Confirmer le nouveau mot de passe"
            autoComplete="new-password"
            minLength={8}
            erreur={erreurChamp(secu, 'password_confirmation')}
          />

          <button className="mt-btn mt-btn--primaire" type="submit" disabled={secu.enCours}>
            {t(secu.enCours ? 'Enregistrement…' : 'Changer mon mot de passe')}
          </button>

          {secu.message && (
            <p className="mt-alerte" data-ton={secu.ton} role={secu.ton === 'danger' ? 'alert' : 'status'}>
              <IconeMediTrack nom={secu.ton === 'succes' ? 'confirmee' : 'alerte'} />
              <span>{t(secu.message)}</span>
            </p>
          )}
        </form>
      </section>

      <DonneesCompte token={token} utilisateur={utilisateur} role={role} compteSupprime={compteSupprime} />
    </div>
  )
}
