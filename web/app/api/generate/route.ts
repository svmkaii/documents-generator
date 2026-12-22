// web/app/api/generate/route.ts — Mode A : génération "from scratch".
//
// POST { description, presetIds?, docType?, templateId? }
// Resp: { classification, canonical }
//
// Si templateId est fourni, l'IA REMPLIT la structure du squelette
// (mêmes sections/ordre) à partir de la description.

import { NextResponse } from 'next/server';
import { classify, generateCanonical, GENERATOR_SYSTEM } from '@/lib/docgen';
import { DOC_TYPES } from '@/lib/presets';
import { getTemplate } from '@/lib/templates';

export const runtime = 'nodejs';
export const maxDuration = 180;
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const {
      description,
      presetIds = [],
      docType = 'auto',
      templateId,
      answers = [],
    } = (await req.json()) as {
      description?: string;
      presetIds?: string[];
      docType?: string;
      templateId?: string;
      answers?: { label: string; value: string }[];
    };

    if (!description || description.length < 5) {
      return NextResponse.json(
        { error: 'description requise (min 5 caractères)' },
        { status: 400 }
      );
    }

    const template = templateId ? getTemplate(templateId) : undefined;
    const effectiveType =
      template?.docType && template.docType !== 'autre'
        ? template.docType
        : docType;

    let classification;
    if (effectiveType && effectiveType !== 'auto') {
      const label =
        DOC_TYPES.find((d) => d.id === effectiveType)?.label ?? effectiveType;
      classification = {
        type: effectiveType,
        title: template?.name ?? label,
        language: 'fr',
        suggested_fields: [],
      };
    } else {
      classification = await classify(description);
    }

    const structureHint = template
      ? `\n\nRespecte EXACTEMENT cette structure de sections (mêmes headings, même ordre), en remplaçant les [placeholders] par du contenu réel :\n${JSON.stringify(
          template.skeleton.sections.map((s) => ({
            heading: s.heading,
            blocks: s.blocks.map((b) => (b as { type: string }).type),
          }))
        )}`
      : '';

    const answersBlock =
      Array.isArray(answers) && answers.length > 0
        ? `\n\nRÉPONSES AU QUESTIONNAIRE (fournies par l'utilisateur, à intégrer fidèlement et à utiliser en priorité) :\n${answers
            .filter((a) => a && a.label && String(a.value).trim())
            .map((a) => `- ${a.label} : ${String(a.value).trim()}`)
            .join('\n')}`
        : '';

    const canonical = await generateCanonical({
      systemBase: GENERATOR_SYSTEM,
      presetIds,
      prompt: `Type: ${classification.type}
Titre: ${classification.title}
Description utilisateur: ${description}${answersBlock}${structureHint}

Génère le document canonique complet, prêt à être rendu. Exploite TOUTES les
informations ci-dessus. Pour toute donnée encore manquante mais nécessaire,
insère un champ [À COMPLÉTER : …] visible (n'invente rien).`,
    });

    return NextResponse.json({ classification, canonical });
  } catch (e) {
    console.error('[/api/generate] error:', e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
