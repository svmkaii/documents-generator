// web/lib/llm/adapter.ts
//
// Point unique d'entrée pour appeler le LLM depuis Next.js.
// Switche entre Claude Code Bridge et Anthropic API selon LLM_PROVIDER.
//
// Usage :
//   import { generate } from '@/lib/llm/adapter';
//   const result = await generate({ prompt: '...' });

import { claudeCodeBridge } from './claude-code-bridge';
import { anthropicApi } from './anthropic-api';
import type { LlmRequest, LlmResponse, LlmProvider } from './types';

const PROVIDERS: Record<string, LlmProvider> = {
  'claude-code-bridge': claudeCodeBridge,
  'anthropic-api': anthropicApi,
};

function getProvider(): LlmProvider {
  const name = process.env.LLM_PROVIDER ?? 'claude-code-bridge';
  const provider = PROVIDERS[name];
  if (!provider) {
    throw new Error(
      `Unknown LLM_PROVIDER "${name}". Available: ${Object.keys(PROVIDERS).join(', ')}`
    );
  }
  return provider;
}

/**
 * Génère une réponse LLM via le provider configuré.
 */
export async function generate(req: LlmRequest): Promise<LlmResponse> {
  const provider = getProvider();
  return provider.generate(req);
}

/**
 * Variante JSON — force le format et parse.
 * Throw si le provider ne renvoie pas du JSON valide après 2 tentatives.
 */
export async function generateJson<T = unknown>(req: LlmRequest): Promise<T> {
  const enriched: LlmRequest = {
    ...req,
    jsonMode: true,
    systemPrompt:
      (req.systemPrompt ?? '') +
      '\n\nIMPORTANT: Réponds UNIQUEMENT avec du JSON valide, sans préambule ni markdown.',
  };

  let lastErr: Error | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await generate(enriched);
    try {
      return extractJson<T>(res.text);
    } catch (e) {
      lastErr = e as Error;
    }
  }
  throw new Error(`JSON parsing failed after retries: ${lastErr?.message}`);
}

/**
 * Extrait un objet/tableau JSON d'une réponse LLM, même si le modèle a préfixé
 * de la prose ("J'ai créé …"), suffixé un commentaire, ou entouré de fences
 * markdown. On tente le parse direct, puis on isole le premier bloc JSON
 * équilibré ({…} ou […]) présent dans le texte.
 */
export function extractJson<T = unknown>(raw: string): T {
  // 1. Retire les fences markdown éventuelles.
  const stripped = raw.replace(/```(?:json)?/gi, '').trim();

  // 2. Parse direct (cas nominal).
  try {
    return JSON.parse(stripped) as T;
  } catch {
    // continue
  }

  // 3. Isole le premier bloc JSON équilibré, en ignorant accolades/crochets
  //    situés dans des chaînes de caractères.
  const start = firstJsonStart(stripped);
  if (start === -1) {
    throw new Error('Aucun bloc JSON trouvé dans la réponse');
  }
  const open = stripped[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inStr = false;
  let escaped = false;

  for (let i = start; i < stripped.length; i++) {
    const ch = stripped[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) {
        return JSON.parse(stripped.slice(start, i + 1)) as T;
      }
    }
  }
  throw new Error('Bloc JSON non terminé (accolades non équilibrées)');
}

/** Position du premier `{` ou `[` qui ouvre le bloc JSON. */
function firstJsonStart(s: string): number {
  const obj = s.indexOf('{');
  const arr = s.indexOf('[');
  if (obj === -1) return arr;
  if (arr === -1) return obj;
  return Math.min(obj, arr);
}
