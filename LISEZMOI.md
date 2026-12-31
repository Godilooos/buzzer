# Buzzer

Une seule salle. Le maître entre le code, les joueurs entrent leur prénom.

## Mettre en ligne (une fois)
1. Installer Node.js (nodejs.org) si ce n'est pas déjà fait.
2. Dans ce dossier :
   npm install
   npx wrangler login      (ouvre le navigateur, se connecter à Cloudflare)
   npx wrangler deploy
3. Wrangler affiche l'adresse : https://buzzer.<ton-sous-domaine>.workers.dev

## Code du maître
Dans wrangler.jsonc -> "MASTER_CODE". Après modification : npx wrangler deploy.

## Côté maître
- Nouvelle manche : vide la liste et réarme tous les buzzers.
- Cadenas : bloque / débloque les buzzers (pendant l'intro par exemple).
- Croix sur une ligne : retire ce buzz (mauvaise réponse), le suivant remonte.
- Icône QR : affiche un QR code pour que les potes rejoignent.

## Déploiement automatique
Le Worker "buzzer" sur Cloudflare est relié à ce dépôt GitHub : chaque commit sur main est mis en ligne tout seul.
Adresse : https://buzzer.jeannot598.workers.dev
