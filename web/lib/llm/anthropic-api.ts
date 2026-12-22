// web/lib/llm/anthropic-api.ts
//
// Provider qui appelle l'API publique Anthropic.
// Utilisé en mode public (LLM_PROVIDER=anthropic-api).
//
// Pré-requis : ANTHROPIC_API_KEY env var, et `npm add @anthropic-ai/sdk`.

import type { LlmProvider, LlmRequest, LlmResponse } from './types';

// Modèles courants au moment de l'écriture. À adapter selon les sorties Anthropic récentes.
const MODEL_MAP: Record<string, string> = {
  haiku: 'claude-haiku-4-5-20251001',
  sonnet: 'claude-sonnet-4-6',
  opus: 'claude-opus-4-7',
};

export const anthropicApi: LlmProvider = {
  name: 'anthropic-api',

  async generate(req: LlmRequest): Promise<LlmResponse> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY required when LLM_PROVIDER=anthropic-api');
    }

    // Import dynamique : le SDK n'est chargé que si ce provider est réellement appelé.
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey });

    const model = MODEL_MAP[req.model ?? 'sonnet'] ?? MODEL_MAP.sonnet;

    const t0 = Date.now();

    // Note: pour les inputFiles avec PDF/images, il faut les passer en blocs
    // `document` ou `image` selon le type. Cette version supporte texte uniquement.
    // À étendre quand on aura les modes "import" complets.
    const content: Array<{ type: 'text'; text: string }> = [
      { type: 'text', text: req.prompt },
    ];

    if (req.inputFiles) {
      for (const [name, data] of Object.entries(req.inputFiles)) {
        // Heuristique simple — pour le binaire on passera par les blocs document plus tard.
        const isText = !/^[A-Za-z0-9+/]+=*$/.test(data) || data.length < 100;
        if (isText) {
          content.push({
            type: 'text',
            text: `\n\n--- Fichier "${name}" ---\n${data}`,
          });
        }
      }
    }

    const response = await client.messages.create({
      model,
      // Documents juridiques = sorties longues. 4096 tronquait le JSON.
      max_tokens: req.maxTokens ?? 16000,
      system: req.systemPrompt,
      messages: [{ role: 'user', content }],
    });

    type TextBlock = { type: 'text'; text: string };
    const text = (response.content as Array<{ type: string; text?: string }>)
      .filter((c): c is TextBlock => c.type === 'text')
      .map((c) => c.text)
      .join('');

    // Estimation coût grossière (à raffiner avec les vrais tarifs)
    const costUsd = estimateCost(model, response.usage?.input_tokens ?? 0, response.usage?.output_tokens ?? 0);

    return {
      text,
      costUsd,
      model,
      durationMs: Date.now() - t0,
      provider: 'anthropic-api',
    };
  },
};

/** Estimation coût USD basée sur les tarifs publics (à ajuster). */
function estimateCost(model: string, inputTokens: number, outputTokens: number): number {
  // Tarifs approximatifs au moment du dev — vérifier les tarifs actuels.
  const rates: Record<string, { in: number; out: number }> = {
    'claude-haiku-4-5-20251001': { in: 1.0, out: 5.0 },
    'claude-sonnet-4-6': { in: 3.0, out: 15.0 },
    'claude-opus-4-7': { in: 15.0, out: 75.0 },
  };
  const r = rates[model] ?? rates['claude-sonnet-4-6'];
  return (inputTokens * r.in + outputTokens * r.out) / 1_000_000;
}
