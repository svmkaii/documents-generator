// bridge/src/claude-code.ts
//
// Wrapper autour de `claude -p` en mode non-interactif.
// On utilise --output-format json pour récupérer le coût et le résultat de manière structurée.
//
// Doc officielle : https://docs.claude.com/en/docs/claude-code (cherche "headless")

import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { GenerateRequest, GenerateResponse } from './types.js';

const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude';

/**
 * Format de sortie quand on passe --output-format json à `claude -p`.
 * Note : la forme exacte peut varier de version en version, on parse défensivement.
 */
interface ClaudeJsonOutput {
  result?: string;
  text?: string;
  total_cost_usd?: number;
  cost_usd?: number;
  model?: string;
  is_error?: boolean;
  error?: string;
  // Autres champs ignorés
  [key: string]: unknown;
}

/**
 * Exécute Claude Code en mode headless pour un job donné, avec working dir isolé.
 *
 * @throws Error si timeout, exit code != 0, ou parsing JSON échoue.
 */
export async function runClaudeCode(
  req: GenerateRequest,
  workdir: string
): Promise<GenerateResponse> {
  const t0 = Date.now();

  // 1. Préparer le working dir avec les fichiers d'input
  await fs.mkdir(workdir, { recursive: true });
  if (req.inputFiles) {
    for (const [name, content] of Object.entries(req.inputFiles)) {
      const filePath = path.join(workdir, name);
      // Si ça ressemble à du base64 (binaire), on décode. Sinon UTF-8.
      const isBase64 = /^[A-Za-z0-9+/]+=*$/.test(content) && content.length % 4 === 0;
      if (isBase64) {
        await fs.writeFile(filePath, Buffer.from(content, 'base64'));
      } else {
        await fs.writeFile(filePath, content, 'utf-8');
      }
    }
  }

  // 2. Construire la commande
  // NB: PAS de --bare. En mode --bare, Claude Code n'accepte QUE ANTHROPIC_API_KEY
  // (OAuth et keychain ne sont jamais lus) — ce qui casse l'auth par abonnement Max.
  // --allowedTools restreint les outils — par défaut Read,Write uniquement.
  const args: string[] = [
    '-p',
    req.prompt,
    '--output-format',
    'json',
    '--allowedTools',
    req.allowedTools ?? 'Read,Write',
    '--max-turns',
    String(req.maxTurns ?? 12),
  ];

  if (req.systemPrompt) {
    args.push('--append-system-prompt', req.systemPrompt);
  }

  if (req.model) {
    args.push('--model', req.model);
  }

  // 3. Spawn avec timeout
  const timeoutMs = (req.timeoutSec ?? 60) * 1000;
  const stdout = await spawnWithTimeout(CLAUDE_BIN, args, workdir, timeoutMs);

  // 4. Parser le JSON
  let parsed: ClaudeJsonOutput;
  try {
    parsed = JSON.parse(stdout);
  } catch (e) {
    // Fallback : Claude a peut-être renvoyé du texte brut si --output-format n'est pas honoré
    parsed = { result: stdout };
  }

  if (parsed.is_error) {
    throw new Error(`Claude Code error: ${parsed.error ?? 'unknown'}`);
  }

  // 5. Lister les fichiers créés dans le working dir (pour mode B avec fichiers générés)
  const outputFiles = await collectOutputFiles(workdir, Object.keys(req.inputFiles ?? {}));

  return {
    jobId: req.jobId,
    result: parsed.result ?? parsed.text ?? '',
    costUsd: parsed.total_cost_usd ?? parsed.cost_usd,
    model: parsed.model,
    durationMs: Date.now() - t0,
    outputFiles,
  };
}

/**
 * Spawn une commande avec stdout capture et timeout dur.
 */
function spawnWithTimeout(
  bin: string,
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, {
      cwd,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let killed = false;

    const timer = setTimeout(() => {
      killed = true;
      proc.kill('SIGTERM');
      // Si SIGTERM ne suffit pas dans 5s, SIGKILL
      setTimeout(() => proc.kill('SIGKILL'), 5000);
    }, timeoutMs);

    proc.stdout.on('data', (d) => (stdout += d.toString()));
    proc.stderr.on('data', (d) => (stderr += d.toString()));

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to spawn ${bin}: ${err.message}`));
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (killed) {
        reject(new Error(`Claude Code timed out after ${timeoutMs}ms`));
        return;
      }
      if (code !== 0) {
        // NE PAS masquer : `claude -p` sort souvent en code non-zéro AVEC une
        // erreur structurée sur stdout (is_error / subtype / errors), p.ex.
        // error_max_turns. L'ancien code ne remontait que stderr (souvent
        // vide) → "exited with code 1: " opaque, vraie cause perdue.
        let detail = '';
        try {
          const j = JSON.parse(stdout) as {
            subtype?: string;
            error?: string;
            errors?: unknown;
          };
          const errs = Array.isArray(j.errors) ? j.errors.join('; ') : '';
          detail = [j.subtype, j.error, errs].filter(Boolean).join(' — ');
        } catch {
          /* stdout n'est pas du JSON exploitable */
        }
        const msg =
          detail ||
          stderr.slice(0, 500) ||
          stdout.slice(0, 500) ||
          '(aucune sortie)';
        reject(new Error(`Claude Code exited with code ${code}: ${msg}`));
        return;
      }
      resolve(stdout);
    });
  });
}

/**
 * Récupère les fichiers présents dans workdir qui n'étaient pas dans les inputs.
 * Limite à 5MB total et 20 fichiers pour éviter les abus.
 */
async function collectOutputFiles(
  workdir: string,
  inputFileNames: string[]
): Promise<Record<string, string> | undefined> {
  const inputs = new Set(inputFileNames);
  const entries = await fs.readdir(workdir, { withFileTypes: true });

  const output: Record<string, string> = {};
  let totalSize = 0;
  let count = 0;

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (inputs.has(entry.name)) continue;
    if (count >= 20) break;

    const fp = path.join(workdir, entry.name);
    const stat = await fs.stat(fp);
    if (stat.size > 5 * 1024 * 1024) continue; // skip > 5MB
    if (totalSize + stat.size > 5 * 1024 * 1024) break;

    const data = await fs.readFile(fp);
    // Heuristique texte/binaire
    const isText = entry.name.match(/\.(txt|md|json|html|css|js|ts|tsx|jsx|yaml|yml|xml|svg)$/i);
    output[entry.name] = isText ? data.toString('utf-8') : data.toString('base64');
    totalSize += stat.size;
    count++;
  }

  return Object.keys(output).length > 0 ? output : undefined;
}
