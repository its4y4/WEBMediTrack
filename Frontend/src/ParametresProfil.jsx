import { useRef, useState } from 'react'
import { AvatarMediTrack, IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import './ParametresProfil.css'

/*
 * "Mon profil" organised like the settings of a big web app:
 *   - on the left, a list of sections grouped by theme (Votre compte, Préférences…)
 *   - on the right, the section you clicked
 * On a phone: first the list, then the section full width with a "Retour" button.
 * The same layout for the 3 roles: each role only passes its own sections.
 *
 * groupes = [{ titre, sections: [{ id, titre, resume, icone, danger?, contenu }] }]
 */

const libellesRole = { patient: 'Patient', tutor: 'Tuteur', supervisor: 'Superviseur' }

export default function ParametresProfil({ utilisateur, groupes, pied }) {
  const { t } = useLangue()
  const sections = groupes.flatMap((groupe) => groupe.sections)
  const [active, setActive] = useState(sections[0]?.id ?? null)
  const [detailOuvert, setDetailOuvert] = useState(false) // phone only: list or section
  const titreDetail = useRef(null)
  const sectionActive = sections.find((section) => section.id === active) ?? sections[0]
  const role = String(utilisateur?.role ?? '').toLowerCase()

  function ouvrir(id) {
    setActive(id)
    setDetailOuvert(true)
    // Screen readers and keyboards land on the section that just opened
    window.requestAnimationFrame(() => titreDetail.current?.focus())
  }

  function revenir() {
    setDetailOuvert(false)
    window.requestAnimationFrame(() => document.getElementById(`parametre-${active}`)?.focus())
  }

  return (
    <div className="parametres" data-detail={detailOuvert || undefined}>
      <nav className="parametres-liste" aria-label={t('Sections du profil')}>
        <div className="parametres-identite">
          <AvatarMediTrack nom={utilisateur?.name ?? ''} />
          <div>
            <strong><bdi>{utilisateur?.name}</bdi></strong>
            <span dir="ltr">{utilisateur?.email}</span>
            <span className="parametres-role">{t(libellesRole[role] ?? role)}</span>
          </div>
        </div>

        {groupes.map((groupe) => (
          <div key={groupe.titre} className="parametres-groupe">
            <h2>{t(groupe.titre)}</h2>
            <ul>
              {groupe.sections.map((section) => (
                <li key={section.id}>
                  <button
                    id={`parametre-${section.id}`}
                    type="button"
                    className="parametres-element"
                    data-danger={section.danger || undefined}
                    aria-current={section.id === sectionActive?.id ? 'true' : undefined}
                    onClick={() => ouvrir(section.id)}
                  >
                    <IconeMediTrack nom={section.icone} />
                    <span className="parametres-element-texte">
                      <strong>{t(section.titre)}</strong>
                      <small>{t(section.resume)}</small>
                    </span>
                    <span className="parametres-chevron"><IconeMediTrack nom="fleche" /></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}

        {pied && <div className="parametres-pied">{pied}</div>}
      </nav>

      {sectionActive && (
        <section className="parametres-detail" aria-labelledby="parametres-detail-titre">
          <button className="parametres-retour" type="button" onClick={revenir}>
            <span className="parametres-retour-icone"><IconeMediTrack nom="fleche" /></span>
            {t('Retour')}
          </button>
          <header className="parametres-detail-entete" data-danger={sectionActive.danger || undefined}>
            <h2 id="parametres-detail-titre" ref={titreDetail} tabIndex={-1}>{t(sectionActive.titre)}</h2>
            <p>{t(sectionActive.resume)}</p>
          </header>
          <div className="parametres-detail-contenu" key={sectionActive.id}>
            {sectionActive.contenu}
          </div>
        </section>
      )}
    </div>
  )
}
