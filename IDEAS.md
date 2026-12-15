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

