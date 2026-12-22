// bridge/src/jobs.ts
//
// Crée et nettoie les working dirs isolés pour chaque job.
// Le path est uniquement composé de caractères safe (uuid v4), pas d'injection possible.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const JOBS_ROOT = process.env.JOBS_ROOT || '/tmp/noqta-jobs';

/**
 * Crée un working dir isolé pour un job.
 * Renvoie {jobId, workdir}.
 */
export async function createJobDir(providedJobId?: string): Promise<{ jobId: string; workdir: string }> {
  // Si l'appelant fournit un jobId, on le valide strictement
  const jobId = providedJobId && /^[a-zA-Z0-9-]{8,64}$/.test(providedJobId)
    ? providedJobId
    : randomUUID();

  const workdir = path.join(JOBS_ROOT, jobId);
  await fs.mkdir(workdir, { recursive: true, mode: 0o700 });

  return { jobId, workdir };
}

/**
 * Nettoie le working dir d'un job. Best-effort, ne throw pas.
 */
export async function cleanupJobDir(workdir: string): Promise<void> {
  try {
    // Sanity check : le path doit être sous JOBS_ROOT
    const resolved = path.resolve(workdir);
    const rootResolved = path.resolve(JOBS_ROOT);
    if (!resolved.startsWith(rootResolved + path.sep)) {
      console.error('[cleanup] refusing to delete path outside JOBS_ROOT:', resolved);
      return;
    }
    await fs.rm(workdir, { recursive: true, force: true });
  } catch (e) {
    console.error('[cleanup] failed:', e);
  }
}

/**
 * GC des working dirs anciens (> 1h) au démarrage et toutes les heures.
 */
export async function startGcLoop(intervalMs = 60 * 60 * 1000): Promise<void> {
  const gc = async () => {
    try {
      await fs.mkdir(JOBS_ROOT, { recursive: true });
      const entries = await fs.readdir(JOBS_ROOT, { withFileTypes: true });
      const now = Date.now();
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        const fp = path.join(JOBS_ROOT, e.name);
        const stat = await fs.stat(fp);
        if (now - stat.mtimeMs > 60 * 60 * 1000) {
          await fs.rm(fp, { recursive: true, force: true });
        }
      }
    } catch (e) {
      console.error('[gc] error:', e);
    }
  };
  await gc();
  setInterval(gc, intervalMs);
}
