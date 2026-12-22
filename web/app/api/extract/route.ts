// web/app/api/extract/route.ts — Import FIDÈLE (aucune réécriture IA).
//
// POST { filename, fileBase64, classify?: boolean }
// Resp: { classification, canonical, sourceChars, truncated }
//
// Le texte du document est conservé mot pour mot (parseToCanonical).
// L'appel LLM se limite à étiqueter le type pour débloquer presets/templates
// — il ne modifie jamais le contenu. Mettre classify:false pour le couper.

import { NextResponse } from 'next/server';
import { classify, type Classification } from '@/lib/docgen';
import { parseToCanonical } from '@/lib/parseImport';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const MAX_CHARS = 80_000;

async function extractText(filename: string, buf: Buffer): Promise<string> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    return buf.toString('utf-8');
  }
  if (lower.endsWith('.pdf')) {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: true });
    return Array.isArray(text) ? text.join('\n') : text;
  }
  throw new Error(`Format non supporté (${filename}). Accepté : PDF, .txt, .md.`);
}

export async function POST(req: Request) {
  try {
    const {
      filename,
      fileBase64,
      classify: doClassify = true,
    } = (await req.json()) as {
      filename?: string;
      fileBase64?: string;
      classify?: boolean;
    };

    if (!filename || !fileBase64) {
      return NextResponse.json(
        { error: 'filename et fileBase64 requis' },
        { status: 400 }
      );
    }

    const buf = Buffer.from(fileBase64, 'base64');
    let raw = (await extractText(filename, buf)).trim();

    if (raw.length < 15) {
      return NextResponse.json(
        {
          error:
            'Très peu de texte extrait. PDF scanné (image) ? L’OCR n’est pas branché — fournis un PDF avec texte sélectionnable.',
        },
        { status: 422 }
      );
    }

    const truncated = raw.length > MAX_CHARS;
    if (truncated) raw = raw.slice(0, MAX_CHARS);

    // Classification facultative — n'altère pas le document.
    let classification: Classification = {
      type: 'autre',
      title: filename.replace(/\.[^.]+$/, ''),
      language: 'fr',
      suggested_fields: [],
    };
    if (doClassify) {
      try {
        classification = await classify(
          `Texte extrait de "${filename}". Donne uniquement le type et un titre.\n\n${raw.slice(0, 6000)}`
        );
      } catch {
        /* on garde le fallback : l'import doit marcher même si le LLM échoue */
      }
    }

    // Structuration fidèle, verbatim.
    const canonical = parseToCanonical(
      filename,
      raw,
      classification.type,
      classification.title || filename.replace(/\.[^.]+$/, '')
    );

    // Titre le plus fidèle possible : 1re section titrée du document réel.
    const firstHeading = canonical.sections.find((s) => s.heading)?.heading;
    if (firstHeading) canonical.meta.title = firstHeading;

    return NextResponse.json({
      classification,
      canonical,
      sourceChars: buf.length,
      truncated,
    });
  } catch (e) {
    console.error('[/api/extract] error:', e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
