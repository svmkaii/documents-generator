// bridge/src/types.ts

/**
 * Requête entrante côté bridge.
 */
export interface GenerateRequest {
  /** UUID unique du job, sert à isoler le working dir */
  jobId: string;

  /** Prompt utilisateur — instruction principale */
  prompt: string;

  /** Prompt système optionnel — contexte/rôle */
  systemPrompt?: string;

  /** Tools Claude Code autorisés. Défaut: 'Read,Write' (pas de Bash, pas de WebFetch). */
  allowedTools?: string;

  /** Fichiers à mettre dans le working dir AVANT l'appel.
   *  Clé = nom du fichier dans le working dir,
   *  Valeur = contenu base64 (binaire) OU string (texte). */
  inputFiles?: Record<string, string>;

  /** Modèle Claude. Si non fourni, Claude Code prend le défaut (Sonnet). */
  model?: string;

  /** Max turns (par défaut 1 pour une génération simple). */
  maxTurns?: number;

  /** Timeout en secondes (défaut 60). */
  timeoutSec?: number;
}

/**
 * Réponse du bridge — agrège ce que Claude Code a renvoyé.
 */
export interface GenerateResponse {
  jobId: string;

  /** Texte final retourné par Claude. */
  result: string;

  /** Coût USD de l'appel (depuis --output-format json). */
  costUsd?: number;

  /** Modèle effectivement utilisé. */
  model?: string;

  /** Durée du job, ms. */
  durationMs: number;

  /** Fichiers créés/modifiés par Claude Code dans le working dir. */
  outputFiles?: Record<string, string>;
}

/**
 * Erreur structurée.
 */
export interface ErrorResponse {
  error: string;
  code: 'AUTH' | 'TIMEOUT' | 'CLAUDE_FAILED' | 'INVALID_INPUT' | 'INTERNAL';
  details?: string;
}
