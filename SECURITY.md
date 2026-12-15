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
