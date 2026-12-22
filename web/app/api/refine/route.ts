// web/app/api/refine/route.ts — modifier un document existant via instruction.
//
// POST { canonical: CanonicalDoc, instruction: string, presetIds?: string[] }
// Resp: { canonical }

import { NextResponse } from 'next/server';
import { generateCanonical, REFINE_SYSTEM, type CanonicalDoc } from '@/lib/docgen';

export const runtime = 'nodejs';
export const maxDuration = 180;
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const {
      canonical,
      instruction,
      presetIds = [],
    } = (await req.json()) as {
      canonical?: CanonicalDoc;
      instruction?: string;
      presetIds?: string[];
    };

    if (!canonical || !instruction || instruction.trim().length < 3) {
      return NextResponse.json(
        { error: 'canonical et instruction (min 3 caractères) requis' },
        { status: 400 }
      );
    }

    const updated = await generateCanonical({
      systemBase: REFINE_SYSTEM,
      presetIds,
      prompt: `DOCUMENT ACTUEL (JSON canonique) :
${JSON.stringify(canonical)}

INSTRUCTION DE MODIFICATION :
${instruction}

Renvoie le document complet modifié, même schéma.`,
    });

    return NextResponse.json({ canonical: updated });
  } catch (e) {
    console.error('[/api/refine] error:', e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
