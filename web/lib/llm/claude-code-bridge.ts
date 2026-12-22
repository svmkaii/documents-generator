// web/lib/llm/claude-code-bridge.ts
//
// Provider qui appelle le bridge HTTP (sur ton VPS, ou en local en dev).

import type { LlmProvider, LlmRequest, LlmResponse } from './types';

const BRIDGE_URL = process.env.BRIDGE_URL;
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN;

// Mapping noms canoniques → noms Claude Code
const MODEL_MAP: Record<string, string> = {
  sonnet: 'sonnet',
  haiku: 'haiku',
  opus: 'opus',
};

export const claudeCodeBridge: LlmProvider = {
  name: 'claude-code-bridge',

  async generate(req: LlmRequest): Promise<LlmResponse> {
    if (!BRIDGE_URL || !BRIDGE_TOKEN) {
      throw new Error(
        'BRIDGE_URL and BRIDGE_TOKEN env vars required when LLM_PROVIDER=claude-code-bridge'
      );
    }

    const t0 = Date.now();

    const body = {
      prompt: req.prompt,
      systemPrompt: req.systemPrompt,
      inputFiles: req.inputFiles,
      model: req.model ? MODEL_MAP[req.model] : undefined,
      // AUCUN outil : generate/clarify/refine sont du texte→JSON pur (l'import
      // est parsé en Node, jamais via le tool Read). Autoriser des outils +
      // max-turns 1 faisait que le modèle dépensait son unique tour en
      // `tool_use` → `error_max_turns` (exit 1). Sans outil, réponse directe
      // déterministe en 1 tour. maxTurns large = filet de sécurité.
      maxTurns: 8,
      allowedTools: '',
      timeoutSec: req.timeoutSec ?? 90,
    };

    const res = await fetch(`${BRIDGE_URL}/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Token': BRIDGE_TOKEN,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Bridge error ${res.status}: ${errBody}`);
    }

    const data = (await res.json()) as {
      result: string;
      costUsd?: number;
      model?: string;
      durationMs: number;
      outputFiles?: Record<string, string>;
    };

    return {
      text: data.result,
      costUsd: data.costUsd,
      model: data.model,
      durationMs: data.durationMs ?? Date.now() - t0,
      provider: 'claude-code-bridge',
      outputFiles: data.outputFiles,
    };
  },
};
