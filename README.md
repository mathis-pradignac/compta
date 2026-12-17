# Lewys · Pilotage financier

Application web de pilotage comptable et financier de Lewys, alimentée par les exports bancaires (Tiime ou tout export Excel/CSV avec une date, un intitulé et un montant).

- **Accès protégé** par identifiant et mot de passe, comptes gérés directement dans l'application (section Utilisateurs).
- **Données stockées sur le serveur** (Netlify Blobs, hébergé à Francfort) et partagées entre tous les utilisateurs autorisés : opérations, règles de classement, réglages, factures suivies, hypothèses du prévisionnel.
- **Fichiers d'export archivés** à chaque import, téléchargeables depuis Paramétrage.
- Interface aux couleurs de la charte Lewys.

## Fonctionnalités

- **Import** `.xlsx` / `.csv` sans doublon. Réimporter un export qui chevauche le précédent met seulement à jour libellés, tags et commentaires. Les lignes sans libellé identiques à une opération déjà catégorisée (doublons de synchronisation) sont écartées.
- **Classement automatique** dans un plan comptable simplifié (rubriques, comptes PCG, taux de TVA), modifiable. Les prélèvements GoCardless groupés sont ventilés par client et les frais de prélèvement détectés.
- **Compte de résultat** en soldes intermédiaires de gestion, mois par mois, comparé à N-1. Chaque ligne se déplie par rubrique, puis par fournisseur ou client, jusqu'aux opérations.
- **Bilan simplifié**, **Trésorerie & CAF** avec rapprochement bancaire, **Prévisionnel** 12 à 24 mois avec trois scénarios.
- **Clients & paiements** : calendrier des encaissements avec régularisations automatiques et ajustements manuels, relances prêtes à copier, factures à suivre.
- **Segmentation**, **Charges**, **TVA**, **Recommandations**, exports Excel / CSV / FEC, sauvegarde JSON.

## Structure

```
index.html                    page et styles (charte Lewys)
assets/                       logos et favicon
js/engine.js                  moteur comptable
js/app.js                     interface
js/vendor/                    SheetJS CE 0.18.5 (lecture/écriture Excel, licence Apache 2.0)
netlify/functions/api.mjs     fonction Netlify : routes /api/*
netlify/lib/core.mjs          comptes, connexion, sessions, stockage (indépendant de Netlify)
scripts/dev-server.mjs        serveur local sans compte Netlify
netlify.toml                  configuration Netlify et en-têtes de sécurité
```

## Mise en ligne

### 1. GitHub

Créez un dépôt **privé**, puis depuis le dossier :

```bash
git init
git add .
git commit -m "Lewys · Pilotage financier"
git branch -M main
git remote add origin https://github.com/<compte>/lewys-pilotage.git
git push -u origin main
```

### 2. Netlify

1. app.netlify.com → **Add new project → Import an existing project → GitHub** → choisissez le dépôt. Les réglages sont lus dans `netlify.toml` : ne changez rien.
2. **Deploy**. Aucune variable d'environnement n'est nécessaire.
3. **Ouvrez le site tout de suite après le premier déploiement** : l'écran propose de créer le compte administrateur (identifiant et mot de passe de votre choix). Cette création n'est possible qu'une seule fois, tant qu'aucun compte n'existe.

Chaque `git push` redéploie ensuite le site, sans toucher aux comptes ni aux données.

## Utilisateurs

Section **Utilisateurs** du menu :

- **Ajouter un utilisateur** (administrateurs) : identifiant, mot de passe (bouton « Générer » pour en créer un solide) et rôle. Une fenêtre récapitule l'adresse, l'identifiant et le mot de passe à transmettre, avec un bouton « Copier ».
- **Rôles** : *Administrateur* (gère les comptes) ou *Utilisateur* (accès à toute la comptabilité). Il reste toujours au moins un administrateur.
- **Nouveau mot de passe** pour un compte, **Supprimer** un compte : les sessions ouvertes de la personne sont fermées immédiatement.
- **Changer mon mot de passe** : chaque utilisateur, depuis la même section.
- **Dernières connexions** : les 60 dernières tentatives, réussies ou non.

### Mot de passe administrateur oublié

Un autre administrateur peut le réinitialiser. S'il n'y en a pas : sur app.netlify.com, ouvrez le projet → **Blobs** → store `auth` → supprimez l'entrée `users`. Au prochain accès, le site propose de recréer le compte administrateur. Les données comptables ne sont pas touchées. Recréez ensuite les autres comptes.

## Intégration dans un hub (iframe)

L'application peut s'afficher dans un autre site (hub interne regroupant plusieurs webapps).

1. Ouvrez l'application directement (pas dans le hub), connectez-vous en administrateur.
2. Section **Utilisateurs → Intégration dans un hub** : indiquez l'adresse du hub (ex. `https://hub.lewys.fr`, une par ligne), puis **Enregistrer**.
3. Dans le hub, intégrez l'adresse **`https://votre-site.netlify.app/embed`** (bouton « Copier le code d'intégration ») :

```html
<iframe src="https://votre-site.netlify.app/embed" title="Lewys · Pilotage financier"
        style="width:100%;height:100%;min-height:720px;border:0"
        allow="clipboard-write; storage-access"></iframe>
```

- Seuls les hubs listés peuvent afficher l'application ; l'adresse principale (`/`) reste impossible à intégrer.
- Si le hub utilise l'attribut `sandbox`, il doit inclure : `allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals allow-storage-access-by-user-activation`.
- Si le hub a sa propre politique de sécurité (CSP), elle doit autoriser ce site dans `frame-src`.
- Dans le hub, on se connecte une première fois avec son identifiant (la session du hub est distincte de celle de l'onglet direct).
- Si un navigateur bloque les cookies tiers, l'écran de connexion le signale et propose d'ouvrir l'application dans un nouvel onglet.

## Sécurité

- Mots de passe jamais stockés en clair : empreintes scrypt avec sel, vérifiées côté serveur à temps constant.
- Session dans un cookie `HttpOnly`, `Secure`, `SameSite=Strict`, signé (HMAC-SHA256) avec une clé générée automatiquement au premier lancement et conservée côté serveur ; durée 7 jours.
- Verrouillage de 15 minutes après 5 échecs sur un identifiant (20 depuis une même adresse IP).
- Protection CSRF (en-tête dédié et contrôle d'origine), politique de sécurité de contenu stricte, aucune ressource tierce hors polices Google.
- Comptes, données et fichiers importés stockés dans Netlify Blobs à Francfort, jamais dans le dépôt GitHub. Le `.gitignore` exclut exports et sauvegardes.

## Reprendre les données de la version Claude

Dans la version Claude : **Paramétrage → Sauvegarde complète (JSON)**. Sur le site Netlify, une fois connecté : **Paramétrage → Restaurer une sauvegarde**. Opérations, règles de classement, ajustements du calendrier clients, factures et hypothèses sont repris, puis enregistrés sur le serveur.

Ne mettez pas ce fichier de sauvegarde dans le dépôt GitHub.

## Développement local

Sans compte Netlify :

```bash
npm install
npm run dev               # http://localhost:8888
```

Au premier accès, créez le compte administrateur. Les données locales sont écrites dans `.data/` (ignoré par git).

## Personnaliser

- Rubriques, comptes PCG et taux de TVA : tableau `RUB` dans `js/engine.js` ; libellés reconnus d'office : `DEF` ; codes MCC des paiements par carte : `MCC`.
- Couleurs, typographies et arrondis : variables CSS en tête de `index.html` (`--brand`, `--gold`, `--lilas`, `--dark`…).

## Avertissement

Outil de pilotage fondé sur une comptabilité de trésorerie reconstituée depuis la banque. Montants HT, TVA, IS et bilan sont des estimations à valider avec l'expert-comptable.
