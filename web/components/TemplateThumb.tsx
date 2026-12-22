'use client';

// Aperçu visuel léger d'un template (mini-feuille).
// 100 % présentationnel : aucun input, aucune lib d'anim — l'effet
// "carrousel" au survol est piloté par le CSS (.thumb / .thumb-scroll).

import type { DocTemplate, TemplateStyle } from '@/lib/templates';

type Block = DocTemplate['skeleton']['sections'][number]['blocks'][number];

const HEAD: Record<TemplateStyle, string> = {
  classic:
    'text-[8px] font-semibold uppercase tracking-[0.08em] text-ink',
  modern:
    'text-[8px] font-bold uppercase tracking-[0.14em] text-accent pl-1.5 border-l-2 border-accent',
  compact: 'text-[8px] font-bold text-ink',
  creative:
    'text-[8px] font-bold text-ink bg-accent/15 px-1.5 py-0.5 rounded inline-block',
};
const TITLE: Record<TemplateStyle, string> = {
  classic: 'text-[14px] font-semibold text-center text-ink',
  modern: 'text-[15px] font-bold text-ink',
  compact: 'text-[12px] font-semibold text-ink',
  creative: 'text-[16px] font-bold text-accent',
};

function Line({ w }: { w: string }) {
  return (
    <div
      className="h-[3px] rounded-full bg-ink/15"
      style={{ width: w }}
    />
  );
}

function BlockPreview({ block }: { block: Block }) {
  const t = (block as { type: string }).type;

  if (t === 'list') {
    const items = (block as { items: string[] }).items ?? [];
    return (
      <div className="space-y-[5px]">
        {items.slice(0, 4).map((_, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="h-[3px] w-[3px] shrink-0 rounded-full bg-accent" />
            <Line w={`${70 - i * 8}%`} />
          </div>
        ))}
      </div>
    );
  }

  if (t === 'key_value') {
    const items =
      (block as { items: { key: string; value: string }[] }).items ?? [];
    return (
      <div className="space-y-[5px]">
        {items.slice(0, 4).map((_, i) => (
          <div key={i} className="flex items-center gap-2">
            <Line w="34%" />
            <Line w="48%" />
          </div>
        ))}
      </div>
    );
  }

  // paragraph (et fallback)
  return (
    <div className="space-y-[4px]">
      <Line w="100%" />
      <Line w="96%" />
      <Line w="88%" />
      <Line w="60%" />
    </div>
  );
}

export default function TemplateThumb({
  template,
  onClick,
}: {
  template: DocTemplate;
  onClick: () => void;
}) {
  const sk = template.skeleton;
  const style = template.style;

  return (
    <button
      onClick={onClick}
      title={`${template.name} — insérer le squelette`}
      className="thumb w-full text-left"
    >
      <div
        className="thumb-scroll font-[family-name:var(--font-display)]"
      >
        {style === 'creative' && (
          <div className="mb-2 h-1 w-8 rounded-full bg-accent" />
        )}
        <div className={TITLE[style]}>{sk.meta.title}</div>
        <div className="mt-1 mb-3 text-center text-[6px] font-[family-name:var(--font-mono)] uppercase tracking-[0.2em] text-accent">
          {sk.meta.type.replace(/_/g, ' ')}
        </div>

        <div className="space-y-3">
          {sk.sections.map((s, i) => (
            <div key={i} className="space-y-1.5">
              {s.heading ? (
                <div className={HEAD[style]}>{s.heading}</div>
              ) : null}
              {s.blocks.map((b, bi) => (
                <BlockPreview key={bi} block={b} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </button>
  );
}
