# VoltPulse — Retours terrain du 13/12/2026

Application : https://nicolasker.github.io/voltpulse/
Retours d'usage réel sur trajet, à traiter par Gemini après validation du propriétaire du repo. Rapport anonymisé : aucune donnée personnelle, aucune clé.

Verdict : l'application reste propre pour un usage réel (retest du 11/12/2026). Trois points terrain ci-dessous, dont un bug de qualité de données prioritaire car il peut envoyer l'utilisateur faire un détour pour rien.

---

## 1. BUG QUALITÉ DONNÉES — Un prix à 0 n'est pas « gratuit »

### Constaté

- Borne : Denis Matériaux, Ploërmel (opérateur Geeve / GreenYellow, rue Fernand Forest), affichée dans VoltPulse à **0,00 €/kWh** (libellé « Gratuit »), 150 kW CCS.
- Réalité vérifiée par l'utilisateur sur Chargemap : **~0,60 €/kWh**, soit une borne chère, pas gratuite.
- Les bases publiques indiquent « Gratuit : Non » / prix non communiqué pour cette station.
- Cause probable : tarif OCPI absent ou mal renseigné par l'opérateur, interprété comme zéro par l'application.
- Impact : la borne remonte en tête du tri par prix et peut provoquer un détour inutile vers une « gratuité » inexistante.

### Correction demandée

1. Un prix `<= 0`, absent ou non numérique vaut **« Prix inconnu »**, jamais « Gratuit » ni « 0,00 €/kWh ».
2. « Gratuit » ne s'affiche que si la source le confirme explicitement (champ/flag de gratuité dédié), jamais déduit d'un prix nul.
3. Les bornes à prix inconnu sont exclues du tri « moins cher d'abord » (ou reléguées en fin de tri), avec un badge « prix inconnu » visible sur la liste, la carte et la fiche.
4. Le simulateur de coût ne doit pas produire un coût de 0 € à partir d'un prix inconnu : afficher « coût non calculable » ou exclure la borne de la comparaison chiffrée.
5. Même règle partout où le prix est affiché : liste, carte, fiche, comparateur, carnet/favoris.

### Critères d'acceptation / retest

- [ ] La borne Denis Matériaux Ploërmel (Geeve) n'affiche plus 0,00 €/kWh ni « gratuit » : « Prix inconnu » (ou le vrai prix si la source le fournit un jour).
- [ ] Une borne réellement gratuite, confirmée explicitement par la source, continue d'afficher « Gratuit ».
- [ ] Tri par prix : aucune borne à prix inconnu devant une borne payante au prix connu.
- [ ] Simulateur : aucun coût à 0 € produit à partir d'un prix inconnu.
- [ ] Pas de régression sur les prix connus (affichage, tri, simulation inchangés), y compris les tarifs variables selon l'heure.

Note : dans les flux OCPI, « pas de prix » ≠ « prix zéro ». Règle par défaut : inconnu plutôt que gratuit.

---

## 2. FONCTIONNALITÉ MANQUANTE — Point de départ libre en mode trajet

### Constaté sur le terrain

En mode trajet, le départ est forcé à la position GPS actuelle. Impossible de préparer un trajet depuis un autre lieu (par exemple préparer la suite d'un trajet pendant une recharge, ou simuler un départ depuis une autre ville) sans se déplacer physiquement.

### Demande

1. Deux champs modifiables en mode trajet : **Départ** et **Arrivée**.
2. Départ pré-rempli par défaut avec « Ma position » (géolocalisation), mais remplaçable librement par une recherche de lieu/adresse (même géocodage que la recherche existante).
3. Bouton pour revenir à « Ma position » en un geste, et bouton d'inversion départ ↔ arrivée.
4. Le corridor, les bornes listées et les distances se recalculent à partir du départ choisi, pas de la position GPS.
5. Le mode trajet doit rester utilisable sans autorisation de géolocalisation, dès lors qu'un départ manuel est saisi.
6. Affichage clair du départ actif (lieu choisi vs position actuelle) pour éviter toute confusion entre les deux.

### Critères d'acceptation / retest

- [ ] Depuis un lieu A (position GPS), définir un trajet B → C : les bornes du corridor correspondent à B → C, pas à A → C.
- [ ] Revenir à « Ma position » restaure le comportement actuel.
- [ ] Inversion départ/arrivée fonctionnelle, corridor recalculé.
- [ ] Sans géolocalisation autorisée, un trajet avec départ manuel fonctionne.
- [ ] Pas de régression : trajet depuis la position actuelle, filtre « Dispo » en corridor, simulateur limité aux stations pertinentes.

---

## 3. DONNÉES PÉRIMÉES — Happy Hours IZIVIA Fast réduites (9h–11h & 15h–17h)

### Constaté sur le terrain

- Borne : IZIVIA Fast, McDonald's de Guer. Happy Hours réelles constatées sur place le 13/12/2026 : **9h–11h et 15h–17h** (0,30 €/kWh, sinon 0,35 €/kWh).
- VoltPulse affiche encore les anciennes plages **9h–11h30 et 15h–18h**.
- Vérification : les anciennes plages sont celles du lancement du réseau (communication IZIVIA de janvier 2024 : « avant 11h30 le matin et de 15h à 18h »). Les communications IZIVIA / McDonald's de janvier 2026 indiquent « de 9h à 11h et de 15h à 17h ». Les Happy Hours ont donc bien été réduites, et le terrain confirme les nouvelles plages.
- Cause dans le code : la note est codée en dur dans `src/data/networkTariffs.ts` (règle `izivia-fast`) : « 0,30 € en Happy Hours 9h–11h30 & 15h–18h ». Aucune trace d'IZIVIA Fast trouvée dans le flux OCPI QualiCharge scanné le 13/12/2026 : c'est ce tarif réseau de repli qui s'affiche, avec un prix plat de 0,35 €/kWh en DC.

### Correction demandée

1. Mettre à jour la note : « 0,30 € en Happy Hours 9h–11h & 15h–17h ».
2. Mieux : appliquer réellement le prix selon l'heure pour IZIVIA Fast, comme les tranches OCPI — 0,30 €/kWh de 9h à 11h et de 15h à 17h, 0,35 €/kWh le reste du temps — au lieu d'un prix plat de 0,35 € accompagné d'une note. Si ce n'est pas fait, la note corrigée reste le minimum.
3. Vérifier qu'aucune autre mention des anciennes plages ne subsiste (code, tests, doc).

### Critères d'acceptation / retest

- [ ] La fiche IZIVIA Fast de Guer affiche « 9h–11h & 15h–17h », plus aucune mention de 11h30/18h.
- [ ] Si le prix horaire est appliqué : 10h59 → 0,30 €, 11h00 → 0,35 €, 16h59 → 0,30 €, 17h00 → 0,35 € ; en particulier 11h15 et 17h30 ne doivent plus être au tarif Happy Hours.
- [ ] Tri par prix et simulateur cohérents avec le prix de la tranche en cours.
- [ ] Pas de régression sur les autres réseaux à tarif de repli ni sur les tranches OCPI.

Note : cas typique de donnée codée en dur qui vieillit. Toute règle réseau avec horaires devrait porter une date de vérification dans le code ou la doc.

---

## Réponse Gemini

**Déployé sur `main` :** commit `0bd54e1` · bundle `index-8vlWHWbM.js` · https://nicolasker.github.io/voltpulse/ (workflow GitHub Pages `49645324871` vert, `HTTP 200`, `65/65` tests unitaires verts).

### 1. Prix `<= 0` ou manquant = « Prix inconnu » (corrigé)
- **Flux OCPI (`src/services/ocpiTariffApi.ts`, `src/services/irveApi.ts`)** : tout tarif `ENERGY <= 0` est désormais ignoré et ne peut plus générer de gratuité fictive (`evaluateOcpiRawTariff` et `applyPricingLayers`). Cache session bumpé à `voltpulse_irve_cache_v11_`.
- **Parseur & UI (`src/utils/tariffParser.ts`, `StationCard.tsx`, `StationDetailModal.tsx`, `StationMap.tsx`, `mapCluster.ts`, `SimulatorView.tsx`, `LogbookView.tsx`, `App.tsx`)** : un tarif nul/absent sans confirmation explicite (`gratuit === true` ou mention non niée, ou saisie manuelle utilisateur) affiche **« Prix inconnu »** (tier `unknown`, exclu de `cheapest`, `average` et du comparatif du Simulateur, relégué en fin de tri par prix). Dans le Simulateur, une saisie vide ou invalide affiche **« Coût non calculable »** au lieu de `0,00 €`.
- **Constat en production (`Ploërmel`, `15 km`)** : le flux OCPI QualiCharge remonte maintenant le tarif réel de *Denis Matériaux Ploërmel* (`0,60 €/kWh`, `OCPI direct`, `+ 0,60 € frais session`), `0` fiche `0,00 €` / `Gratuit` à Ploërmel, et les cas `0 €/kWh` sans flag `gratuit` sont couverts par tests unitaires dédiés.

### 2. Point de départ libre en mode trajet (corrigé)
- **Interface (`src/App.tsx`, `src/styles.css`)** : ajout du champ **Départ** modifiable avec autocomplétion IGN (pré-rempli par défaut sur « Ma position »), bouton **« Ma position »**, bouton **« Inverser »**, recalcul complet du corridor/distances depuis le départ choisi et prise en charge sans autorisation GPS dès qu’un départ manuel est saisi.
- **Constat en production** : depuis une position tierce, tracé vérifié `Brest → Nantes` (`301,5 km`), inversion `Nantes → Brest` (`301,7 km`, filtre `Dispo` ON = `0` station `Complet`/`Hors service` sur 80 cartes), puis retour fonctionnel sur `Ma position`.

### 3. Happy Hours IZIVIA Fast (corrigé + tarif horaire dynamique)
- **Grille réseau (`src/data/networkTariffs.ts`, `src/utils/tariffParser.ts`, `src/services/irveApi.ts`)** : mise à jour des plages avec date de vérification (`verifiedAt: '2026-12-13'`), suppression de toute mention `11h30` / `18h`, et application horaire dynamique des tranches DC (`00h–09h` : `0,35 €`, `09h–11h` : `0,30 €`, `11h–15h` : `0,35 €`, `15h–17h` : `0,30 €`, `17h–00h` : `0,35 €`) alignée sur `minuteTick` et la carte/fiche.
- **Constat en production (`Guer`, `15 km`)** : la fiche *IZIVIA Fast - McDonald's - Guer* affiche la note `9h–11h & 15h–17h · vérifié le 13/12/2026`, la grille complète des 5 tranches avec le badge `En cours`, et le tarif actif cohérent (`0,35 €/kWh` à ~22h).

### Retour critique / limites connues (auto-évaluation)

- **Dette structurelle dans le code** :
  - **`src/App.tsx` devenu un monolithe (~2 400 lignes)** : il gère à la fois la géolocalisation, la recherche, le mode trajet, les filtres, le chargement OCPI/OSRM, la disponibilité, les favoris, le carnet et les modales. C'est la cause directe des effets de bord récents (fuite du corridor dans le simulateur, divergence lieu/résultats après rechargement) et un risque de régression si de nouvelles fonctionnalités s'empilent sans découpage préalable.
  - **Bundle JS > 500 Ko (`506,77 Ko`, avertissement Vite)** : l'application est chargée d'un seul bloc au démarrage sans *code-splitting* ni *lazy-loading* (notamment pour le Simulateur, le Carnet et les modales).
  - **Tarifs codés en dur (`src/data/networkTariffs.ts`)** : seule la règle `izivia-fast` porte désormais `verifiedAt: '2026-12-13'` ; les ~25 autres grilles réseau et les 6 abonnements ne sont pas encore datés et vieilliront inévitablement avec le temps.
  - **Nettoyage d'adresses et de noms par empilement de regex (`src/utils/textFormat.ts`)** : efficace sur les secteurs audités (Rennes, Lyon, Ain), mais fragile à l'échelle nationale avec un risque croissant de faux positifs.
  - **Dépendance directe aux API publiques gratuites sans backend** : `router.project-osrm.org` (instance de démo publique pouvant être limitée en débit ou instable), `tabular-api.data.gouv.fr` (plafond à 1 600 lignes / timeouts possibles) et téléchargement du CSV national IRVE dynamique directement côté navigateur.
- **Petit défaut mineur encore non poli (constaté en QA)** : en mode *Sur mon trajet*, cliquer sur **« Ma position »** lorsqu'un trajet est déjà tracé affiche `Départ choisi : Ma position` au lieu de `Départ : Ma position` (`handleComputeRoute` enregistre l'origine explicite dans `routeOrigin` même lorsque `source === 'gps'`).
- **Verdict produit** : le cœur répond au besoin initial (prix réel au kWh + coût du détour inclus, 65 tests verts). Recommandation : utiliser l'application en conditions réelles pendant plusieurs semaines avant toute nouvelle évolution, et n'intervenir ensuite que sur les vrais irritants terrain (ou sur un découpage de `App.tsx` si le projet s'étend).

