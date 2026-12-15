# VoltPulse — Bornes & Prix €/kWh

Trouvez rapidement une borne de recharge électrique en France et comparez en un coup d’œil le **prix réel au kWh**, la **disponibilité en temps réel** et le **coût total détour inclus**.

👉 **Essayer l’application en ligne :** **https://nicolasker.github.io/voltpulse/**  
*(PWA installable sans compte : sur Chrome Android « Installer l’application », sur Safari iOS « Partager → Sur l’écran d’accueil ».)*

![Aperçu mobile de VoltPulse autour de Lyon](docs/screenshot-mobile.png)

---

## Fonctionnalités

- **Prix au kWh mis en avant** : badge tarifaire immédiat sur chaque borne, tri par coût total (charge + détour A/R), prix au kWh, distance, puissance ou ordre du trajet.
- **Tarifs horaires dynamiques** : prise en compte des grilles horaires OCPI QualiCharge (ex. Tesla Supercharger) et des tranches réseau connues (ex. Happy Hours IZIVIA Fast 9h–11h & 15h–17h).
- **Disponibilité temps réel** : état libre / complet / hors service issu du flux national IRVE dynamique, avec horodatage opérateur et signalement lorsque la donnée est absente ou ancienne.
- **Carte interactive & liste paginée** : modes Mix, Carte et Liste, regroupement par grappes en zone dense, bouton de verrouillage carte sur mobile pour éviter de déplacer la carte en faisant défiler.
- **Mode « Sur mon trajet »** : départ libre (géolocalisation par défaut ou recherche d’un autre lieu de départ, bouton « Ma position » et inversion départ ↔ arrivée) et recherche des bornes dans un corridor (`± 3`, `5` ou `10 km`).
- **Simulateur & Abonnements** : calcul du coût et du temps estimé selon votre véhicule (ou un véhicule personnalisé), seuil de rentabilité des abonnements (`Electra+ Boost`, `Tesla Supercharging`, `IONITY Passport Power`, `ENGIE Vianeo Max`, `Mobilize Pass Intense`, `Fastned Gold`) et comparatif des bornes du secteur.
- **Favoris, relevés & carnet de recharges** : correction locale du prix vu sur place (« Vérifié par toi »), suivi des dépenses et export/import JSON.

## Comment l’utiliser

1. **Choisissez votre point de départ** : autorisez la géolocalisation ou recherchez une ville / un code postal.
2. **Filtrez en une ligne** : type de recharge (`Rapide ≥ 24 kW`, `Ultra ≥ 150 kW`, `Type 2 AC`, `Toutes puissances`), rayon, tri, `≤ 0,40 €`, `CB`, `Prix connu` ou `Dispo`.
3. **Comparez coût et détour** : chaque fiche affiche le prix/kWh, la durée estimée et le coût total détour aller-retour compris.
4. **Ouvrez la fiche détaillée** : consultez la disponibilité point par point, les tranches horaires éventuelles, la rentabilité d’un abonnement et lancez directement **Google Maps** ou **Waze**.
5. **En mode trajet** : passez sur *Sur mon trajet*, ajustez si besoin le lieu de départ ou la destination, puis cliquez sur **Tracer**.

## Sources de données ouvertes (gratuites, sans clé API)

- **Localisation & caractéristiques IRVE** : [data.gouv.fr — Fichier consolidé des bornes IRVE](https://www.data.gouv.fr/fr/datasets/fichier-consolide-des-bornes-de-recharge-pour-vehicules-electriques/) et [ODRÉ `bornes-irve`](https://odre.opendatasoft.com/explore/dataset/bornes-irve/)
- **Disponibilité temps réel** : [Base nationale consolidée IRVE dynamique (`tabular-api.data.gouv.fr`)](https://tabular-api.data.gouv.fr/api/resources/89185b1f-f958-4c5b-9282-399a66ecee97/data/)
- **Tarifs horaires OCPI en direct** : [QualiCharge OCPI Tarifs (`tabular-api.data.gouv.fr`)](https://tabular-api.data.gouv.fr/api/resources/95b787a1-3c50-4bad-a51c-fa90ccc6661c/data/)
- **Géocodage & itinéraires** : [IGN Géoplateforme](https://data.geopf.fr/), [OSRM](https://project-osrm.org/) et tuiles [OpenStreetMap](https://www.openstreetmap.org/copyright)

## Limites connues

- **Prix et disponibilités dépendent des opérateurs** : un tarif absent, nul (`<= 0`) ou illisible est affiché comme **« Prix inconnu »**, jamais comme « Gratuit » (le libellé *Gratuit* n’apparaît que si la source confirme explicitement la gratuité ou si vous saisissez un tarif vérifié localement).
- **Écarts possibles sur place** : le prix facturé peut varier selon votre application/badge de mobilité, l’heure, des frais de connexion ou de stationnement non détaillés dans l’opendata, ou une grille réseau de repli qui évolue.
- **Doublons ou fiches partielles** : malgré le regroupement par site et le nettoyage des adresses, les bases publiques peuvent contenir des doublons entre opérateurs, des coordonnées approximatives ou des puissances déclarées hétérogènes.
- **Avant un grand détour** : vérifiez toujours la disponibilité, les horaires d’accès et le tarif directement sur l’application de l’opérateur ou la borne.

## Vie privée

- **Aucun compte, aucun serveur applicatif, aucun suivi publicitaire ou analytics** vérifié dans le code.
- **Stockage 100 % local** : vos véhicules, favoris, relevés de prix, filtres et historique de recharges sont enregistrés uniquement dans le `localStorage` de votre navigateur.
- **Requêtes directes vers les API publiques** : votre navigateur interroge directement les API publiques citées ci-dessus (`data.gouv.fr`, `odre.opendatasoft.com`, `data.geopf.fr`, `router.project-osrm.org`, `tile.openstreetmap.org`) ; si vous activez la géolocalisation, vos coordonnées servent à chercher les bornes alentour et à afficher la ville via l’API de géocodage inverse IGN.

## Signaler une erreur de données

Vous constatez un prix erroné ou une borne mal placée ? Ouvrez une [Issue GitHub](https://github.com/NicolasKer/voltpulse/issues) en indiquant :
- le **nom exact de la station** et la **ville**,
- l’**écart constaté** (prix affiché vs prix payé sur place, puissance, état),
- si possible le **réseau ou la source** de vérification.

*(Pour votre usage quotidien, vous pouvez aussi corriger localement un prix via le bouton **« Noter le prix vu sur place »** sur la fiche de la station.)*

## Développement local

```powershell
npm.cmd install
npm.cmd test
npm.cmd run dev
```

## Déploiement HTTPS (requis pour GPS sur smartphone)

Le navigateur bloque la géolocalisation (`navigator.geolocation`) hors `localhost` si l’application n’est pas servie en **HTTPS**.
- **GitHub Pages** : [deploy.yml](.github/workflows/deploy.yml) déploie automatiquement `dist/` à chaque push sur `main`.
- **Netlify** : glissez-déposez `dist/` après `npm.cmd run build` ou connectez le dépôt ([netlify.toml](netlify.toml)).

## Licence

Distribué sous licence **MIT** — voir [LICENSE](LICENSE).
