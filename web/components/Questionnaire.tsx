'use client';

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { ClarifyQuestion } from '@/lib/docgen';

interface Props {
  questions: ClarifyQuestion[];
  busy: boolean;
  /** L'utilisateur valide : on génère avec ses réponses. */
  onSubmit: (answers: { label: string; value: string }[]) => void;
  /** Générer tout de suite sans (toutes) les réponses. */
  onSkip: () => void;
  /** Revenir à la description. */
  onCancel: () => void;
}

/**
 * Formulaire de clarification — affiché à la place de l'aperçu. Une fois
 * validé, la génération s'enchaîne immédiatement et le document remplace
 * ce panneau au même endroit.
 */
export default function Questionnaire({
  questions,
  busy,
  onSubmit,
  onSkip,
  onCancel,
}: Props) {
  const [values, setValues] = useState<Record<string, string>>({});

  const set = (id: string, v: string) =>
    setValues((s) => ({ ...s, [id]: v }));

  const missingRequired = useMemo(
    () =>
      questions.filter(
        (q) => q.required && !(values[q.id] && values[q.id].trim())
      ),
    [questions, values]
  );

  const collect = () =>
    questions
      .map((q) => ({ label: q.label, value: (values[q.id] ?? '').trim() }))
      .filter((a) => a.value);

  const inputCls =
    'w-full rounded-[10px] border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-[13px] text-paper outline-none transition placeholder:text-muted/40 focus:border-[var(--aurora-a)] focus:bg-[var(--panel-2)] focus:shadow-[0_0_0_3px_rgba(124,92,255,0.15)]';

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto w-full max-w-[680px] self-start"
    >
      <div className="card !rounded-2xl p-7">
        <div className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--aurora-b)]">
          <span className="grid h-4 w-4 place-items-center rounded bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-[9px] text-white">
            N
          </span>
          Quelques précisions
        </div>
        <h2 className="serif grad-text text-[1.7rem] leading-tight">
          Pour un document juridiquement parfait
        </h2>
        <p className="mt-2 text-[13px] text-muted">
          J&apos;ai besoin de {questions.length} information
          {questions.length > 1 ? 's' : ''} pour rédiger sans rien inventer.
          Les champs non renseignés deviendront des [À COMPLÉTER] dans le
          document.
        </p>

        <div className="mt-6 space-y-5">
          {questions.map((q, i) => (
            <div key={q.id}>
              <label className="mb-1.5 flex items-baseline gap-2 text-[13px] font-medium text-paper">
                <span className="text-muted/50">{i + 1}.</span>
                {q.label}
                {q.required && (
                  <span className="text-[var(--aurora-c)]">*</span>
                )}
              </label>

              {q.type === 'select' && q.options?.length ? (
                <select
                  value={values[q.id] ?? ''}
                  onChange={(e) => set(q.id, e.target.value)}
                  className={`${inputCls} cursor-pointer appearance-none`}
                >
                  <option value="" className="bg-canvas-2">
                    — Choisir —
                  </option>
                  {q.options.map((o) => (
                    <option key={o} value={o} className="bg-canvas-2">
                      {o}
                    </option>
                  ))}
                </select>
              ) : q.type === 'textarea' ? (
                <textarea
                  value={values[q.id] ?? ''}
                  onChange={(e) => set(q.id, e.target.value)}
                  rows={3}
                  placeholder={q.help}
                  className={`${inputCls} resize-y`}
                />
              ) : (
                <input
                  type={
                    q.type === 'date'
                      ? 'date'
                      : q.type === 'number'
                        ? 'number'
                        : 'text'
                  }
                  value={values[q.id] ?? ''}
                  onChange={(e) => set(q.id, e.target.value)}
                  placeholder={q.help}
                  className={inputCls}
                />
              )}

              {q.help && q.type !== 'textarea' && (
                <p className="mt-1 text-[11px] text-muted/60">{q.help}</p>
              )}
            </div>
          ))}
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onSubmit(collect())}
            disabled={busy}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] px-5 py-3 text-[13px] font-semibold text-white shadow-[0_10px_30px_-10px_var(--aurora-a)] transition hover:-translate-y-px disabled:opacity-60 disabled:hover:translate-y-0"
          >
            {busy ? 'Rédaction…' : 'Générer le document'}
            {!busy && missingRequired.length > 0 && (
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-normal text-white/80">
                {missingRequired.length} champ
                {missingRequired.length > 1 ? 's' : ''} vide
                {missingRequired.length > 1 ? 's' : ''}
              </span>
            )}
          </button>
          <button
            onClick={onSkip}
            disabled={busy}
            className="rounded-xl border border-[var(--line)] px-4 py-3 text-[13px] text-muted transition hover:border-[var(--line-2)] hover:text-paper disabled:opacity-50"
          >
            Générer sans répondre
          </button>
          <button
            onClick={onCancel}
            disabled={busy}
            className="ml-auto text-[12px] text-muted transition hover:text-paper disabled:opacity-50"
          >
            ← Modifier la demande
          </button>
        </div>
      </div>
    </motion.div>
  );
}
