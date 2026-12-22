// web/lib/llm/types.ts
//
// Contrats partagés de la couche LLM côté Next.js.
// Indépendants du provider : l'adapter garantit que le reste du code
// ne sait jamais si c'est le bridge ou l'API publique qui répond.

/** Modèles canoniques — mappés vers les vrais identifiants par chaque provider. */
export type CanonicalModel = 'haiku' | 'sonnet' | 'opus';

/** Requête LLM normalisée. */
export interface LlmRequest {
  /** Prompt utilisateur — instruction principale. */
  prompt: string;

  /** Prompt système optionnel — rôle / contraintes de format. */
  systemPrompt?: string;

  /** Modèle souhaité (défaut décidé par le provider, en général sonnet). */
  model?: CanonicalModel;

  /** Plafond de tokens en sortie (utilisé par l'API publique uniquement). */
  maxTokens?: number;

  /** Force une sortie JSON (l'adapter ajoute la consigne + parse). */
  jsonMode?: boolean;

  /** Fichiers d'entrée. Clé = nom, valeur = texte brut OU base64. */
  inputFiles?: Record<string, string>;

  /** Timeout côté bridge, en secondes (gros documents → plus long). */
  timeoutSec?: number;
}

/** Réponse LLM normalisée. */
export interface LlmResponse {
  /** Texte final renvoyé par le modèle. */
  text: string;

  /** Coût USD de l'appel, si le provider le fournit. */
  costUsd?: number;

  /** Modèle effectivement utilisé. */
  model?: string;

  /** Durée totale de l'appel, en ms. */
  durationMs: number;

  /** Provider qui a traité la requête. */
  provider: string;

  /** Fichiers produits par le modèle (mode bridge avec Write). */
  outputFiles?: Record<string, string>;
}

/** Interface qu'implémente chaque provider. */
export interface LlmProvider {
  name: string;
  generate(req: LlmRequest): Promise<LlmResponse>;
}
