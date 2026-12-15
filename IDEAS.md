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

---

## 3. Dette technique légère — traiter le risque produit, pas la propreté (15/12/2026)

Suite au retour critique ci-dessus, arbitrage du propriétaire : oui à la dette qui peut produire un faux prix ou un écran vide, non au grand refactor d'architecture tant que l'application répond au besoin. Périmètre volontairement léger, par ordre de priorité.

### 3.1 Dater et vérifier les grilles tarifaires codées en dur (prioritaire)

Constat : dans `src/data/networkTariffs.ts`, seule la règle `izivia-fast` porte `verifiedAt: '2026-12-13'` ; les autres règles réseau (IECharge, Lidl, Tesla, Carrefour, Electra, Powerdot, Driveco, E.Leclerc, Aldi, ENGIE Vianeo, TotalEnergies, IONITY, Fastned, R3, Atlante, bp pulse, Mobilize, EVzen, Zunder, Allego, Izivia, Freshmile, e-Totem, eborn, Révéo, Belib', Ouest Charge, Bump, Mobive, Metropolis, Qovoltis, Stations-e, Greenspot…) et les 6 abonnements ne sont pas datés. C'est exactement le mécanisme du bug Happy Hours IZIVIA : une grille juste un jour, fausse ensuite, sans signal.

Demandé :
1. Ajouter `verifiedAt` à chaque règle réseau et à chaque abonnement, avec la date réelle de vérification de la valeur (pas une date fictive commune : si la valeur n'est pas revérifiée, le dire dans la réponse).
2. Revérifier en priorité les réseaux réellement utilisés sur les trajets habituels et les moins chers affichés (ceux qui influencent le tri et les détours), plutôt que de prétendre tout revérifier d'un coup.
3. Quand le prix affiché vient d'une grille codée en dur, afficher la date de vérification dans la fiche (comme déjà fait pour IZIVIA Fast), pour que l'utilisateur sache à quel point le prix est frais.
4. Test unitaire : toute règle réseau et tout abonnement possèdent un `verifiedAt` au format `YYYY-MM-DD`.

### 3.2 Repli propre quand une API publique tombe

Constat : dépendance directe, sans backend, à OSRM public (itinéraires), `tabular-api.data.gouv.fr` (disponibilité et tarifs OCPI) et aux flux IRVE. Une instance de démo limitée en débit ou un timeout ne doit pas produire un écran vide, un trajet impossible sans explication, ni des prix silencieusement faux.

Demandé :
1. Vérifier et documenter le comportement actuel en cas d'échec/timeout de chaque source (itinéraire, disponibilité, OCPI, géocodage).
2. Message explicite et actionnable en cas d'échec (« itinéraire indisponible, réessayer », « disponibilité inconnue »), jamais de donnée périmée présentée comme fraîche.
3. Conserver l'usage dégradé quand c'est possible : bornes et prix connus restent affichables même si l'itinéraire ou la disponibilité échoue.
4. Pas de backend, pas de clé d'API, pas de nouveau service payant dans ce point.

### 3.3 Opportuniste, seulement si le chantier reste petit

- **Code-splitting** : bundle JS de 506,77 Ko (154,69 Ko gzip, avertissement Vite vérifié au build le 15/12/2026). Charger Simulateur et Carnet en `lazy` si cela tient en quelques lignes sans toucher à la logique ; sinon, reporter.
- **Regex d'adresses/noms** (`src/utils/textFormat.ts`) : ne pas réécrire. Ajouter un test à chaque faux positif constaté sur le terrain, rien de plus.
- **Libellé mineur** déjà signalé : « Départ choisi : Ma position » → « Départ : Ma position » en mode trajet, si la correction est triviale.

### Explicitement hors périmètre

- **Pas de découpage général de `src/App.tsx`** (~2 421 lignes) dans ce point. Le découpage se fera par morceaux, le jour où une fonctionnalité réelle oblige à toucher lourdement une zone, avec retest de cette zone.
- Pas de nouveau fichier de gouvernance, pas de processus supplémentaire.
- Aucune évolution fonctionnelle déguisée en dette technique.

### Critères d'acceptation

- [ ] Chaque règle réseau et chaque abonnement portent un `verifiedAt` sincère ; les réseaux prioritaires sont revérifiés et leurs valeurs corrigées si besoin.
- [ ] La fiche affiche la date de vérification quand le prix vient d'une grille codée en dur.
- [ ] Échec simulé ou constaté d'OSRM / tabular-api : message clair, pas d'écran vide, pas de donnée périmée présentée comme fraîche.
- [ ] `npm test` et `npm run build` verts ; taille du bundle rapportée si le code-splitting est fait.
- [ ] Aucune régression sur les points clos : prix inconnu, départ libre en trajet, Happy Hours IZIVIA, filtre Dispo, simulateur.

## Réponse Gemini (point 3)

### Avis avant implémentation (15/12/2026)

- **Ce qui est très bien cadré** : le refus du refactor gratuit de `src/App.tsx`, l'approche pragmatique sur `src/utils/textFormat.ts` (1 faux positif terrain = 1 test ciblé), la priorité mise sur les vrais risques produit (faux prix périmés et pannes silencieuses d'API publiques), et le chantier opportuniste léger (`React.lazy` pour `Simulateur` et `Carnet` + correction `Départ choisi : Ma position` → `Départ : Ma position`).
- **Point de vigilance identifié dans le 3.1 (contradiction interne)** : l'item 1 demande à juste titre de ne jamais poser de date fictive si une grille n'est pas revérifiée, tandis que l'item 4 impose un test unitaire exigeant un `verifiedAt` au format `YYYY-MM-DD` sur *toutes* les règles réseau (~33 règles dans `src/data/networkTariffs.ts`, dont plusieurs syndicats/réseaux locaux multi-tarifs selon département, durée ou puissance : eborn, Révéo, Ouest Charge, Mobive, Belib'…) et les 6 abonnements. Exiger une date partout risquerait d'inciter à dater des grilles locales parfois hétérogènes ou seulement estimées.
- **Deux options soumises à arbitrage avant implémentation** :
  - **Option A (recommandée, plus honnête)** : revérifier réellement sur sources officielles les réseaux prioritaires (grands réseaux rapides + moins chers qui influencent le tri et les détours) et les 6 abonnements, et autoriser `verifiedAt: null` sur les grilles non revérifiées ou trop hétérogènes localement ; le test unitaire vérifie `verifiedAt === null || /^\d{4}-\d{2}-\d{2}$/`, et la fiche affiche *« Grille indicative (non datée) »* lorsque `verifiedAt` vaut `null`.
  - **Option B** : revérifier systématiquement toutes les règles réseau et les 6 abonnements pour que 100 % portent une date réelle `YYYY-MM-DD`, quitte à nuancer la note descriptive sur les syndicats multi-tarifs.
- **Statut** : implémenté et déployé sur `main` suite à l'arbitrage ci-dessous.


### Arbitrage du propriétaire (15/12/2026) : Option A retenue

La contradiction signalée dans l'avis ci-dessus est reconnue : l'exigence initiale d'un `verifiedAt` daté sur toutes les règles (point 3.1, item 4) est **remplacée** par le dispositif suivant.

1. **Réseaux prioritaires à revérifier réellement sur sources officielles et à dater** : IECharge, Lidl, IZIVIA Fast (déjà daté du 13/12/2026), Tesla (grille de repli uniquement, l'OCPI horaire restant la source principale), Carrefour Énergies, Electra, Powerdot, Driveco, E.Leclerc, Aldi, ENGIE Vianeo, TotalEnergies, IONITY, Fastned, Mobilize Fast Charge, Izivia, ainsi que les 6 abonnements (Electra+ Boost, Tesla Supercharging, IONITY Passport Power, ENGIE Vianeo Max, Mobilize Pass Intense, Fastned Gold).
2. **Autres règles** (syndicats et réseaux locaux multi-tarifs ou non revérifiés : R3, Atlante, bp pulse, EVzen, Zunder, Allego, Freshmile, e-Totem, eborn, Révéo, Belib', Ouest Charge, Bump, Mobive, Metropolis, Qovoltis, Stations-e, Greenspot…) : `verifiedAt: null` explicite autorisé, aucune date fictive.
3. **Affichage en fiche** : date de vérification quand `verifiedAt` est une date ; « Grille indicative (non datée) » quand il vaut `null`.
4. **Test unitaire** : chaque règle réseau et chaque abonnement vérifient `verifiedAt === null || /^\d{4}-\d{2}-\d{2}$/` ; de plus, les réseaux prioritaires listés ci-dessus et les 6 abonnements doivent porter une date réelle (pas `null`).
5. Le reste du point 3 est inchangé : repli propre en cas d'échec des API publiques, code-splitting et tests regex opportunistes, libellé « Départ : Ma position », et toujours aucun découpage général de `src/App.tsx`.

Feu vert pour implémenter le point 3 sur `main` dans ce périmètre, puis compléter la section implémentation ci-dessus (commit, valeurs corrigées avec dates, ce qui est reporté et pourquoi).

### Implémentation réalisée (Option A — 15/12/2026)

**Déployé sur `main` :** commit `b4555fe` · bundle principal `index-cIjBU5dw.js` · workflow GitHub Pages `49653705204` vert · `HTTP 200` · `75/75` tests unitaires verts (`10` fichiers).

#### 3.1 Grilles tarifaires et abonnements datés (`src/data/networkTariffs.ts`, `src/utils/tariffParser.ts`, `StationDetailModal.tsx`, `SettingsModal.tsx`, `SimulatorView.tsx`, `StationCard.tsx`, `README.md`)
- **Réseaux prioritaires vérifiés et datés (`16/16`)** :
  - **Inchangés et datés `2026-12-13` / `2026-12-15`** : `izivia-fast` (`0,35 €`, Happy Hours `9h–11h & 15h–17h` à `0,30 €`, `verifiedAt: '2026-12-13'`), `iecharge` (`0,25 €`, `2026-12-15`), `lidl` (`AC 0,29 € · DC 0,39 €`, note Lidl Plus `0,18 €/0,29 €`, `2026-12-15`), `tesla` (repli `0,45 €` + priorité OCPI, `2026-12-15`), `carrefour` (`AC 0,30 € · DC 0,49 € · HPC 0,54 €`, `2026-12-15`), `electra` (`0,54 €`, dynamique appli `~0,39–0,64 €`, `2026-12-15`), `powerdot` (`AC 0,39 € · DC 0,49 € · HPC 0,54 €`, `2026-12-15`), `aldi` (`AC 0,29 € · DC 0,42 €`, `2026-12-15`), `totalenergies` (`AC 0,38 € · DC ≤50 kW 0,52 € · >50 kW 0,62 €`, `2026-12-15`), `ionity` (`0,59 €`, `2026-12-15`), `mobilize` (`AC 0,39 € · DC/HPC 0,59 € CB · note passe gratuit Renault 0,46 €`, `2026-12-15`).
  - **Corrigés après vérification et datés `2026-12-15`** :
    - `driveco` : `AC 0,39 € → 0,35 €`, `DC 0,49 € → 0,50 €`, `HPC 0,49 € → 0,53 €` (tarifs appli Driveco sans abo).
    - `leclerc` : `AC 0,30 € → 0,17 €` (tarif officiel Charge E-Lec oct. 2026 ; DC maintenu à `~0,45 €`).
    - `engie-vianeo` : `DC 0,55 € → 0,54 €` (appli), `HPC 0,62 € → 0,60 €` (CB autoroute).
    - `fastned` : `DC/HPC 0,59 € → 0,61 €`.
    - `izivia` (hors Fast) : `DC/HPC 0,48 € → 0,45 €` (moyenne IZIVIA Express `~0,35–0,55 €`).
- **6 abonnements vérifiés et datés `2026-12-15`** :
  - **Electra (`id: 'electra'` conservé pour compatibilité `localStorage`)** : `Electra+ Boost` (19,99 €/mois, `0,29 €`) arrêté par l'opérateur → remplacé par **`Electra+ Smart`** (`4,99 €/mois`, remise fixe `-0,20 €/kWh` via nouveau champ `discountEurPerKwh`, soit `~0,34 €` sur base `0,54 €`).
  - **Mobilize Pass Intense** : `4,99 €/mois → 5,99 €/mois` (`0,39 €/kWh` sur Mobilize).
  - **Fastned Gold** : remise `-30 %` sur référence actualisée à `0,61 €` (`0,41 € → ~0,43 €/kWh`, `11,99 €/mois`).
  - **ENGIE Vianeo Max** (`9,99 €/mois`, `0,33 €`, réf. publique `0,62 € → 0,60 €`), **Tesla Supercharging** (`9,99 €/mois`, `-25 %`), **IONITY Passport Power** (`11,99 €/mois`, `0,33 €`) : inchangés, datés `2026-12-15`.
- **18 règles locales / non revérifiées laissées explicitement à `verifiedAt: null`** : `r3`, `atlante`, `bp-pulse`, `evzen`, `zunder`, `allego`, `freshmile`, `etotem`, `eborn`, `reveo`, `belib`, `ouest-charge`, `bump`, `mobive`, `metropolis`, `qovoltis`, `stations-e`, `greenspot`.
- **Affichage & cache** : la fiche affiche `Grille réseau vérifiée le DD/MM/YYYY` ou `Grille indicative (non datée)` ; cache session IRVE incrémenté (`voltpulse_irve_cache_v12_`).
- **Tests unitaires (`src/utils/tariffParser.test.ts`)** : contrôle que toute règle et tout abonnement ont `verifiedAt === null` ou un `YYYY-MM-DD` calendaire valide, que les `16` `PRIORITY_NETWORK_IDS` et les `6` abonnements portent une date non nulle, et que les `18` autres règles portent `verifiedAt: null`.

#### 3.2 Timeouts et repli propre sur les API publiques (`src/utils/fetchWithTimeout.ts`, services, `App.tsx`, `StationDetailModal.tsx`)
- **Utilitaire `fetchWithTimeout`** : annulation propre au bout du délai avec `FetchTimeoutError`, tout en préservant les `AbortError` de l'appelant.
- **Comportement par source en cas d'échec/timeout** :
  - **Itinéraire (`routeApi.ts`, timeout `8 s`)** : IGN `bdtopo-osrm` puis repli OSRM ; si les deux échouent, message explicite *« Itinéraire indisponible pour le moment… »* + bouton **Réessayer** dans le formulaire trajet (aucun écran vide).
  - **Distances routières (`routeApi.ts`, timeout `6 s`/lot)** : si OSRM Table échoue, repli automatique à vol d'oiseau (Haversine) + bandeau compact non bloquant *« Distances routières OSRM indisponibles — affichage à vol d’oiseau »*.
  - **Bornes IRVE (`irveApi.ts`, timeout `10 s`)** : `tabular-api.data.gouv.fr` puis repli ODRÉ ; en mode trajet, si tous les centres du corridor échouent, lève une erreur explicite (au lieu de renvoyer silencieusement `[]`). En cas d'échec total, la carte vide trompeuse *« Aucune station trouvée avec ces filtres »* est masquée au profit du bandeau d'erreur + **Réessayer**.
  - **Disponibilité temps réel (`availabilityApi.ts`, timeout `12 s` CSV live / `8 s` tabular)** : si les deux échouent, lève une erreur explicite au lieu de renvoyer `{}` ; `App.tsx` purge les PDC concernés de `availabilityMap` (aucune ancienne disponibilité présentée comme fraîche) et affiche *« Disponibilité inconnue (flux temps réel indisponible) »* + **Réessayer dispo**. Dans `StationDetailModal.tsx`, le bouton **Actualiser** ne passe plus à `Actualisé ✓` si l'appel échoue.
  - **Tarifs OCPI QualiCharge (`ocpiTariffApi.ts`, timeout `10 s`)** : si le chargement échoue, `App.tsx` signale *« Tarifs horaires OCPI indisponibles — grilles indicatives affichées »* + **Réessayer tarifs**, tout en conservant les bornes et grilles réseau utilisables.
  - **Géocodage IGN (`geocoderApi.ts`, timeout `6 s`)** : message explicite sous le champ concerné en cas de panne/timeout.
- **Tests ajoutés (`75/75`)** : `src/utils/fetchWithTimeout.test.ts` (3 tests) + tests d'échec/repli avec `fetch` simulé dans `routeApi.test.ts`, `availabilityApi.test.ts` et `irveApi.test.ts`.

#### 3.3 Chantiers opportunistes & vérifications en production
- **Code-splitting (`React.lazy` + `Suspense`)** : `SimulatorView` (`15,80 kB`) et `LogbookView` (`10,09 kB`) chargés à la demande ; le bundle principal passe de `506,77 kB` (avertissement Vite) à **`489,54 kB`** (`151,79 kB` gzip, zéro avertissement).
- **Correction du libellé trajet** : cliquer sur **« Ma position »** en mode *Sur mon trajet* affiche désormais `Départ : Ma position (…)`, et non plus `Départ choisi : Ma position`.
- **Hors périmètre respecté** : aucun découpage de `src/App.tsx`, aucune réécriture de `src/utils/textFormat.ts`, aucun backend ni nouveau fichier de gouvernance.
- **Vérifié en production (mobile `412×915`)** :
  - *IZIVIA Fast - McDonald's - Guer* : `Grille réseau vérifiée le 13/12/2026` et Happy Hours `9h–11h & 15h–17h` OK.
  - *Carrefour Contact (Saint-Gilles)* : `Grille réseau vérifiée le 15/12/2026`.
  - Réseaux locaux hors liste prioritaire (*R3 Ploërmel*, *Ouest Charge Rennes*, *Freshmile Cesson-Sévigné*) : `Grille indicative (non datée)` ; *Denis Matériaux Ploërmel* reste à `0,60 €/kWh` (`OCPI direct`).
  - *Simulateur* & *Carnet* lazy chargés sans erreur (`Electra+ Smart · 4,99 €/mois`, `Mobilize Pass Intense · 5,99 €/mois`, `Fastned Gold · ~0,43 €/kWh (-30 %)`).
  - Tracé `Pacé (GPS) → Nantes` (`114,3 km`) avec libellé `Départ : Ma position (Pacé)`, zéro erreur console.
- **Reporté volontairement** : aucun découpage de `App.tsx` et aucune simulation forcée de panne réseau sur la prod déployée (les replis API sont vérifiés par tests unitaires avec `fetch` mocké).
