# Générateur de documents

Application web pour produire un document à partir d’une demande ou retravailler un texte importé. Le résultat s’affiche dans un éditeur avant export.

## Fonctionnement

`web/` contient l’interface Next.js et les routes de clarification, d’extraction, de génération et de révision. La génération passe par une couche de fournisseurs configurable. Le serveur Fastify dans `src/` fournit une passerelle optionnelle qui exécute les tâches dans des répertoires isolés. Le rendu et les formats d’export sont gérés par l’application.

## Démarrage local

Installer Node.js 22 ou supérieur. Dans `web/`, exécuter `npm ci`, configurer les variables locales du fournisseur choisi et lancer `npm run dev`. L’interface écoute sur `http://localhost:3001`.

Avec le fournisseur API, renseigner `LLM_PROVIDER=anthropic-api` et `ANTHROPIC_API_KEY` dans `web/.env.local`. Avec la passerelle, renseigner `LLM_PROVIDER=claude-code-bridge`, `BRIDGE_URL` et `BRIDGE_TOKEN`. À la racine, installer les dépendances, copier `.env.example` vers `.env`, utiliser le même jeton de passerelle et lancer `npm run dev`. La passerelle requiert aussi la CLI du fournisseur configurée sur sa machine.

Utiliser des documents fictifs pour les essais. Les variables locales, l’historique de génération et les documents importés restent hors du dépôt.
