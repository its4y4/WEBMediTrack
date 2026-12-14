import './Accueil.css'
import { utiliserLangue } from './langue.js'

const fonctionnalites = [
  {
    titre: 'Rappels de prise',
    description: 'Retrouvez les horaires prévus pour les traitements que vous avez enregistrés.',
  },
  {
    titre: 'Suivi des prises',
    description: 'Confirmez vos prises et consultez l’historique des prises effectuées ou oubliées.',
  },
  {
    titre: 'Suivi du stock de médicaments',
    description: 'Vérifiez vos quantités restantes, l’autonomie estimée et les alertes de stock faible.',
  },
]

export default function Accueil({ ouvrirConnexion, ouvrirInscription }) {
  const { t } = utiliserLangue()

  return (
    <main className="public-accueil">
      <section className="public-introduction" aria-labelledby="titre-accueil">
        <div>
          <h1 id="titre-accueil">{t('Vos médicaments, tout simplement.')}</h1>
          <p>
            {t('Retrouvez vos rappels de prise, vos confirmations et votre stock de médicaments au même endroit.')}
          </p>

          <div className="public-actions">
            <button
              className="public-bouton public-bouton-principal"
              type="button"
              onClick={ouvrirInscription}
            >
              {t('Commencer')}
            </button>
            <button className="public-bouton" type="button" onClick={ouvrirConnexion}>
              {t('Se connecter')}
            </button>
          </div>
        </div>

        <aside className="public-apercu" aria-labelledby="titre-apercu">
          <div className="public-apercu-entete">
            <h2 id="titre-apercu">{t('Votre journée en un coup d’œil')}</h2>
            <p>{t('Exemple avec des données fictives')}</p>
          </div>

          <p className="public-compteur">
            <strong>{t('2 prises sur 3 confirmées')}</strong>
            <span>{t('1 à venir')}</span>
          </p>
          <progress value={2} max={3} aria-label={t('Prises confirmées dans l’exemple')} />

          <ul className="public-exemple-prises">
            <li>
              <time dateTime="08:00" dir="ltr">08:00</time>
              <strong>{t('Médicament A')}</strong>
              <span>{t('Confirmée')}</span>
            </li>
            <li>
              <time dateTime="09:00" dir="ltr">09:00</time>
              <strong>{t('Médicament B')}</strong>
              <span>{t('Confirmée')}</span>
            </li>
            <li className="public-exemple-prochaine">
              <time dateTime="20:00" dir="ltr">20:00</time>
              <strong>{t('Médicament A')}</strong>
              <span>{t('À confirmer')}</span>
            </li>
          </ul>
        </aside>
      </section>

      <section id="fonctionnalites" aria-labelledby="titre-fonctionnalites">
        <h2 id="titre-fonctionnalites">{t('Fonctionnalités')}</h2>

        <div className="public-fonctionnalites">
          {fonctionnalites.map(({ titre, description }) => (
            <article className="public-fonctionnalite" key={titre}>
              <h3>{t(titre)}</h3>
              <p>{t(description)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="public-confidentialite" id="a-propos" aria-labelledby="titre-confidentialite">
        <h2 id="titre-confidentialite">{t('Confidentialité et accès')}</h2>
        <p>
          {t('Votre espace personnel est accessible après connexion. Le projet prévoit des accès distincts pour le patient, le tuteur et le superviseur, selon leurs autorisations.')}
        </p>
        <p>
          {t('MediTrack sert à suivre un traitement déjà établi. Les décisions de traitement relèvent des professionnels de santé.')}
        </p>
      </section>
    </main>
  )
}
