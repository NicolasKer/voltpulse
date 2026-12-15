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
