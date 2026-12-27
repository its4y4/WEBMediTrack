<p align="center">
  <img src="docs/logo-meditrack.png" alt="MediTrack" width="300">
</p>

<h1 align="center">MediTrack</h1>

<p align="center">
  <b>Application web de suivi des traitements médicamenteux</b><br>
  Rappels de prise · suivi du stock · alertes · accompagnement par les proches et les professionnels
</p>

<p align="center">
  React + Vite · Laravel 13 · MariaDB · Web Push
</p>

---

## Sommaire

1. [Présentation](#présentation)
2. [Fonctionnalités](#fonctionnalités)
3. [Technologies](#technologies)
4. [Architecture du projet](#architecture-du-projet)
5. [Installation](#installation)
6. [Lancer l'application](#lancer-lapplication)
7. [Comptes de démonstration](#comptes-de-démonstration)
8. [Commandes utiles](#commandes-utiles)
9. [Règles métier importantes](#règles-métier-importantes)
10. [Sécurité et confidentialité](#sécurité-et-confidentialité)
11. [API REST (principales routes)](#api-rest-principales-routes)
12. [Choix de conception](#choix-de-conception)
13. [Limites connues et perspectives](#limites-connues-et-perspectives)
14. [Équipe](#équipe)

---

## Présentation

**MediTrack** aide les patients, en particulier les **personnes âgées** et les personnes qui prennent plusieurs médicaments, à **suivre leur traitement** :

- un **rappel** arrive à l'heure de chaque prise, même quand l'onglet est fermé ;
- le patient **confirme** sa prise (ou indique qu'il ne l'a pas prise) ;
- le **stock** se met à jour tout seul et une **alerte** prévient avant la boîte vide ;
- un **proche (tuteur)** et un **professionnel (superviseur)** peuvent suivre le patient, avec son accord.

> ⚠️ MediTrack est une **aide au suivi**. Les rappels et alertes ne sont **pas des avis médicaux** : l'application ne pose aucun diagnostic et ne propose jamais de modifier un traitement ou une dose.

Projet réalisé dans le module **Développement WEB** de la filière **Génie Digital en santé**, Université Mohammed VI des Sciences et de la Santé (UM6SS), année 2026–2027.

---

## Fonctionnalités

### 👤 Patient
- Tableau de bord : prochaine prise, prises du jour, planning semaine / jour.
- Médicaments : ajout (forme, unité, stock initial), modification, désactivation.
- Traitements : un ou plusieurs horaires par jour, fréquence (tous les N jours), dates de début et de fin, consignes ; modifier la date de fin, annuler les prises à venir, supprimer un traitement saisi par erreur.
- Prises : « Confirmer la prise » ou « Je ne l'ai pas prise », historique filtrable.
- Stock : autonomie estimée en jours, réapprovisionnement, historique des mouvements, seuil d'alerte fixe ou **automatique**.
- Accompagnants : inviter un tuteur par e-mail, choisir ses autorisations, arrêter l'accompagnement.
- Profil : langue (français / **arabe**, de droite à gauche), taille d'affichage, mode simplifié, **export PDF** de ses données, suppression du compte.

### 🤝 Tuteur (un proche invité par le patient)
- Accepte ou refuse une invitation ; peut arrêter l'accompagnement.
- Accueil avec ses patients et un **dossier rapide** (prises du jour, alertes, historique).
- Selon les autorisations données par le patient : confirmer une prise, gérer les médicaments (stock compris), ajouter du stock, gérer les traitements.
- Liste de patients avec recherche, tuiles de synthèse et avatars colorés.

### 🩺 Superviseur (un professionnel affecté par l'administrateur) — première version
- Consulte les patients qui lui sont affectés (lecture seule).
- **Examine les alertes** et les marque comme examinées.
- Cet espace est volontairement simple pour l'instant : il sera enrichi (voir [Limites et perspectives](#limites-connues-et-perspectives)).

### 🔔 Pour tous
- Cloche de notifications dans l'application.
- Notifications **Web Push** dans le navigateur (avec boutons de réponse pour le patient).
- E-mails : confirmation du compte, mot de passe oublié, invitations.

---

## Technologies

| Partie | Technologie | Version |
|---|---|---|
| Frontend | React + Vite (JavaScript, CSS) | Node 26.14 |
| Backend | Laravel (API REST) | Laravel 13, PHP 8.5 |
| Authentification | Laravel Sanctum (jetons Bearer) | — |
| Notifications push | `laravel-notification-channels/webpush` (clés VAPID) | — |
| Base de données | MariaDB via XAMPP, phpMyAdmin | MariaDB 10.11, XAMPP 3.3.0 |
| Dépendances PHP | Composer | 2.8 |
| Conception | Lucidchart (UML), Figma (maquettes) | — |
| Tests API | Thunder Client (VS Code) | — |
| Versionnement | Git + GitHub | — |

---

## Architecture du projet

```
WEBMediTrack/
├── Backend/                  # API Laravel
│   ├── app/
│   │   ├── Console/Commands/ # commandes meditrack:* (rappels, superviseurs…)
│   │   ├── Http/Controllers/Api/
│   │   ├── Http/Resources/   # réponses JSON (sans données sensibles)
│   │   ├── Models/
│   │   ├── Notifications/    # cloche + Web Push + e-mails
│   │   ├── Policies/         # qui a le droit de voir / modifier quoi
│   │   └── Services/         # règles métier (prises, stock, alertes, liens…)
│   ├── config/meditrack.php  # délais des rappels
│   ├── database/migrations/
│   ├── database/seeders/     # MediTrackDemoSeeder
│   └── routes/api.php · routes/console.php (planificateur)
├── Frontend/                 # application React (Vite)
│   ├── public/sw.js          # service worker (notifications push)
│   └── src/                  # pages et composants (configApi.js, langue.js…)
├── conception/               # UML, MCD / MLD
├── maquettes/                # maquettes Figma exportées
├── docs/                     # logo utilisé par ce README
├── DEPLOIEMENT_ET_DEMO.md    # démarrage détaillé, e-mails, mise en production
└── README.md
```

**Fonctionnement :** le frontend React appelle l'API Laravel en JSON (`fetch` + jeton Sanctum). L'API lit et écrit dans MariaDB. Le **planificateur** Laravel tourne chaque minute pour créer les prises du jour, envoyer les rappels et repérer les prises manquées.

---

## Installation

### Prérequis

- **XAMPP** (MySQL / MariaDB démarré)
- **PHP 8.5** et **Composer**
- **Node.js** et **npm**
- Chrome ou Edge (pour les notifications push)

### 1. Base de données

Dans phpMyAdmin, créer une base vide nommée **`meditrack`**.

### 2. Backend (dossier `Backend`)

```powershell
composer install
copy .env.example .env
php artisan key:generate
```

Compléter `Backend/.env` :

```env
APP_URL=http://localhost:8000        # avec le port de php artisan serve
FRONTEND_URL=http://localhost:5173

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=meditrack
DB_USERNAME=root
DB_PASSWORD=

MAIL_MAILER=log                      # les e-mails sont écrits dans storage/logs/laravel.log

VAPID_PUBLIC_KEY=...                 # clés Web Push (voir ci-dessous)
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=...
```

Clés Web Push : `php artisan webpush:vapid` les génère dans `.env`. Pour travailler à deux, **partager les mêmes clés en privé** (jamais sur GitHub).

Puis créer les tables et les comptes de démonstration :

```powershell
php artisan migrate --seed
```

### 3. Frontend (dossier `Frontend`)

```powershell
npm install
```

Créer `Frontend/.env` :

```env
VITE_API_URL=http://localhost:8000/api
VITE_VAPID_PUBLIC_KEY=...            # la même clé publique que dans Backend/.env
```

> Après chaque modification d'un `.env`, relancer `npm run dev` (frontend) ou `php artisan config:clear` puis `php artisan serve` (backend).

---

## Lancer l'application

Il faut **3 terminaux** (VS Code, PowerShell) :

| Terminal | Dossier | Commande | Rôle |
|---|---|---|---|
| 1 | `Backend` | `php artisan serve` | API sur http://localhost:8000 |
| 2 | `Backend` | `php artisan schedule:work` | Prises du jour, rappels, prises manquées (chaque minute) |
| 3 | `Frontend` | `npm run dev` | Application sur http://localhost:5173 |

> Sans le terminal 2, aucune prise n'est créée et aucun rappel n'est envoyé.

---

## Comptes de démonstration

Créés par `MediTrackDemoSeeder`. Mot de passe pour tous : **`password`** (démonstration locale uniquement).

| Rôle | E-mail |
|---|---|
| Patient | `fatima@meditrack.test` |
| Patient | `youssef@meditrack.test` |
| Tuteur (accompagne Fatima) | `ahmed@meditrack.test` |
| Superviseur (Fatima et Youssef) | `salma@meditrack.test` |

Repartir de données propres : `php artisan migrate:fresh --seed`
⚠️ Cette commande **efface toute la base**. Ne jamais l'utiliser sur de vraies données.

---

## Commandes utiles

Toutes dans le dossier `Backend`.

| Commande | Rôle |
|---|---|
| `php artisan schedule:work` | Lance le planificateur en local |
| `php artisan meditrack:process-doses` | Traite les prises maintenant (rappels, relances, prises manquées) |
| `php artisan meditrack:recompute-thresholds` | Recalcule les seuils de stock automatiques (planifié chaque jour à 00:10) |
| `php artisan meditrack:create-supervisor {email} {nom}` | Crée un compte superviseur (mot de passe saisi masqué) |
| `php artisan meditrack:assign-supervisor` | Affecte un superviseur à un patient |
| `php artisan meditrack:end-supervision` | Termine une supervision |
| `php artisan webpush:vapid` | Génère les clés Web Push |

Les superviseurs ne peuvent pas s'inscrire eux-mêmes : ils sont créés et affectés avec ces commandes.

---

## Règles métier importantes

**Cycle d'une prise** (délais réglables dans `config/meditrack.php`) :

| Moment | Ce qui se passe |
|---|---|
| Heure prévue (H) | Rappel au patient (cloche + push) |
| H + 15 min | Relance si pas de réponse |
| H + 45 min | La prise passe en **« manquée »**, alerte créée, tuteurs et superviseurs prévenus |

- Statuts d'une prise : `pending` (à venir), `taken` (prise), `skipped` (non prise, déclarée par le patient), `missed` (sans réponse, fixé **uniquement par le système**).
- Une prise confirmée plus de 30 minutes après l'heure est affichée « en retard ».
- **Une seule réponse par prise** (contrainte d'unicité + verrou en base) : pas de double confirmation ni de double déduction de stock.
- **Stock traçable** : chaque mouvement (`initial`, `refill`, `intake`, `reversal`, `correction`) est enregistré et ne peut pas être modifié. Le stock peut devenir négatif (« à corriger ») : la prise est toujours enregistrée.
- **Liens d'accompagnement** : le patient invite → `pending` → le tuteur accepte (`active`) ou refuse (`revoked`). Les autorisations du tuteur sont décochées par défaut et choisies par le patient.
- **Journal d'activité** : les actions importantes (médicaments, traitements, stock, prises, alertes, liens) sont enregistrées dans `activity_logs`.

---

## Sécurité et confidentialité

- Mots de passe **hachés**, jamais stockés en clair.
- Authentification par **jetons Sanctum** (gardés dans `sessionStorage` : fermer l'onglet déconnecte).
- Autorisation **côté serveur** sur chaque action (Policies) : une ressource non visible renvoie **404**, une action non autorisée **403**.
- Connexion limitée à **5 tentatives par minute**.
- Les réponses de l'API passent par des **Resources** : aucune donnée sensible exposée.
- Notifications push **discrètes** : le tuteur et le superviseur ne voient que le prénom du patient, sans le médicament.
- Les secrets (`APP_KEY`, mot de passe de la base, clé privée VAPID, mot de passe d'application Gmail) restent **uniquement dans `Backend/.env`**, qui n'est jamais envoyé sur GitHub.

---

## API REST (principales routes)

Toutes les routes sont préfixées par `/api` et, sauf connexion et inscription, demandent l'en-tête `Authorization: Bearer <jeton>`.

| Domaine | Exemples de routes |
|---|---|
| Authentification | `POST /register`, `POST /login`, `GET /me`, `POST /logout` |
| Prises | `POST /doses` (réponse `taken` / `skipped`) |
| Stock | `GET /stock`, `POST /stock/{medication}/refill`, `GET /stock/{medication}/movements` |
| Alertes | `PATCH /alerts/{alert}/review` |
| Notifications | `GET /notifications`, `PATCH /notifications/{id}/read`, `PATCH /notifications/read-all` |
| Accompagnement | `GET/POST /care-links`, `PATCH /care-links/{careLink}/permissions`, `POST /care-links/{careLink}/accept` · `decline` · `revoke` |
| Web Push | `POST/DELETE /push-subscriptions`, `POST /push-subscriptions/check` |

La liste complète : `php artisan route:list --path=api`.

---

## Choix de conception

| Choix | Pourquoi |
|---|---|
| Trois rôles distincts (patient, tuteur, superviseur), **sans rôle administrateur** | Le tuteur est un proche qui agit dans les limites fixées par le patient ; le superviseur est un professionnel qui vérifie. Les superviseurs sont créés par des commandes Artisan, ce qui évite un espace d'administration dans ce projet. |
| Autorisations du tuteur **décochées par défaut**, choisies par le patient | Le patient garde le contrôle : il invite, autorise, retire une autorisation ou met fin au lien à tout moment. |
| Cloche + Web Push, **pas d'application installable** | La cloche est la référence, le push s'ajoute dans Chrome et Edge ; une PWA sortait du périmètre (donc pas de push sur iPhone). |
| Vrais e-mails (Gmail), connexion bloquée tant que l'adresse n'est pas confirmée | Être sûr que l'adresse appartient à l'utilisateur ; en démo, `MAIL_MAILER=log` écrit les e-mails dans `laravel.log`. |
| Seuil de stock **manuel ou automatique** ; alerte de stock résolue automatiquement | Le seuil automatique suit la consommation réelle (recalculé chaque nuit) ; l'alerte se ferme quand le stock remonte. |
| Une prise **toujours enregistrée**, même si le stock est insuffisant | Ne jamais perdre l'information « j'ai pris mon médicament » ; le stock devient négatif et « à corriger ». |
| Mouvements de stock **non modifiables** | Tout reste traçable ; une erreur se corrige par un mouvement `correction`. |
| Jeton dans `sessionStorage` | Connecté après F5, déconnecté à la fermeture de l'onglet : compromis confort / sécurité. |
| Pas d'alerte de stock la nuit (22 h – 7 h) dans le push | Ne pas réveiller le patient ; l'alerte reste visible dans la cloche. |
| Push discret pour les tuteurs et superviseurs | Seulement le prénom du patient, jamais le médicament, sur un écran que d'autres peuvent voir. |

---

## Limites connues et perspectives

| Sujet | Aujourd'hui | Évolution prévue |
|---|---|---|
| **Espace superviseur** | Première version : consultation des patients affectés et examen des alertes. | Espace aussi complet que celui du tuteur (tableau de bord, page de notifications) ; l'API le permet déjà. |
| **Choix du superviseur** | Affecté par commande Artisan, sans vérification. | Professionnel vérifié, choisi par le patient dans un annuaire de médecins inscrits ; espace d'administration. |
| Oublis répétés | Calculés et affichés, sans alerte dédiée. | Générer l'alerte `repeated_missed_doses`, déjà prévue dans la base. |
| Stock des crèmes, pommades et gouttes | Compté comme les comprimés (par application, gramme ou goutte) : estimation peu fiable, car la quantité d'une application varie et personne ne compte les gouttes d'un flacon. | Suivi par **tube ou flacon** : la prise confirmée compte pour l'observance sans toucher au stock, un bouton « J'ai ouvert un nouveau tube » retire 1, alerte quand il ne reste qu'une réserve ; pas de seuil automatique pour ces formes. |
| Rappels pour les seniors | Notification écrite. | Lecture des rappels à voix haute. |
| Écran verrouillé | Le patient voit le nom du médicament. | Option pour masquer ce nom. |
| Langue des notifications | Interface en français et en arabe ; messages des notifications en français. | Enregistrer la langue de chaque notification. |
| Push | Chrome et Edge, navigateur ouvert ; pas d'iPhone. | Application installable (PWA) ou mobile. |
| Préférences d'affichage | Enregistrées dans le navigateur. | Enregistrées dans le compte. |
| Volume | Dossier rapide limité aux 10 dernières prises et alertes ; accueil prévu pour quelques dizaines de patients. | Pagination et chargement groupé. |
| Tests | Tests manuels (Thunder Client et interface). | Tests automatisés (PHPUnit, Vitest). |
| Déploiement | Local, fuseau UTC, `APP_DEBUG=true`. | HTTPS, tâche cron (`schedule:run`), fuseau `Africa/Casablanca`, `APP_DEBUG=false` (voir `DEPLOIEMENT_ET_DEMO.md`). |
| Dépendances | Axios et React Router installés mais inutilisés ; `npm audit` à traiter (sans `--force`). | Nettoyage des dépendances. |
| Écosystème de santé | Hors périmètre. | Intégration avec les pharmacies et le dossier médical, dans un cadre réglementaire adapté. |

---

## Équipe

| | |
|---|---|
| Réalisé par | **DAROUICH Aya** · **EL ALAOUI Imane** |
| Encadré par | **Mme MAHDAOUI Mariam** |
| Établissement | UM6SS, filière Génie Digital en santé, module Développement WEB |
| Année | 2026–2027 |

<p align="center"><i>MediTrack : votre traitement, sans oubli… et vos proches, sans stress.</i></p>
