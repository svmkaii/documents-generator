import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Le projet bridge a son propre lockfile à la racine parente ;
  // on ancre le tracing sur le dossier web pour lever l'ambiguïté.
  outputFileTracingRoot: __dirname,
  // Le SDK Anthropic est lourd et importé dynamiquement côté serveur :
  // on le garde hors du bundle, chargé par Node au runtime si besoin.
  serverExternalPackages: ['@anthropic-ai/sdk', 'unpdf'],
};

export default nextConfig;
