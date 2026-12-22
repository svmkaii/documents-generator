// web/app/api/clarify/route.ts — Étape préalable à la génération.
//
// POST { description, docType?, presetIds? }
// Resp: { questions: ClarifyQuestion[] }   (vide = rien de critique ne manque)
//
// L'IA n'écrit pas le document ici : elle liste seulement les informations
// indispensables manquantes, pour viser un document juridiquement complet.

import { NextResponse } from 'next/server';
import { clarify } from '@/lib/docgen';

export const runtime = 'nodejs';
export const maxDuration = 120;
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const {
      description,
      docType = 'auto',
      presetIds = [],
    } = (await req.json()) as {
      description?: string;
      docType?: string;
      presetIds?: string[];
    };

    if (!description || description.trim().length < 5) {
      return NextResponse.json(
        { error: 'description requise (min 5 caractères)' },
        { status: 400 }
      );
    }

    const questions = await clarify({
      description: description.trim(),
      docType,
      presetIds,
    });

    return NextResponse.json({ questions });
  } catch (e) {
    // Tolérant : si la clarification échoue, on ne bloque pas la génération.
    console.error('[/api/clarify] error:', e);
    return NextResponse.json({ questions: [] });
  }
}
