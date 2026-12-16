
import { useState } from 'react'
import './Accueil.css'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { utiliserLangue } from './langue.js'

const fonctionnalites = [
  {
    numero: '01',
    icone: 'notifications',
    titre: 'Rappels de prise',
    description: 'Retrouvez les horaires prévus pour vos traitements et organisez votre routine quotidienne.',
    classe: 'rappels',
  },
  {
    numero: '02',
    icone: 'traitements',
    titre: 'Suivi des prises',
    description: 'Confirmez vos prises et consultez votre historique pour mieux suivre votre régularité.',
    classe: 'prises',
  },
  {
    numero: '03',
    icone: 'stock',
    titre: 'Gestion du stock',
    description: 'Vérifiez les quantités restantes et repérez les alertes lorsque votre stock devient faible.',
    classe: 'stock',
  },
]

const questions = [
  {
    question: 'Qu’est-ce que MediTrack ?',
    reponse: 'MediTrack est une application de suivi des traitements qui aide les utilisateurs à organiser leurs médicaments, leurs horaires de prise et leur stock.',
  },
  {
    question: 'MediTrack remplace-t-il un médecin ou un pharmacien ?',
    reponse: 'Non. MediTrack est un outil d’organisation et de suivi. Il ne pose aucun diagnostic, ne prescrit aucun médicament et ne remplace pas les conseils des professionnels de santé.',
  },
  {
    question: 'Puis-je suivre plusieurs médicaments ?',
    reponse: 'Oui. Vous pouvez enregistrer plusieurs médicaments et organiser les horaires de prise associés à vos traitements.',
  },
  {
    question: 'Puis-je être accompagné par un proche ?',
    reponse: 'Oui. Le projet prévoit un espace tuteur permettant à un proche autorisé d’accompagner le patient selon les autorisations accordées.',
  },
  {
    question: 'Mes informations sont-elles accessibles à tout le monde ?',
    reponse: 'Non. L’accès à l’espace personnel nécessite une connexion. Les rôles et les autorisations déterminent les informations accessibles à chaque utilisateur.',
  },
  {
    question: 'MediTrack est-il disponible en arabe ?',
    reponse: 'Oui. Vous pouvez choisir entre le français et l’arabe depuis le sélecteur de langue.',
  },
]

export default function Accueil({ ouvrirConnexion, ouvrirInscription }) {
  const { t } = utiliserLangue()
  const [questionOuverte, setQuestionOuverte] = useState(0)

  return (
    <main className="public-accueil">

      {/* HERO */}
      <section className="public-hero" aria-labelledby="titre-accueil">
        <div className="public-hero-contenu">
          <span className="public-surtitre">
            <span className="public-point-anime" />
            {t('UN SUIVI PLUS SIMPLE AU QUOTIDIEN')}
          </span>

          <h1 id="titre-accueil">
            {t('Vos médicaments,')} <span>{t('tout simplement.')}</span>
          </h1>

          <p className="public-hero-description">
            {t('Retrouvez vos rappels de prise, vos confirmations et votre stock de médicaments au même endroit. Une routine mieux organisée, un jour à la fois.')}
          </p>

          <div className="public-actions">
            <button
              className="public-bouton public-bouton-principal"
              type="button"
              onClick={ouvrirInscription}
            >
              {t('Créer mon compte')}
              <span aria-hidden="true">↗</span>
            </button>

            <button
              className="public-bouton public-bouton-secondaire"
              type="button"
              onClick={ouvrirConnexion}
            >
              {t('Se connecter')}
            </button>
          </div>

          <div className="public-hero-note">
            <span className="public-note-icone">♡</span>
            <span>{t('Une organisation pensée pour votre quotidien.')}</span>
          </div>
        </div>

        {/* FLOATING PREVIEW */}
        <div className="public-hero-visuel" aria-label={t('Aperçu fictif du suivi des traitements')}>
          <div className="public-decoration public-decoration-un" />
          <div className="public-decoration public-decoration-deux" />
          <div className="public-decoration public-decoration-trois">✳</div>

          <div className="public-carte-flottante public-carte-rappel">
            <div className="public-carte-rappel-haut">
              <span className="public-mini-icone">
                <IconeMediTrack nom="notifications" />
              </span>
              <span>{t('PROCHAIN RAPPEL')}</span>
              <span className="public-notification-point" />
            </div>

            <div className="public-heure">20:00</div>
            <strong>{t('Médicament A')}</strong>
            <p>{t('Votre prochain rappel')}</p>
            <div className="public-rappel-bas">
              <span className="public-pastille">♡</span>
              {t('Prenez soin de vous')}
            </div>
          </div>

          <div className="public-carte-flottante public-carte-progression">
            <div className="public-progression-entete">
              <span>{t('Votre journée')}</span>
              <span className="public-progression-jour">{t('Aujourd’hui')}</span>
            </div>

            <div className="public-progression-chiffre">
              <strong>2/3</strong>
              <span>{t('prises confirmées')}</span>
            </div>

            <div className="public-progression-barre">
              <span />
            </div>

            <div className="public-progression-pied">
              <span><i /> {t('Confirmées')}</span>
              <span><i /> {t('À venir')}</span>
            </div>
          </div>

          <div className="public-petite-carte public-carte-stock">
            <span className="public-stock-icone">
              <IconeMediTrack nom="stock" />
            </span>
            <span>
              <strong>{t('Votre stock')}</strong>
              <small>{t('Gardez un œil dessus')}</small>
            </span>
            <span className="public-stock-fleche">↗</span>
          </div>

          <span className="public-visuel-legende">
            {t('Un aperçu fictif de MediTrack')}
          </span>
        </div>
      </section>

      {/* FEATURES */}
      <section className="public-section public-section-fonctionnalites" id="fonctionnalites">
        <div className="public-section-entete">
          <div>
            <span className="public-surtitre">{t('CE QUE NOUS PROPOSONS')}</span>
            <h2>{t('Votre suivi,')} <span>{t('en toute simplicité.')}</span></h2>
            <p>{t('Les outils essentiels pour mieux organiser votre routine de traitement.')}</p>
          </div>
          <span className="public-fleche-decorative" aria-hidden="true">↘</span>
        </div>

        <div className="public-fonctionnalites">
          {fonctionnalites.map((fonctionnalite) => (
            <article
              className={`public-fonctionnalite public-fonctionnalite-${fonctionnalite.classe}`}
              key={fonctionnalite.numero}
            >
              <div className="public-fonctionnalite-haut">
                <span className="public-fonctionnalite-icone">
                  <IconeMediTrack nom={fonctionnalite.icone} />
                </span>
                <span className="public-fonctionnalite-numero">
                  {fonctionnalite.numero}
                </span>
              </div>

              <h3>{t(fonctionnalite.titre)}</h3>
              <p>{t(fonctionnalite.description)}</p>
              <span className="public-fonctionnalite-decoration" aria-hidden="true">✳</span>
            </article>
          ))}
        </div>

        <p className="public-defilement-indication">
          {t('Faites défiler pour découvrir les fonctionnalités')} <span>→</span>
        </p>
      </section>

      {/* ABOUT */}
      <section className="public-section public-a-propos" id="a-propos">
        <div className="public-a-propos-visuel">
          <div className="public-a-propos-cercle">
            <span className="public-coeur-decoratif">♡</span>
            <div className="public-a-propos-pastille">
              <span>✳</span>
              <strong>{t('Votre santé')}</strong>
              <small>{t('Votre quotidien')}</small>
            </div>
          </div>
          <span className="public-a-propos-decor public-a-propos-decor-un">✳</span>
          <span className="public-a-propos-decor public-a-propos-decor-deux">✿</span>
        </div>

        <div className="public-a-propos-contenu">
          <span className="public-surtitre">{t('À PROPOS DE MEDITrack')}</span>
          <h2>{t('Parce que chaque prise compte.')}</h2>
          <p>
            {t('Suivre un traitement demande parfois de l’organisation : se souvenir des horaires, confirmer les prises et surveiller les quantités restantes.')}
          </p>
          <p>
            {t('MediTrack a été conçu pour réunir ces informations dans un espace simple et accessible, afin de faciliter le suivi au quotidien.')}
          </p>
          <button
            type="button"
            className="public-lien-bouton"
            onClick={ouvrirInscription}
          >
            {t('Découvrir MediTrack')} <span>↗</span>
          </button>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="public-section public-comment-ca-marche">
        <div className="public-section-entete public-section-centree">
          <span className="public-surtitre">{t('C’EST TOUT SIMPLE')}</span>
          <h2>{t('Trois étapes,')} <span>{t('et c’est parti !')}</span></h2>
          <p>{t('Commencez à organiser votre suivi en quelques étapes.')}</p>
        </div>

        <div className="public-etapes">
          <article className="public-etape">
            <span className="public-etape-numero">01</span>
            <span className="public-etape-icone">♧</span>
            <h3>{t('Créez votre compte')}</h3>
            <p>{t('Inscrivez-vous pour accéder à votre espace personnel.')}</p>
          </article>

          <article className="public-etape">
            <span className="public-etape-numero">02</span>
            <span className="public-etape-icone">✚</span>
            <h3>{t('Organisez vos traitements')}</h3>
            <p>{t('Enregistrez vos médicaments, vos horaires et vos quantités.')}</p>
          </article>

          <article className="public-etape">
            <span className="public-etape-numero">03</span>
            <span className="public-etape-icone">♡</span>
            <h3>{t('Suivez votre routine')}</h3>
            <p>{t('Confirmez vos prises et consultez votre suivi.')}</p>
          </article>
        </div>
      </section>

      {/* USER ROLES */}
      <section className="public-section public-roles">
        <div className="public-section-entete">
          <div>
            <span className="public-surtitre">{t('UN ESPACE ADAPTÉ')}</span>
            <h2>{t('Un accompagnement')} <span>{t('selon vos besoins.')}</span></h2>
            <p>{t('Des espaces et des accès adaptés à chaque rôle.')}</p>
          </div>
        </div>

        <div className="public-roles-grille">
          <article className="public-role public-role-patient">
            <span className="public-role-icone">♡</span>
            <h3>{t('Patient')}</h3>
            <p>{t('Organisez vos traitements, confirmez vos prises et suivez votre stock.')}</p>
          </article>

          <article className="public-role public-role-tuteur">
            <span className="public-role-icone">✿</span>
            <h3>{t('Tuteur / Aidant')}</h3>
            <p>{t('Accompagnez un proche dans son suivi, selon les autorisations accordées.')}</p>
          </article>

          <article className="public-role public-role-superviseur">
            <span className="public-role-icone">✳</span>
            <h3>{t('Superviseur')}</h3>
            <p>{t('Consultez les informations de suivi auxquelles vous êtes autorisé à accéder.')}</p>
          </article>
        </div>
      </section>

      {/* FAQ */}
      <section className="public-section public-faq" id="faq">
        <div className="public-faq-introduction">
          <span className="public-surtitre">{t('BESOIN DE RÉPONSES ?')}</span>
          <h2>{t('On répond à')} <span>{t('vos questions.')}</span></h2>
          <p>{t('Tout ce que vous souhaitez savoir sur MediTrack.')}</p>
          <span className="public-faq-decoration" aria-hidden="true">?</span>
        </div>

        <div className="public-faq-liste">
          {questions.map((item, index) => {
            const ouverte = questionOuverte === index

            return (
              <article className={`public-faq-item ${ouverte ? 'ouvert' : ''}`} key={item.question}>
                <button
                  type="button"
                  className="public-faq-question"
                  aria-expanded={ouverte}
                  onClick={() => setQuestionOuverte(ouverte ? -1 : index)}
                >
                  <span>{t(item.question)}</span>
                  <span className="public-faq-plus" aria-hidden="true">
                    {ouverte ? '−' : '+'}
                  </span>
                </button>

                {ouverte && (
                  <div className="public-faq-reponse">
                    <p>{t(item.reponse)}</p>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="public-cta">
        <span className="public-cta-decoration public-cta-decoration-un">✳</span>
        <span className="public-cta-decoration public-cta-decoration-deux">♡</span>
        <div>
          <span className="public-surtitre">{t('UN PETIT PAS VERS UNE MEILLEURE ORGANISATION')}</span>
          <h2>{t('Prêt à simplifier votre suivi ?')}</h2>
          <p>{t('Créez votre espace MediTrack et organisez votre routine à votre rythme.')}</p>
          <button
            type="button"
            className="public-bouton public-bouton-cta"
            onClick={ouvrirInscription}
          >
            {t('Commencer maintenant')} <span>↗</span>
          </button>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="public-pied-page">
        <div className="public-pied-identite">
          <strong>MediTrack<span>·</span></strong>
          <p>{t('Un suivi plus simple, au quotidien.')}</p>
        </div>

        <nav className="public-pied-liens" aria-label={t('Navigation de pied de page')}>
          <a href="#fonctionnalites">{t('Fonctionnalités')}</a>
          <a href="#a-propos">{t('À propos')}</a>
          <a href="#faq">FAQ</a>
          <button type="button" onClick={ouvrirConnexion}>{t('Connexion')}</button>
        </nav>

        <p className="public-pied-mention">
          © {new Date().getFullYear()} MediTrack. {t('Tous droits réservés.')}
        </p>
      </footer>
    </main>
  )
}
