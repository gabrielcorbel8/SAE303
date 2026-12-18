# Documentation administrateur – M2Droit

*Version du 18 décembre 2026*

Ce document s'adresse aux personnes chargées d'installer, de mettre à jour et de maintenir le site M2Droit. Il ne contient aucun mot de passe ni aucune clé d'accès : le site n'en utilise pas.

**Sommaire**

1. [Rappel de présentation](#1-rappel-de-présentation)
2. [Présentation technique](#2-présentation-technique)
3. [Guide de déploiement](#3-guide-de-déploiement)
4. [Exploitation et maintenance](#4-exploitation-et-maintenance)
5. [Sécurité et données personnelles](#5-sécurité-et-données-personnelles)
6. [Glossaire](#6-glossaire)

---

## 1. Rappel de présentation

### 1.1. L'application

M2Droit aide les étudiants à trouver un master en droit ou en sciences politiques en France. Le site rassemble 1 171 parcours, regroupés en environ 600 fiches : les parcours d'une même mention, proposés par un même établissement dans une même ville, forment une seule fiche.

Le site est disponible en français uniquement, sur ordinateur et sur mobile.

### 1.2. Les trois pages

| Page | Ce qu'elle propose |
|---|---|
| `index.html` – Accueil | Recherche par ville, mention et formation précédente. Deux graphiques : taille des promotions et top 10 des parcours les plus demandés en sciences politiques. Résultats par pages de 12 fiches. |
| `master.html` – Fiche d'un master | Établissement, mention, parcours, secteur disciplinaire et identifiants. Un amphithéâtre de 100 places représente le taux d'accès selon la formation précédente des candidats. |
| `carte.html` – Carte des masters | Carte de France avec un pointeur par ville, outre-mer compris. Un clic sur un pointeur n'affiche que les masters de la ville. |

### 1.3. Ce que l'administrateur gère

M2Droit n'a **ni interface d'administration, ni base de données, ni compte utilisateur**. Le site affiche des données fournies par d'autres services.

| Élément | Qui s'en occupe |
|---|---|
| Fichiers du site, mise en ligne, mises à jour | Administrateur de M2Droit |
| Formations, établissements et statistiques (API Masters Stats) | Le Mans Université |
| Logos des établissements | Plateforme Mon Master |

Une erreur dans une fiche (intitulé, ville, parcours) ne se corrige donc pas dans M2Droit. Il faut la signaler au responsable de l'API.

### 1.4. Contacts

- **Application** : Gabriel Corbel, au sein de l'agence.
- **Hébergement et API Masters Stats** : Le Mans Université.

---

## 2. Présentation technique

### 2.1. Architecture

M2Droit est un site statique en HTML, CSS et JavaScript. Tout s'exécute dans le navigateur du visiteur : le serveur web se contente d'envoyer les fichiers. Il n'y a ni PHP, ni Node.js, ni étape de compilation.

```
                        ┌─► Serveur web M2Droit   pages, styles, scripts, polices, fond de carte
                        │
Navigateur du visiteur ─┼─► API Masters Stats     formations et statistiques
                        │
                        ├─► Mon Master            logos des établissements
                        │
                        └─► jsDelivr (CDN)        bibliothèque ECharts (graphiques et carte)
```

### 2.2. Services externes

Le site a besoin de ces trois services. Aucun ne demande de clé d'accès.

| Service | Adresse | Si le service est indisponible |
|---|---|---|
| API Masters Stats | `https://la-lab4ce.univ-lemans.fr/masters-stats/api/rest` | Aucun master ne s'affiche, un message d'erreur apparaît |
| jsDelivr | `https://cdn.jsdelivr.net/npm/echarts@5.5.1/` | Les graphiques de l'accueil et la carte ne s'affichent pas |
| Mon Master | `https://monmaster.gouv.fr/api/logo/{code UAI}` | Les logos manquent, le reste fonctionne |

Appels faits à l'API Masters Stats :

| Appel | Utilisation |
|---|---|
| `GET /formations?q=droit&full-details=1` | Liste de tous les parcours |
| `GET /formations/{ifc}?full-details=1` | Détail d'un parcours |
| `GET /academies`, `/secteurs-disciplinaires`, `/etablissements`, `/mentions` | Référentiels |
| `POST /stats/search` | Statistiques de candidatures |

### 2.3. Organisation des fichiers

```
index.html, master.html, carte.html    les trois pages
css/main.css                           styles du site
scripts/
  storage.js                           mémoire de l'application
  network.js                           tous les appels réseau, adresse de l'API
  visDataPreprocessor.js               mise en forme des données
  visualisations.js                    graphiques, amphithéâtre et carte
  cards.js                             affichage d'une fiche dans les listes
  main.js, master.js, carte.js         démarrage de chaque page
assets/
  data/franceRegions.json              fond de carte des régions
  fonts/                               polices Stretch Pro et Utendo
  images/                              logo, mascotte et pointeur de la carte
```

Les scripts communiquent entre eux par un objet commun, `window.MAINAPP`. Leur ordre de chargement dans les pages HTML est donc important : il ne faut pas le modifier.

Les fichiers `package.json`, `package-lock.json` et `js/script.js` viennent du projet de départ. Le site ne s'en sert pas.

### 2.4. Données utilisées

| Donnée | Champ de l'API | Remarque |
|---|---|---|
| Identifiant du parcours | `ifc` | Présent dans l'adresse des fiches : `master.html?ifc=…` |
| Code de l'établissement | `etabUai` | Sert aussi à trouver le logo |
| Classement | `mention`, `secteur_disciplinaire`, `discipline` | 87 mentions |
| Lieu | `ville`, `code_postal`, `lieux`, `latitude`, `longitude` | Voir les limites en 2.6 |
| Statistiques | `nb` (candidatures), `prop` (propositions d'admission), `capacite` (places) | Campagne 2023, la seule disponible à ce jour |

Calculs faits par le site :

- **Taux d'accès** : propositions d'admission ÷ candidatures. Les chiffres de plusieurs parcours sont additionnés.
- **Taille des promotions** : petite jusqu'à 15 places, moyenne de 16 à 25, grande au-delà de 25.
- **Filtre « Formation précédente »** : garde les masters qui ont fait au moins une proposition à des candidats venant de cette formation.

### 2.5. Mémoire et cache

- **Réponses de l'API** : l'API autorise le navigateur à les garder 24 heures. Une correction dans les données peut donc mettre une journée à apparaître chez un visiteur. Cela ne concerne pas les statistiques de candidatures.
- **Dernière recherche** : elle est gardée dans l'onglet (`sessionStorage`, clé `m2droit.catalogue`) pour le retour aux résultats. Elle s'efface à la fermeture de l'onglet.
- **Scripts et styles** : chaque fichier porte un numéro de version (`main.css?v=26`). Il faut l'augmenter à chaque modification (voir 3.5).

### 2.6. Limites connues

| Limite | Conséquence |
|---|---|
| L'API indique l'alternance pour tous les parcours | Chaque fiche affiche « Alternance : Oui », même si c'est faux |
| L'API ne fournit pas les prix | Le site affiche une valeur fixe, qui dépend de l'alternance. Toutes les fiches indiquent donc « Prise en charge entreprise / OPCO » |
| L'API place environ 200 parcours dans une mauvaise ville | La carte corrige ces erreurs, mais pas l'accueil ni les fiches. Une recherche sur « Lyon » oublie par exemple des parcours lyonnais |
| Quelques formations sont hors du fond de carte (Nouvelle-Calédonie, Polynésie, étranger) | Elles n'ont pas de pointeur, mais restent dans la liste |
| Mon Master n'a pas de logo pour le code utilisé pour l'Université Toulouse Capitole, et l'image de remplacement `assets/card-placeholder.svg` est absente du projet | Une image cassée apparaît sur ses fiches dans les listes |

---

## 3. Guide de déploiement

### 3.1. Prérequis

**Côté serveur**

- Un hébergement web capable de servir des fichiers statiques (Apache, Nginx ou équivalent), avec 2 Mo d'espace libre.
- Un accès pour déposer les fichiers (SFTP, SSH ou interface de l'hébergeur), fourni par l'hébergeur.
- Le HTTPS, recommandé.

**Côté visiteur**

- JavaScript activé et une connexion internet.
- Un navigateur récent : Chrome ou Edge 105, Firefox 121, Safari 15.4, ou une version plus récente.

Il n'y a **rien à configurer** : ni base de données, ni clé, ni variable d'environnement.

### 3.2. Préparer les fichiers

Récupérer le projet, puis copier dans un dossier à part ce qui doit être mis en ligne :

```bash
git clone https://github.com/gabrielcorbel8/SAE303.git
cd SAE303
mkdir ../m2droit
cp -R index.html master.html carte.html css scripts assets ../m2droit/
```

Ne pas mettre en ligne le reste du dépôt : `.git`, `README.md`, `dossier-administrateur.md`, `package.json`, `package-lock.json` et `js/`.

### 3.3. Tester avant la mise en ligne

Ouvrir un fichier HTML par double-clic ne suffit pas : la carte ne se charge pas sans serveur web. Avec Python installé :

```bash
cd ../m2droit
python3 -m http.server 8080
```

Ouvrir ensuite `http://localhost:8080` et dérouler les vérifications du point 3.6. `Ctrl + C` arrête le serveur.

### 3.4. Mettre en ligne

1. Déposer **le contenu** du dossier `m2droit` dans le dossier public de l'hébergement, en gardant la même arborescence. Exemple en SSH, avec les informations données par l'hébergeur :

   ```bash
   scp -r ./* utilisateur@serveur:/chemin/du/site/
   ```

2. Ouvrir l'adresse du site et dérouler les vérifications du point 3.6.

Le site fonctionne à la racine d'un domaine ou dans un sous-dossier, sans modification.

### 3.5. Publier une nouvelle version

1. **Garder une copie** du dossier actuellement en ligne.
2. **Récupérer la nouvelle version** avec `git pull`.
3. **Vérifier les numéros de version.** Pour chaque fichier modifié dans `css/` ou `scripts/`, le nombre après `?v=` doit avoir augmenté dans **toutes les pages HTML** qui l'utilisent. Sinon, certains visiteurs garderont l'ancien fichier.
4. **Préparer, tester et déposer** les fichiers (points 3.2 à 3.4), en commençant par un dossier `m2droit` vide.
5. **Vérifier** le site en ligne (point 3.6).

**En cas de problème**, remettre en ligne la copie faite à l'étape 1. Aucune donnée ne peut être perdue, puisque le site n'en enregistre pas.

### 3.6. Vérifications

- [ ] **Accueil** : les deux graphiques s'affichent et les trois filtres sont utilisables.
- [ ] **Recherche** : « Rennes » puis « Rechercher » affiche des fiches avec leur logo.
- [ ] **Fiche** : un clic sur une fiche ouvre la page du master, avec l'amphithéâtre et son taux d'accès.
- [ ] **Retour** : « Retour aux résultats » retrouve la même liste.
- [ ] **Carte** : les pointeurs s'affichent et un clic sur l'un d'eux filtre la liste.
- [ ] **Mobile** : les trois pages restent lisibles sur un téléphone.

### 3.7. Changer l'adresse de l'API

L'adresse est définie à un seul endroit, la constante `BASE_API_URL` dans `scripts/network.js`. Après modification, augmenter le numéro de version de `network.js` dans les trois pages.

La nouvelle API doit être en HTTPS si le site l'est aussi, et autoriser les appels venant d'un autre domaine (CORS). L'API actuelle remplit ces deux conditions.

---

## 4. Exploitation et maintenance

### 4.1. Résoudre un problème

Pour un diagnostic, ouvrir les outils de développement du navigateur (`F12`). Les messages du site commencent par `[M2Droit]` dans l'onglet *Console*.

| Symptôme | Cause probable | Que faire |
|---|---|---|
| « Erreur de chargement des données » | API indisponible | Ouvrir `https://la-lab4ce.univ-lemans.fr/masters-stats/api/rest/academies`. Sans réponse, contacter Le Mans Université |
| Les masters s'affichent, mais pas les graphiques ni la carte | jsDelivr bloqué ou indisponible | Tester depuis un autre réseau et vérifier le pare-feu |
| « La carte n'a pas pu être chargée » | `franceRegions.json` absent, ou page ouverte sans serveur web | Vérifier que `assets/data/` est en ligne |
| Une modification n'apparaît pas | Ancien fichier en cache | Vérifier les numéros `?v=`, puis recharger avec `Ctrl + F5` (`Cmd + Maj + R` sur Mac) |
| Polices ou images absentes | Fichier manquant, ou majuscules différentes dans son nom | Comparer avec l'arborescence du point 2.3 |
| Une ville est mal placée sur la carte | Erreur de localisation dans l'API | Compléter la table `VILLES_CONNUES` dans `scripts/visDataPreprocessor.js` et signaler l'erreur |

### 4.2. Nouvelle campagne d'admission

Le site utilise automatiquement l'année la plus récente fournie par l'API : il n'y a rien à importer. Une fois les données mises à jour par Le Mans Université :

1. Dérouler les vérifications du point 3.6.
2. Ouvrir la carte et chercher d'éventuels pointeurs mal placés, par exemple pour un nouvel établissement.
3. Mettre à jour les chiffres cités dans ce document.

### 4.3. Sauvegardes

Le code source et son historique sont conservés sur GitHub. Le site n'enregistre aucune donnée, il n'y a donc rien d'autre à sauvegarder. La sauvegarde des données de l'API relève de Le Mans Université.

### 4.4. Mettre à jour ECharts

La version d'ECharts est fixée à 5.5.1 dans les trois pages HTML. Pour en changer, modifier l'adresse dans chacune d'elles, puis tester les graphiques et la carte avant la mise en ligne.

---

## 5. Sécurité et données personnelles

### 5.1. Sécurité

- Le site n'a ni compte, ni mot de passe, ni clé. L'accès à protéger est celui de l'hébergement et du dépôt GitHub.
- Ne jamais ajouter de clé ou de mot de passe dans les fichiers : tout visiteur peut les lire.
- Les mises à jour du serveur relèvent de l'hébergeur, celles du code et d'ECharts de l'agence.

### 5.2. Données personnelles (RGPD)

- M2Droit n'a ni formulaire d'inscription, ni outil de mesure d'audience, et ne dépose aucun cookie.
- Le serveur de Mon Master, lui, peut déposer un cookie technique quand il envoie un logo.
- Les critères de recherche restent dans l'onglet du visiteur et ne sont pas envoyés au serveur de M2Droit.
- Les statistiques de candidatures sont des totaux par formation, sans information nominative.
- Le navigateur du visiteur contacte directement Le Mans Université, Mon Master et jsDelivr. Ces services reçoivent donc son adresse IP, comme pour toute visite d'un site. Le serveur qui héberge M2Droit peut aussi la conserver dans ses journaux.

Le texte d'information se trouve dans la fenêtre « RGPD », en bas de chaque page. Il est écrit dans les trois fichiers HTML : toute modification doit être faite trois fois. Il cite un délégué à la protection des données (DPO), nous n'avons pas mis de contact pour la rgpd étant donné que c'est un projet étudiant.

---

## 6. Glossaire

| Terme | Définition |
|---|---|
| **API** | Service qui fournit des données à une application. |
| **CDN** | Réseau de serveurs qui distribue des fichiers courants, ici la bibliothèque ECharts. |
| **CORS** | Autorisation donnée par un serveur pour que d'autres sites utilisent ses données. |
| **ECharts** | Bibliothèque JavaScript qui dessine les graphiques et la carte. |
| **IFC** | Identifiant d'un parcours de master sur Mon Master. |
| **Mention / parcours** | La mention est l'intitulé du diplôme, le parcours sa spécialisation. |
| **Site statique** | Site composé de fichiers envoyés tels quels, sans programme côté serveur. |
| **UAI** | Code officiel d'un établissement d'enseignement. |
