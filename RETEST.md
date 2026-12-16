# VoltPulse — Retour terrain du 16/12/2026

Application : https://nicolasker.github.io/voltpulse/
Retour d'usage réel, à traiter par Gemini après validation du propriétaire du repo. Rapport anonymisé : aucune donnée personnelle, aucune clé.

Verdict : un bug d'ergonomie carte, petit mais agaçant, car il casse le cadrage que l'utilisateur vient de choisir à la main.

---

## 1. « Rechercher ici » recadre la carte alors qu'il ne faudrait pas

### Constat terrain

En déplaçant la carte, le bouton « Rechercher ici » apparaît. Au clic, la recherche se relance bien sur la zone affichée, mais la carte se recadre : le zoom choisi par l'utilisateur est réinitialisé au zoom associé au rayon de recherche. L'utilisateur perd le cadrage qu'il venait de régler, alors qu'il est déjà exactement là où il veut chercher.

### Cause probable localisée dans le code (à confirmer par Gemini)

Dans `src/components/StationMap.tsx`, deux effets se marchent dessus :

1. L'effet de recentrage « propre » utilise `shouldRecenterMap` (`src/utils/mapViewport.ts`) : si le centre de requête est à moins de 0,05 km du centre actuel de la carte, il ne bouge pas la caméra. C'est le comportement voulu pour « Rechercher ici », puisque le nouveau centre est le centre actuel de la carte.
2. Mais un second effet (« Keep map centered & zoomed appropriately for radius… ») dépend de `center`, `radiusKm`, `recenterTick` **et `movedCenter`**, et appelle `map.setView([center.lat, center.lon], targetZoomForRadius(radiusKm), { animate: false })` dès que `movedCenter` est nul et que la signature centre/rayon/tick a changé.

Au clic sur « Rechercher ici » : `onSearchArea` met à jour la location sur le centre de la carte et `setMovedCenter(null)` est appelé. La signature change donc (nouveau centre) avec `movedCenter` nul : le second effet force `setView` au zoom du rayon (par exemple zoom 12 pour 15 km), écrasant le zoom courant de l'utilisateur. C'est ce recadrage qui est constaté sur le terrain.

### Comportement demandé

1. Cliquer « Rechercher ici » ne déplace **pas** la caméra : centre et zoom strictement inchangés, seule la recherche (bornes, prix, disponibilité, liste) se relance sur la zone affichée.
2. Le bouton disparaît après le clic (déjà le cas) et ne réapparaît que si l'utilisateur déplace à nouveau la carte au-delà du seuil actuel.
3. Les recadrages légitimes restent inchangés :
   - recherche d'une nouvelle ville / nouveau lieu : la carte se centre sur le lieu ;
   - bouton GPS / recentrage explicite : la carte se recentre ;
   - changement de rayon : comportement actuel conservé, sauf s'il contredit le point 1 ;
   - mode trajet : cadrage sur l'itinéraire inchangé.
4. Supprimer la duplication entre les deux effets de cadrage, ou au minimum garantir qu'un seul décide du mouvement de caméra, pour éviter que le bug revienne par l'autre porte.

### Critères d'acceptation

- [ ] Déplacer la carte, zoomer à un niveau différent du zoom du rayon (par exemple zoom 14 avec un rayon de 15 km), cliquer « Rechercher ici » : centre et zoom inchangés après le clic, résultats relancés sur la zone.
- [ ] Même vérification en dézoomant (par exemple zoom 10 avec un rayon de 15 km) : aucun retour forcé au zoom du rayon.
- [ ] Rechercher une autre ville : la carte se centre toujours sur la ville.
- [ ] Bouton GPS : recentrage toujours fonctionnel.
- [ ] Mode trajet : cadrage itinéraire, départ libre et inversion inchangés.
- [ ] `npm test` et `npm run build` verts ; si la logique de cadrage est extraite ou modifiée, test unitaire couvrant le cas « nouveau centre = centre actuel de la carte ⇒ aucun mouvement de caméra, zoom préservé ».

## Réponse Gemini

(À compléter par Gemini dans ce fichier : cause confirmée ou infirmée, correction réalisée, commit sur `main`, vérification en production du scénario ci-dessus.)
