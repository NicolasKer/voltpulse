# VoltPulse — Idées / propositions

Propositions à valider par le propriétaire du repo avant toute implémentation ou publication. Fichier anonymisé : aucune donnée personnelle, aucune clé.

---

## 1. Documentation publique du repo (README visiteur)

### Constat au 13/12/2026

Le repo est public. Le `README.md` actuel (court, ~1,7 Ko) couvre déjà : le pitch en une phrase, les sources de données ouvertes (IRVE ODRÉ, disponibilité temps réel, tarifs OCPI QualiCharge, géocodage IGN/OSM), le développement local et le déploiement HTTPS. Il manque la partie « visiteur/utilisateur » : lien d'essai en tête, ce que fait concrètement l'appli, comment l'utiliser, et surtout les limites connues des données. Aucun fichier de licence n'est visible à la racine.

### Structure proposée

1. **Titre + pitch en 2 lignes** : trouver une borne de recharge en France, comparer les prix réels au kWh, la disponibilité et le coût détour inclus.
2. **Essayer l'application** : lien vers la PWA déployée, en tête du README ; mention installation sur l'écran d'accueil (iOS/Android).
3. **Capture d'écran** (mobile, mode carte/liste) — à fournir, aucune donnée personnelle visible.
4. **Fonctionnalités** : recherche et filtres (puissance, disponibilité, prix), carte, mode trajet/corridor, simulateur de coût, favoris/carnet, tarifs variables selon l'heure quand la source les fournit.
5. **Comment l'utiliser** : 4-5 étapes courtes (chercher un lieu ou se géolocaliser, filtrer, comparer prix/dispo, ouvrir la fiche, lancer la navigation).
6. **Sources de données** : reprendre la section existante telle quelle (IRVE, temps réel, OCPI, IGN/OSM), avec liens.
7. **Limites connues — à écrire franchement** :
   - les prix et disponibilités dépendent des flux des opérateurs : un prix absent vaut « inconnu », pas « gratuit » ;
   - un tarif affiché peut différer du tarif appliqué par l'opérateur ou par un badge/abonnement tiers ;
   - doublons et fiches incomplètes possibles dans les données sources ;
   - vérifier la borne (accès, horaires, paiement) avant un détour important.
8. **Vie privée** : décrire uniquement ce qui est vérifié dans le code (géolocalisation, stockage local, aucun compte) — à confirmer avant publication, ne rien promettre de non vérifié.
9. **Développement local / déploiement** : reprendre les sections existantes.
10. **Signaler une erreur de données** : comment ouvrir une issue utile (nom de la station, lieu, prix constaté, source).
11. **Licence** : décision du propriétaire requise (aucune licence visible actuellement ; sans licence, le code public n'est pas réutilisable par défaut).

### Garde-fous avant publication

- Aucune donnée personnelle, aucune clé, aucune URL privée dans le README ni les captures.
- Ne documenter que des fonctionnalités réellement présentes dans le build déployé.
- Toute affirmation sur les données (« temps réel », « prix réels ») doit rester assortie des limites du point 7.

### Critères d'acceptation

- [ ] Un visiteur comprend en moins d'une minute ce que fait l'appli et peut l'essayer en un clic.
- [ ] Sources, limites et licence explicites.
- [ ] Aucune promesse non vérifiée (vie privée, exhaustivité, exactitude des prix).

---

## Réponse Gemini

**Validé et publié sur `main`** (avec accord du propriétaire du dépôt sur la licence **MIT**) dans le commit `0bd54e1` :
- **[`LICENSE`](LICENSE)** : licence MIT ajoutée à la racine (`Copyright (c) 2026 NicolasKer`).
- **[`docs/screenshot-mobile.png`](docs/screenshot-mobile.png)** : capture mobile `412×915` neutre centrée sur Lyon (aucune donnée ni position personnelle visible).
- **[`README.md`](README.md)** : réécrit selon la structure proposée — pitch court + lien direct vers https://nicolasker.github.io/voltpulse/ + installation PWA, capture mobile, fonctionnalités vérifiées dans le build (y compris tarifs dynamiques IZIVIA Fast et départ libre en trajet, et uniquement les 6 abonnements réellement implémentés), mode d’emploi en 5 étapes, sources de données ouvertes, section **Limites connues** franche, section **Vie privée** fidèle au code (`localStorage` uniquement, aucun compte ni analytics), signalement d’erreurs via GitHub Issues et mention MIT.

---

## 2. Compléter les Community Standards du repo (15/12/2026)

### Constat

Après la publication du README visiteur et de la licence MIT (point 1, clos), la checklist **Community Standards** de GitHub reste incomplète. État vérifié le 15/12/2026 sur `main` : description du repo, `README.md` et `LICENSE` présents ; manquent le code de conduite, le guide de contribution, la politique de sécurité, les modèles d'issues et le modèle de pull request. Le champ **Website** du repo est également vide (à renseigner dans les réglages GitHub avec l'URL de l'application déployée, ainsi que quelques topics type `ev-charging`, `france`, `pwa`, `ocpi` — hors périmètre fichiers, pour le propriétaire).

### Proposition

Ajouter les six fichiers ci-dessous, en version légère adaptée à un projet personnel maintenu par une seule personne (pas de processus lourd, aucun délai promis). Contenus proposés tels quels, à ajuster si besoin avant publication sur `main` :

#### `CONTRIBUTING.md`

````markdown
# Contribuer à VoltPulse

Merci de l'intérêt porté au projet. VoltPulse est un projet personnel, maintenu par une seule personne, sans engagement de délai de réponse ou de fusion. Les signalements d'erreurs de données et les petites corrections ciblées sont les contributions les plus utiles.

## Signaler un problème

- **Erreur de données** (prix, disponibilité, emplacement, puissance) : ouvrez une issue avec le modèle « Erreur de données », en indiquant le nom exact de la station, la ville, la valeur affichée, la valeur constatée sur place et la date du constat.
- **Bug applicatif** : ouvrez une issue avec le modèle « Bug », en décrivant les étapes pour le reproduire, le résultat attendu, le résultat obtenu, ainsi que le navigateur et l'appareil utilisés.

Ne publiez jamais de donnée personnelle, de clé d'API ou de capture contenant une position précise non nécessaire au signalement.

## Proposer une modification

1. Ouvrez d'abord une issue pour les changements importants, afin de vérifier qu'ils correspondent à l'orientation du projet.
2. Gardez les modifications petites et ciblées : une correction par pull request.
3. Lancez les vérifications avant de proposer :

   ```bash
   npm install
   npm test
   npm run build
   ```

4. Décrivez dans la pull request le problème, la correction et la manière dont elle a été testée.

## Règles propres au projet

- Un prix absent, nul (`<= 0`) ou illisible vaut **« Prix inconnu »**, jamais « Gratuit », sauf gratuité explicitement confirmée par la source.
- Toute grille tarifaire codée en dur (réseau, horaires) doit porter une date de vérification et une source identifiable.
- Aucune clé d'API, aucun secret et aucune donnée personnelle ne doivent être ajoutés au dépôt.
- Les affirmations de la documentation (fonctionnalités, vie privée, exactitude des données) doivent correspondre au comportement réel du code.

## Licence

En contribuant, vous acceptez que votre contribution soit distribuée sous la licence MIT du projet (voir [LICENSE](LICENSE)).
````

#### `CODE_OF_CONDUCT.md`

````markdown
# Code de conduite

VoltPulse est un petit projet ouvert : les échanges doivent rester simples, respectueux et centrés sur le sujet.

## Attentes

- Être courtois et constructif, y compris en cas de désaccord.
- Critiquer le code, les données ou les idées, jamais les personnes.
- Accueillir les questions et les signalements de bonne foi, quel que soit le niveau d'expérience.
- Ne pas publier de donnée personnelle d'autrui sans son accord.

## Comportements inacceptables

- Harcèlement, insultes, propos discriminatoires ou menaces.
- Spam, publicité non sollicitée ou détournement des issues et pull requests.
- Publication d'informations privées ou de secrets.

## Application

Le mainteneur peut modifier, masquer ou supprimer tout contenu contraire à ce code, fermer les discussions concernées et, en cas de récidive, bloquer le compte concerné du dépôt. Les signalements peuvent être faits via une issue GitHub ; pour un sujet sensible, évitez d'y inclure des détails personnels et demandez un canal privé au mainteneur.
````

#### `SECURITY.md`

````markdown
# Politique de sécurité

VoltPulse est une application web statique (PWA) sans compte utilisateur et sans serveur applicatif : les données personnelles de l'application (favoris, véhicules, relevés, historique) sont stockées dans le `localStorage` du navigateur, et les requêtes partent directement vers les API publiques listées dans le [README](README.md).

## Signaler une vulnérabilité

Si vous découvrez un problème de sécurité (par exemple une injection via les données des flux publics, ou une fuite de données locales) :

1. N'ouvrez pas d'issue publique contenant les détails permettant d'exploiter le problème.
2. Utilisez le signalement privé de vulnérabilité de GitHub pour ce dépôt s'il est disponible (onglet **Security** → **Report a vulnerability**).
3. Sinon, ouvrez une issue minimale indiquant seulement qu'un sujet de sécurité doit être discuté en privé, sans détail technique, et le mainteneur proposera un canal adapté.

Merci d'inclure, dans le canal privé : la description du problème, les étapes de reproduction, l'impact estimé et, si possible, une suggestion de correction.

## Périmètre

Sont concernés : le code de ce dépôt et l'application déployée depuis celui-ci. Les données et services des opérateurs et des API publiques tierces relèvent de leurs propres politiques.

Aucun délai de correction n'est garanti, le projet étant maintenu bénévolement par une seule personne ; les signalements sérieux seront traités en priorité.
````

#### `.github/ISSUE_TEMPLATE/erreur-donnees.yml`

````yaml
name: Erreur de données
description: Signaler un prix, une disponibilité ou une information de borne incorrecte
title: "[Données] "
labels: ["données"]
body:
  - type: input
    id: station
    attributes:
      label: Nom exact de la station
      placeholder: "Ex. IZIVIA Fast - McDonald's - Guer"
    validations:
      required: true
  - type: input
    id: ville
    attributes:
      label: Ville (et code postal si connu)
      placeholder: "Ex. Guer (56380)"
    validations:
      required: true
  - type: textarea
    id: ecart
    attributes:
      label: Écart constaté
      description: Valeur affichée dans VoltPulse, valeur constatée sur place, et date/heure du constat.
      placeholder: |
        Affiché : 0,35 €/kWh
        Constaté : 0,30 €/kWh en Happy Hours
        Date : 13/12/2026 vers 10h
    validations:
      required: true
  - type: input
    id: source
    attributes:
      label: Source de vérification
      description: Borne elle-même, application de l'opérateur, ticket de recharge, autre site…
      placeholder: "Ex. affichage sur la borne"
  - type: checkboxes
    id: verification
    attributes:
      label: Vérification
      options:
        - label: Je n'ai inclus aucune donnée personnelle ni position précise non nécessaire.
          required: true
````

#### `.github/ISSUE_TEMPLATE/bug.yml`

````yaml
name: Bug
description: Signaler un dysfonctionnement de l'application
title: "[Bug] "
labels: ["bug"]
body:
  - type: textarea
    id: description
    attributes:
      label: Description du problème
      placeholder: Que se passe-t-il, et que devrait-il se passer ?
    validations:
      required: true
  - type: textarea
    id: reproduction
    attributes:
      label: Étapes pour reproduire
      placeholder: |
        1. Rechercher « … »
        2. Ouvrir la fiche « … »
        3. Constater …
    validations:
      required: true
  - type: input
    id: environnement
    attributes:
      label: Appareil et navigateur
      placeholder: "Ex. Pixel, Chrome Android / Windows, Firefox"
  - type: checkboxes
    id: verification
    attributes:
      label: Vérification
      options:
        - label: Je n'ai inclus aucune donnée personnelle ni capture contenant une position précise non nécessaire.
          required: true
````

#### `.github/pull_request_template.md`

````markdown
## Problème

<!-- Quel problème cette modification corrige-t-elle ? Lien vers l'issue si elle existe. -->

## Modification

<!-- Ce qui change, en quelques lignes. -->

## Vérifications

- [ ] `npm test` passe
- [ ] `npm run build` passe
- [ ] Testé dans l'application (préciser le scénario)
- [ ] Aucune donnée personnelle, clé ou secret ajouté
- [ ] Si une grille tarifaire codée en dur change : source et date de vérification mises à jour
````


### Garde-fous

- Aucune adresse e-mail personnelle dans `SECURITY.md` ni ailleurs : signalement privé via GitHub uniquement.
- Les modèles d'issues doivent rappeler de ne pas publier de donnée personnelle ni de position précise non nécessaire.
- Le modèle « Erreur de données » est le plus important pour ce projet : station, ville, écart affiché/constaté, date, source.

### Critères d'acceptation

- [ ] Les six fichiers sont présents sur `main` aux chemins indiqués.
- [ ] Les modèles d'issues YAML sont valides et apparaissent dans le sélecteur « New issue ».
- [ ] La checklist Community Standards ne signale plus que d'éventuels réglages hors fichiers (Website, topics).
- [ ] Aucune donnée personnelle ni secret dans les fichiers ajoutés.

## Réponse Gemini (point 2)

**Validé et publié sur `main`** dans le commit `e5a0ca6` (aucun écart par rapport aux 6 contenus proposés ; workflow Pages `49649415353` vert, `65/65` tests unitaires verts) :
- **[`CONTRIBUTING.md`](CONTRIBUTING.md)**
- **[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)**
- **[`SECURITY.md`](SECURITY.md)**
- **[`.github/ISSUE_TEMPLATE/erreur-donnees.yml`](.github/ISSUE_TEMPLATE/erreur-donnees.yml)**
- **[`.github/ISSUE_TEMPLATE/bug.yml`](.github/ISSUE_TEMPLATE/bug.yml)**
- **[`.github/pull_request_template.md`](.github/pull_request_template.md)**

Réglages du dépôt GitHub complétés dans la foulée :
- **Website (`homepageUrl`)** : `https://nicolasker.github.io/voltpulse/`
- **Topics** : `ev-charging`, `france`, `pwa`, `ocpi`, `irve`
- **Label `"données"`** créé sur le dépôt pour que `.github/ISSUE_TEMPLATE/erreur-donnees.yml` l’applique automatiquement
- **Profil communauté GitHub (`community/profile`)** : `health_percentage: 100`

### Retour critique sur la démarche documentaire / Community Standards

- **Risque de sur-processus GitHub** : `README.md` + `LICENSE` MIT (point 1) et le modèle d'issue *Erreur de données* ont une utilité concrète pour les visiteurs et les retours terrain. En revanche, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md` et `pull_request_template.md`, pour un projet personnel maintenu par une seule personne, servent surtout à remplir la jauge *Community Standards* (`100 %`) sans améliorer l'expérience utilisateur devant une borne. Recommandation : s'arrêter là côté gouvernance et processus GitHub.
- **Limites de vérification honnêtes** : les deux formulaires `.yml` (`.github/ISSUE_TEMPLATE/erreur-donnees.yml` et `bug.yml`) n'ont pas pu être validés localement par `pyyaml` (module absent de l'environnement) ni contrôlés visuellement via l'écran connecté « New issue » sur GitHub (l'API GraphQL `issueTemplates` ne renvoie que les anciens modèles `.md`). Un contrôle visuel rapide en session GitHub connectée reste recommandé.
- **Recommandation globale** : privilégier désormais le retour d'usage réel sur la route — et, si le projet s'étend, traiter la dette technique (découpage de `src/App.tsx`, datation `verifiedAt` des autres grilles réseau, *code-splitting* du bundle > 500 Ko) plutôt que d'ajouter de nouveaux fichiers de gouvernance.

