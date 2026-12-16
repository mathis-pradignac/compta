# Pilotage comptable

Application web de pilotage comptable et financier alimentée par l'export bancaire de votre outil de pré-comptabilité (Tiime ou tout export Excel/CSV avec une date, un intitulé et un montant).

Tout se calcule dans le navigateur : aucune donnée n'est envoyée à un serveur, même une fois le site déployé sur Netlify.

## Fonctionnalités

- **Import** d'exports `.xlsx` ou `.csv`, sans doublon : réimporter un export qui chevauche le précédent met seulement à jour libellés, tags et commentaires. Les lignes sans libellé identiques à une opération déjà catégorisée (doublons de synchronisation) sont écartées.
- **Classement automatique** des libellés dans un plan comptable simplifié (rubriques, comptes PCG, taux de TVA), modifiable dans Paramétrage. Les prélèvements GoCardless groupés sont ventilés client par client et les frais de prélèvement détectés.
- **Compte de résultat** en soldes intermédiaires de gestion, mois par mois et comparé à N-1. Chaque ligne se déplie par rubrique, puis par fournisseur ou client, jusqu'aux opérations.
- **Bilan simplifié** reconstitué en partie double (TVA, immobilisations et amortissements, IS provisionné, report à nouveau), avec fonds de roulement, BFR et trésorerie nette.
- **Trésorerie & CAF**, avec rapprochement bancaire (solde réel saisi, écart, doublons, opérations exclues).
- **Prévisionnel** 12 à 24 mois avec hypothèses modifiables et trois scénarios.
- **Clients & paiements** : calendrier des encaissements avec régularisations automatiques et ajustements manuels, statut de chaque client, relances prêtes à copier, factures à suivre, concentration.
- **Segmentation**, **Charges** (abonnements récurrents, dérives), **TVA**, **Recommandations**.
- **Exports** : Excel, CSV, FEC, sauvegarde complète JSON.

## Structure

```
index.html              page, styles et squelette de l'interface
js/engine.js            moteur comptable (lecture des exports, classement, états, prévisionnel)
js/app.js               interface (vues, graphiques, stockage, imports/exports)
js/vendor/              SheetJS Community Edition 0.18.5 (lecture/écriture Excel, licence Apache 2.0)
netlify.toml            configuration Netlify et en-têtes de sécurité
```

Aucune dépendance à installer, aucune étape de build.

## Mise en ligne

### 1. GitHub

```bash
cd pilotage-comptable
git init
git add .
git commit -m "Pilotage comptable"
git branch -M main
git remote add origin https://github.com/<votre-compte>/pilotage-comptable.git
git push -u origin main
```

Un dépôt **privé** est recommandé. Le code ne contient aucune donnée, mais autant ne pas l'exposer.

### 2. Netlify

1. Sur app.netlify.com : **Add new site → Import an existing project → GitHub**, puis choisissez le dépôt.
2. Laissez **Build command** vide et mettez `.` dans **Publish directory** (déjà prévu par `netlify.toml`).
3. **Deploy**. Chaque `git push` sur `main` redéploie automatiquement.

Variante sans GitHub : glissez le dossier `pilotage-comptable` sur app.netlify.com/drop.

## Données et confidentialité

- Les opérations, règles de classement et réglages sont enregistrés dans le **stockage local du navigateur** (localStorage) de l'appareil utilisé. Le site Netlify ne sert que des fichiers statiques : il ne reçoit jamais vos données.
- Conséquence : chaque navigateur a ses propres données. Pour passer d'un appareil à l'autre, utilisez **Paramétrage → Sauvegarde complète (JSON)**, puis **Restaurer une sauvegarde** sur l'autre appareil.
- Vider les données du navigateur efface la comptabilité : faites une sauvegarde JSON régulièrement.
- Ne versionnez jamais vos exports bancaires ni vos sauvegardes : le `.gitignore` les exclut.

### Reprendre les données de la version Claude

Dans la version hébergée sur Claude : **Paramétrage → Sauvegarde complète (JSON)**. Puis, sur le site Netlify : **Paramétrage → Restaurer une sauvegarde**. Opérations, règles de classement, segments, ajustements du calendrier, factures et hypothèses du prévisionnel sont repris.

## Différences avec la version Claude

- Données propres à chaque navigateur, au lieu d'une base partagée entre vos appareils et vos éditeurs.
- Le bouton « Analyse de direction financière par Claude » n'apparaît pas : il dépend de Claude.
- Les fichiers exportés sont téléchargés directement par le navigateur.

## Tester en local

```bash
cd pilotage-comptable
python3 -m http.server 8000
```

Puis ouvrez http://localhost:8000.

## Personnaliser

- Rubriques, comptes PCG et taux de TVA par défaut : tableau `RUB` dans `js/engine.js`.
- Libellés reconnus d'office (catégories Tiime, fournisseurs courants) : objet `DEF` ; codes MCC des paiements par carte : tableau `MCC`.
- Seuils et réglages par défaut (exercice, amortissement, IS, objectif de trésorerie) : `DEFAULT_SETTINGS`.

## Avertissement

Outil de pilotage de gestion fondé sur une comptabilité de trésorerie reconstituée depuis la banque. Les montants HT, la TVA, l'IS et le bilan sont des estimations à valider avec votre expert-comptable.
