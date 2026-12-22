// bridge/src/server.ts
//
// Serveur Fastify qui expose /generate.
// Tourne sur ton VPS, derrière nginx avec TLS.
//
// Lancer en dev : pnpm dev
// Lancer en prod : pnpm build && pm2 start dist/server.js

import Fastify from 'fastify';
import PQueue from 'p-queue';
import { runClaudeCode } from './claude-code.js';
import { createJobDir, cleanupJobDir, startGcLoop } from './jobs.js';
import type { GenerateRequest, ErrorResponse } from './types.js';

const PORT = Number(process.env.PORT ?? 7777);
const HOST = process.env.HOST ?? '127.0.0.1';
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN;
const MAX_CONCURRENT = Number(process.env.MAX_CONCURRENT ?? 3);

if (!BRIDGE_TOKEN || BRIDGE_TOKEN.length < 16) {
  console.error('FATAL: BRIDGE_TOKEN env var manquant ou trop court (min 16 chars)');
  process.exit(1);
}

const fastify = Fastify({
  logger: {
    level: process.env.LOG_LEVEL ?? 'info',
    transport:
      process.env.NODE_ENV === 'production'
        ? undefined
        : { target: 'pino-pretty' },
  },
  bodyLimit: 20 * 1024 * 1024, // 20 MB — supporte un upload PDF dans inputFiles base64
});

// Limiter la concurrence — important pour pas saturer les rate limits Claude Max
const queue = new PQueue({ concurrency: MAX_CONCURRENT });

// Healthcheck
fastify.get('/health', async () => ({
  ok: true,
  queue: { size: queue.size, pending: queue.pending },
}));

// Middleware d'auth
fastify.addHook('onRequest', async (req, reply) => {
  if (req.url === '/health') return;

  const token = req.headers['x-bridge-token'];
  if (token !== BRIDGE_TOKEN) {
    reply.code(401).send({ error: 'Unauthorized', code: 'AUTH' } as ErrorResponse);
  }
});

// Endpoint principal
fastify.post<{ Body: GenerateRequest }>('/generate', async (req, reply) => {
  // Validation minimale
  const body = req.body;
  if (!body || typeof body.prompt !== 'string' || body.prompt.length < 1) {
    return reply.code(400).send({
      error: 'Field "prompt" required (string, non-empty)',
      code: 'INVALID_INPUT',
    } as ErrorResponse);
  }
  if (body.prompt.length > 100_000) {
    return reply.code(400).send({
      error: 'Prompt too long (max 100k chars)',
      code: 'INVALID_INPUT',
    } as ErrorResponse);
  }

  // Wrap dans la queue → respecte MAX_CONCURRENT
  try {
    const result = await queue.add(async () => {
      const { jobId, workdir } = await createJobDir(body.jobId);
      try {
        const out = await runClaudeCode({ ...body, jobId }, workdir);
        req.log.info(
          { jobId, costUsd: out.costUsd, durationMs: out.durationMs, model: out.model },
          'job completed'
        );
        return out;
      } finally {
        // Cleanup workdir après usage (commenter pendant le debug)
        await cleanupJobDir(workdir);
      }
    });
    return reply.send(result);
  } catch (e) {
    const err = e as Error;
    req.log.error({ err: err.message }, 'job failed');

    const code: ErrorResponse['code'] = err.message.includes('timed out')
      ? 'TIMEOUT'
      : err.message.includes('Claude Code')
      ? 'CLAUDE_FAILED'
      : 'INTERNAL';

    return reply.code(500).send({
      error: err.message,
      code,
    } as ErrorResponse);
  }
});

// Démarrage
async function start() {
  await startGcLoop();
  await fastify.listen({ port: PORT, host: HOST });
  fastify.log.info(`NOQTA DocGen bridge listening on ${HOST}:${PORT}`);
}

start().catch((err) => {
  fastify.log.error(err);
  process.exit(1);
});

// Graceful shutdown
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    fastify.log.info(`received ${sig}, shutting down`);
    await queue.onIdle();
    await fastify.close();
    process.exit(0);
  });
}
