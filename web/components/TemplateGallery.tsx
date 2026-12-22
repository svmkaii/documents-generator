'use client';

import { AnimatePresence, motion } from 'motion/react';
import { templatesForType, type DocTemplate } from '@/lib/templates';
import { DOC_TYPES } from '@/lib/presets';

interface Props {
  open: boolean;
  docType: string;
  onClose: () => void;
  onPickSkeleton: (t: DocTemplate) => void;
  onPickGenerate: (t: DocTemplate) => void;
}

const STYLE_LABEL: Record<string, string> = {
  classic: 'Classique',
  modern: 'Moderne',
  compact: 'Compact',
  creative: 'Créatif',
};

export default function TemplateGallery({
  open,
  docType,
  onClose,
  onPickSkeleton,
  onPickGenerate,
}: Props) {
  const list = templatesForType(docType);
  const typeLabel =
    DOC_TYPES.find((d) => d.id === docType)?.label ?? 'tous types';

  // Regroupe par type de document (ordre de première apparition).
  const groups: { type: string; label: string; items: DocTemplate[] }[] = [];
  for (const t of list) {
    let g = groups.find((x) => x.type === t.docType);
    if (!g) {
      g = {
        type: t.docType,
        label: DOC_TYPES.find((d) => d.id === t.docType)?.label ?? t.docType,
        items: [],
      };
      groups.push(g);
    }
    g.items.push(t);
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/50"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className="thin-scroll glass fixed right-0 top-0 z-50 flex h-full w-full max-w-[440px] flex-col overflow-y-auto p-7"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="serif grad-text text-3xl">Templates</h2>
                <p className="mt-1 text-sm text-muted">
                  {list.length} modèle(s) — {typeLabel}
                </p>
              </div>
              <button
                onClick={onClose}
                className="grid h-9 w-9 place-items-center rounded-[10px] text-muted transition hover:bg-[var(--panel)] hover:text-paper"
              >
                ✕
              </button>
            </div>

            <div className="mt-6 space-y-7">
              {groups.map((g) => (
                <div key={g.type}>
                  <p className="mb-2 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.16em] text-muted">
                    {g.label}
                  </p>
                  <div className="space-y-3">
                    {g.items.map((t, i) => (
                      <motion.div
                        key={t.id}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.03 * i }}
                        className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 transition hover:border-[var(--line-2)]"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-medium text-paper">{t.name}</h3>
                          <span className="rounded-full border border-[rgba(124,92,255,0.4)] bg-gradient-to-br from-[rgba(124,92,255,0.25)] to-[rgba(34,211,238,0.18)] px-2 py-0.5 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-wider text-paper">
                            {STYLE_LABEL[t.style]}
                          </span>
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-muted">
                          {t.description}
                        </p>
                        <div className="mt-3 flex gap-2">
                          <button
                            onClick={() => onPickSkeleton(t)}
                            className="flex-1 rounded-lg border border-[var(--line-2)] px-3 py-2 text-xs font-medium text-paper transition hover:border-[var(--aurora-a)] hover:text-paper"
                          >
                            Squelette (instantané)
                          </button>
                          <button
                            onClick={() => onPickGenerate(t)}
                            className="flex-1 rounded-lg bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] px-3 py-2 text-xs font-semibold text-white transition hover:-translate-y-px"
                          >
                            Générer dedans
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-6 text-[11px] leading-relaxed text-muted/70">
              « Squelette » insère la structure pré-remplie sans IA. « Générer
              dedans » demande une description et laisse l’IA remplir la
              structure du template.
            </p>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
