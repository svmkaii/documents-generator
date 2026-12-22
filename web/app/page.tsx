'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import DocumentSheet from '@/components/DocumentSheet';
import TemplateGallery from '@/components/TemplateGallery';
import Questionnaire from '@/components/Questionnaire';
import { DOC_TYPES, PRESETS, isPresetActionable } from '@/lib/presets';
import type { DocTemplate, TemplateStyle } from '@/lib/templates';
import type { CanonicalDoc, ClarifyQuestion } from '@/lib/docgen';

const STYLES: { id: TemplateStyle; label: string }[] = [
  { id: 'classic', label: 'Classique' },
  { id: 'modern', label: 'Moderne' },
  { id: 'compact', label: 'Compact' },
  { id: 'creative', label: 'Créatif' },
];

const SUGGESTIONS = [
  {
    label: 'contrat freelance',
    fill: 'Un contrat freelance de 3 mois à 6 500 € / mois, mission développement web, paiement 30 jours.',
  },
  {
    label: 'devis',
    fill: "Un devis pour la refonte d'un site e-commerce, 12 000 € HT, acompte 30 %.",
  },
  {
    label: 'lettre',
    fill: 'Une lettre de démission CDI avec préavis de 2 mois, ton courtois.',
  },
  {
    label: 'CV',
    fill: 'Un CV pour un développeur front-end React avec 5 ans d’expérience.',
  },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).replace(/^data:.*;base64,/, ''));
    r.onerror = () => rej(new Error('Lecture du fichier impossible'));
    r.readAsDataURL(file);
  });
}
const reid = (d: CanonicalDoc): CanonicalDoc => ({
  ...d,
  sections: d.sections.map((s, i) => ({ ...s, id: `s${Date.now()}_${i}` })),
});

const HISTORY_MAX = 60;

// Copie profonde défensive : une entrée d'historique ne doit jamais être
// mutée par une édition ultérieure. Ne lève jamais (safeguard).
function snap(d: CanonicalDoc | null): CanonicalDoc | null {
  if (d == null) return null;
  try {
    return typeof structuredClone === 'function'
      ? structuredClone(d)
      : (JSON.parse(JSON.stringify(d)) as CanonicalDoc);
  } catch {
    try {
      return JSON.parse(JSON.stringify(d)) as CanonicalDoc;
    } catch {
      return d;
    }
  }
}

export default function Studio() {
  const [docType, setDocType] = useState('auto');
  const [presetIds, setPresetIds] = useState<string[]>([]);
  const [styleVariant, setStyleVariant] = useState<TemplateStyle>('classic');
  const [description, setDescription] = useState('');
  const [doc, setDoc] = useState<CanonicalDoc | null>(null);
  const [docTitle, setDocTitle] = useState('');

  // Historique annuler / rétablir.
  const [past, setPast] = useState<(CanonicalDoc | null)[]>([]);
  const [future, setFuture] = useState<(CanonicalDoc | null)[]>([]);
  const docRef = useRef<CanonicalDoc | null>(null);
  const editBurst = useRef(false);
  const lastEditAt = useRef(0);
  const canUndo = past.length > 0;
  const canRedo = future.length > 0;

  const [loading, setLoading] = useState(false);
  const [refining, setRefining] = useState(false);
  const [clarifying, setClarifying] = useState(false);
  const [questions, setQuestions] = useState<ClarifyQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [gallery, setGallery] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<DocTemplate | null>(
    null
  );
  const [dragging, setDragging] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [mode, setMode] = useState<'create' | 'import'>('create');
  const fileRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);

  function focusDescribe() {
    setMode('create');
    requestAnimationFrame(() => descRef.current?.focus());
  }
  function startImport() {
    setMode('import');
    fileRef.current?.click();
  }
  const [focus, setFocus] = useState(false);
  function printDoc() {
    if (doc) window.print();
  }

  const busy = loading || refining || clarifying;

  // docRef suit toujours le doc courant (évite les closures périmées).
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  const pushHistory = useCallback(() => {
    try {
      setPast((p) => [...p.slice(-(HISTORY_MAX - 1)), snap(docRef.current)]);
      setFuture([]);
    } catch {
      /* safeguard : un échec d'historique ne doit jamais bloquer l'édition */
    }
  }, []);

  // Remplacement explicite (génération, import, template, refine, nouveau).
  // À n'appeler qu'EN CAS DE SUCCÈS — jamais dans un catch.
  const commit = useCallback(
    (next: CanonicalDoc | null, title?: string) => {
      pushHistory();
      editBurst.current = false;
      docRef.current = next;
      setDoc(next);
      if (title !== undefined) setDocTitle(title);
    },
    [pushHistory]
  );

  // Éditions manuelles : on regroupe une rafale de frappes en un seul pas.
  const editCommit = useCallback(
    (next: CanonicalDoc) => {
      const now = Date.now();
      const continuing =
        editBurst.current && now - lastEditAt.current < 700;
      if (!continuing) pushHistory();
      editBurst.current = true;
      lastEditAt.current = now;
      docRef.current = next;
      setDoc(next);
    },
    [pushHistory]
  );

  const undo = useCallback(() => {
    if (past.length === 0) return;
    try {
      const prev = past[past.length - 1];
      setFuture((f) => [snap(docRef.current), ...f]);
      setPast(past.slice(0, -1));
      editBurst.current = false;
      docRef.current = prev;
      setDoc(prev);
      setDocTitle(prev?.meta.title ?? '');
      setError(null);
    } catch {
      /* safeguard : on garde l'état courant si la restauration échoue */
    }
  }, [past]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    try {
      const next = future[0];
      setPast((p) => [...p, snap(docRef.current)]);
      setFuture(future.slice(1));
      editBurst.current = false;
      docRef.current = next;
      setDoc(next);
      setDocTitle(next?.meta.title ?? '');
    } catch {
      /* safeguard */
    }
  }, [future]);

  async function call(url: string, body: unknown) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);
    return data;
  }

  // Génération réelle. answers = réponses au questionnaire (éventuellement []).
  const runGenerate = useCallback(
    async (answers: { label: string; value: string }[]) => {
      setQuestions(null);
      setLoading(true);
      setError(null);
      try {
        const data = await call('/api/generate', {
          description,
          presetIds,
          docType,
          templateId: pendingTemplate?.id,
          answers,
        });
        commit(reid(data.canonical), data.canonical.meta.title);
        if (pendingTemplate) setStyleVariant(pendingTemplate.style);
        if (docType === 'auto') setDocType(data.classification.type);
        setPendingTemplate(null);
      } catch (e) {
        // safeguard : en cas d'erreur on ne touche NI au doc NI à l'historique.
        setError(
          `${(e as Error).message}${doc ? ' — ton document est conservé.' : ''}`
        );
      } finally {
        setLoading(false);
      }
    },
    [description, presetIds, docType, pendingTemplate, commit, doc]
  );

  // Étape 1 : l'IA décide si elle a besoin de précisions. Si oui → questionnaire
  // (affiché à la place de l'aperçu) ; sinon → génération directe.
  const beginGenerate = useCallback(async () => {
    if (description.trim().length < 5) {
      setError('Décris ton document (5 caractères min).');
      return;
    }
    setClarifying(true);
    setError(null);
    try {
      const data = await call('/api/clarify', {
        description,
        docType,
        presetIds,
      });
      const qs: ClarifyQuestion[] = Array.isArray(data.questions)
        ? data.questions
        : [];
      if (qs.length > 0) {
        setQuestions(qs);
        setClarifying(false);
      } else {
        setClarifying(false);
        await runGenerate([]);
      }
    } catch {
      // Clarification indisponible → on ne bloque pas : génération directe.
      setClarifying(false);
      await runGenerate([]);
    }
  }, [description, docType, presetIds, runGenerate]);

  const importFile = useCallback(async (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      setError('Fichier trop volumineux (max 8 Mo).');
      return;
    }
    setLoading(true);
    setQuestions(null);
    setError(null);
    try {
      const fileBase64 = await fileToBase64(file);
      const data = await call('/api/extract', {
        filename: file.name,
        fileBase64,
      });
      commit(reid(data.canonical), data.canonical.meta.title);
      setStyleVariant('classic');
      if (data.classification?.type) setDocType(data.classification.type);
    } catch (e) {
      // safeguard : import échoué → doc et historique intacts.
      setError(
        `${(e as Error).message}${
          docRef.current ? ' — ton document est conservé.' : ''
        }`
      );
    } finally {
      setLoading(false);
    }
  }, [commit]);

  async function refine() {
    if (!doc || instruction.trim().length < 3) return;
    setRefining(true);
    setError(null);
    try {
      const data = await call('/api/refine', {
        canonical: doc,
        instruction,
        presetIds,
      });
      commit(reid(data.canonical), data.canonical.meta?.title ?? docTitle);
      setInstruction('');
    } catch (e) {
      // safeguard : la retouche a échoué → on garde le doc d'avant.
      setError(`${(e as Error).message} — ton document est conservé.`);
    } finally {
      setRefining(false);
    }
  }

  function useSkeleton(t: DocTemplate) {
    commit(reid(JSON.parse(JSON.stringify(t.skeleton))), t.skeleton.meta.title);
    setStyleVariant(t.style);
    setDocType(t.docType === 'autre' ? docType : t.docType);
    setGallery(false);
  }
  function templateGenerate(t: DocTemplate) {
    setPendingTemplate(t);
    setStyleVariant(t.style);
    if (t.docType !== 'autre') setDocType(t.docType);
    setMode('create');
    setGallery(false);
  }
  function newDoc() {
    // Non destructif : "Nouveau" reste annulable via l'historique.
    commit(null, '');
    setPendingTemplate(null);
    setQuestions(null);
    setError(null);
  }

  // Glisser-déposer global d'un fichier
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        setDragging(true);
      }
    };
    const leave = (e: DragEvent) => {
      if (e.relatedTarget === null) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) importFile(f);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [importFile]);

  // ⌘/Ctrl + ↵ → générer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !busy) {
        e.preventDefault();
        if (mode === 'create') beginGenerate();
        else fileRef.current?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [beginGenerate, busy, mode]);

  // ⌘/Ctrl+Z = annuler · ⌘/Ctrl+⇧+Z (ou Ctrl+Y) = rétablir.
  // On laisse l'undo natif aux champs en édition (textarea du document).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const ae = document.activeElement as HTMLElement | null;
      const inField =
        !!ae &&
        (ae.tagName === 'INPUT' ||
          ae.tagName === 'TEXTAREA' ||
          ae.isContentEditable);
      if (inField) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  function downloadJson() {
    if (!doc) return;
    const blob = new Blob([JSON.stringify(doc, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${doc.meta.type || 'document'}.json`;
    a.click();
  }

  const typeLabel =
    DOC_TYPES.find((d) => d.id === (doc?.meta.type ?? docType))?.label ??
    'Document';

  const universal = PRESETS.filter((p) => p.appliesTo.includes('*'));
  const specific = PRESETS.filter((p) => !p.appliesTo.includes('*'));

  const chipBase =
    'text-xs px-3 py-1.5 rounded-full border transition font-normal';
  function chipClass(on: boolean, actionable: boolean) {
    if (!actionable)
      return `${chipBase} border-white/5 text-muted/40 opacity-50 cursor-not-allowed line-through`;
    if (on)
      return `${chipBase} border-[rgba(124,92,255,0.5)] text-white bg-gradient-to-br from-[rgba(124,92,255,0.35)] to-[rgba(34,211,238,0.3)]`;
    return `${chipBase} border-[var(--line)] bg-[var(--panel)] text-paper hover:bg-[var(--panel-2)] hover:border-[var(--line-2)]`;
  }

  const RailBtn = ({
    glyph,
    title,
    active,
    badge,
    onClick,
  }: {
    glyph: string;
    title: string;
    active?: boolean;
    badge?: number;
    onClick?: () => void;
  }) => (
    <button
      title={title}
      onClick={onClick}
      className={`relative grid h-10 w-10 place-items-center rounded-[10px] text-base transition ${
        active
          ? 'bg-gradient-to-br from-[rgba(124,92,255,0.3)] to-[rgba(34,211,238,0.2)] text-paper'
          : 'text-muted hover:bg-[var(--panel)] hover:text-paper'
      }`}
    >
      {glyph}
      {!!badge && (
        <span className="absolute right-1 top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-[var(--aurora-c)] px-1 text-[9px] font-semibold text-white">
          {badge}
        </span>
      )}
    </button>
  );

  return (
    <>
      <div className="aurora">
        <div className="glow g1" />
        <div className="glow g2" />
        <div className="glow g3" />
      </div>
      <div className="grain" />

      <div
        className="app-grid relative z-[2] grid h-screen gap-3 p-3"
        style={{ gridTemplateColumns: '64px 1fr' }}
      >
        {/* ---------- Rail ---------- */}
        <aside className="rail-aside glass flex flex-col items-center gap-1.5 rounded-[18px] py-3.5">
          <button
            onClick={newDoc}
            title="Nouveau document"
            className="mb-2.5 grid h-9 w-9 place-items-center rounded-[10px] bg-gradient-to-br from-white to-[#ccd] text-sm font-extrabold text-black"
          >
            N
          </button>
          <RailBtn glyph="✦" title="Composer" active />
          <RailBtn
            glyph="≡"
            title="Bibliothèque"
            badge={doc ? 1 : undefined}
            onClick={() => setGallery(true)}
          />
          <RailBtn
            glyph="▦"
            title="Templates"
            onClick={() => setGallery(true)}
          />
          <RailBtn glyph="✎" title="Signatures" />
          <RailBtn glyph="⛁" title="Données" />
          <div className="flex-1" />
          <RailBtn glyph="⚙" title="Paramètres" />
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-c)] text-[13px] font-semibold text-white">
            A
          </div>
        </aside>

        {/* ---------- Shell ---------- */}
        <div
          className="shell-grid grid min-w-0 gap-3"
          style={{ gridTemplateRows: '56px 1fr' }}
        >
          {/* Topbar */}
          <header className="topbar glass flex items-center gap-3.5 rounded-2xl px-4">
            <div className="flex items-center gap-2 text-[13px] text-muted">
              <span>Workspace</span>
              <span className="text-muted/50">›</span>
              <span>{typeLabel}</span>
              <span className="text-muted/50">›</span>
              <span className="font-medium text-paper">
                {doc ? docTitle || 'document' : 'Nouveau document'}
                <span className="ml-1 rounded bg-[var(--panel)] px-1.5 py-0.5 text-[10px] text-muted">
                  {doc ? '.pdf' : '.draft'}
                </span>
              </span>
            </div>

            <div
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                busy
                  ? 'bg-[rgba(255,189,46,0.1)] text-[var(--warn)]'
                  : 'bg-[rgba(93,255,163,0.1)] text-[var(--green)]'
              }`}
            >
              <i
                className={`h-1.5 w-1.5 rounded-full ${
                  busy
                    ? 'bg-[var(--warn)] pulse-dot'
                    : 'bg-[var(--green)] pulse-dot'
                }`}
                style={{
                  boxShadow: busy
                    ? '0 0 8px var(--warn)'
                    : '0 0 8px var(--green)',
                }}
              />
              {busy
                ? loading
                  ? 'génération…'
                  : 'retouche…'
                : 'auto-save · prêt'}
            </div>

            <div className="relative ml-auto max-w-[360px] flex-1">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">
                ⌕
              </span>
              <input
                type="text"
                placeholder="Rechercher dans tes documents…"
                className="w-full rounded-full border border-[var(--line)] bg-[var(--panel)] py-2 pl-9 pr-3 text-[13px] text-paper outline-none transition placeholder:text-muted/50 focus:border-[var(--line-3)] focus:bg-[var(--panel-2)]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                title="Annuler — revenir en arrière (⌘/Ctrl+Z)"
                onClick={undo}
                disabled={!canUndo}
                className="grid h-9 w-9 place-items-center rounded-[10px] text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-30"
              >
                ↶
              </button>
              <button
                title="Rétablir (⌘/Ctrl+⇧+Z)"
                onClick={redo}
                disabled={!canRedo}
                className="grid h-9 w-9 place-items-center rounded-[10px] text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-30"
              >
                ↷
              </button>
              <div className="mx-0.5 h-5 w-px bg-[var(--line)]" />
              <button
                title="Imprimer / PDF (A4)"
                onClick={printDoc}
                disabled={!doc}
                className="grid h-9 w-9 place-items-center rounded-[10px] text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-30"
              >
                ⎙
              </button>
              <button
                title="Exporter le JSON"
                onClick={downloadJson}
                disabled={!doc}
                className="grid h-9 w-9 place-items-center rounded-[10px] text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-30"
              >
                ↓
              </button>
              <button
                onClick={printDoc}
                disabled={!doc}
                title="Exporter en PDF (A4) — choisis « Enregistrer au format PDF » dans la boîte d'impression"
                className="rounded-[10px] bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] px-4 py-2 text-[13px] font-medium text-white shadow-[0_6px_24px_-8px_var(--aurora-a)] transition hover:-translate-y-px disabled:opacity-40 disabled:hover:translate-y-0"
              >
                Exporter PDF
              </button>
            </div>
          </header>

          {/* Work */}
          <div
            className="work-grid grid min-h-0 gap-3"
            style={{
              gridTemplateColumns: focus ? '1fr' : '340px 1fr 300px',
            }}
          >
            {/* ---- Composer ---- */}
            {!focus && (
              <section className="card composer-card">
              <div className="flex flex-shrink-0 items-center justify-between border-b border-[var(--line)] px-[18px] py-3.5">
                <div className="flex items-center gap-2 text-[13px] font-medium">
                  <span className="grid h-[18px] w-[18px] place-items-center rounded-[5px] bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-[10px] font-bold text-white">
                    +
                  </span>
                  Composer
                </div>
                <button
                  onClick={() => setGallery(true)}
                  title="Templates"
                  className="grid h-9 w-9 place-items-center rounded-[10px] text-muted transition hover:bg-[var(--panel)] hover:text-paper"
                >
                  ⋯
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-[18px]">
                {/* Segment Créer / Importer */}
                <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[var(--panel)] p-1">
                  {(['create', 'import'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMode(m)}
                      className={`rounded-[9px] py-2.5 text-[13px] font-medium transition ${
                        mode === m
                          ? 'bg-[var(--panel-2)] text-paper shadow-[0_1px_0_rgba(255,255,255,0.06)_inset]'
                          : 'text-muted hover:text-paper'
                      }`}
                    >
                      {m === 'create' ? 'Créer' : 'Importer & modifier'}
                    </button>
                  ))}
                </div>

                {mode === 'create' ? (
                  <>
                    <div className="mb-[22px]">
                      <div className="mb-2.5 flex justify-between text-[11px] font-medium uppercase tracking-[0.12em] text-muted/60">
                        Description
                        <span className="tracking-normal">
                          {description.length} / 500
                        </span>
                      </div>
                      <textarea
                        ref={descRef}
                        value={description}
                        maxLength={500}
                        onChange={(e) => {
                          setDescription(e.target.value);
                          if (questions) setQuestions(null);
                        }}
                        placeholder={
                          pendingTemplate
                            ? `Décris le contenu pour « ${pendingTemplate.name} »…`
                            : 'Ex : un contrat de prestation de 2 mois à 8 000 €, paiement 30 jours…'
                        }
                        className="min-h-[100px] w-full resize-y rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5 text-[13px] text-paper outline-none transition placeholder:text-muted/40 focus:border-[var(--aurora-a)] focus:bg-[var(--panel-2)] focus:shadow-[0_0_0_3px_rgba(124,92,255,0.15)]"
                      />
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {SUGGESTIONS.map((s) => (
                          <button
                            key={s.label}
                            onClick={() => setDescription(s.fill)}
                            className="rounded-full border border-dashed border-[var(--line)] px-3 py-1.5 text-xs text-muted transition hover:border-solid hover:text-paper"
                          >
                            + {s.label}
                          </button>
                        ))}
                      </div>
                      {pendingTemplate && (
                        <p className="mt-2.5 text-[11px] text-muted">
                          Template : {pendingTemplate.name} ·{' '}
                          <button
                            onClick={() => setPendingTemplate(null)}
                            className="text-[var(--aurora-b)] underline"
                          >
                            retirer
                          </button>
                        </p>
                      )}
                    </div>

                    <div className="mb-[22px]">
                      <div className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted/60">
                        Type
                      </div>
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value)}
                        className="w-full cursor-pointer appearance-none rounded-xl border border-[var(--line)] bg-[var(--panel)] py-3 pl-3.5 pr-8 text-[13px] text-paper outline-none transition focus:border-[var(--aurora-a)] focus:bg-[var(--panel-2)]"
                        style={{
                          backgroundImage:
                            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'><path fill='none' stroke='%23888' stroke-width='1.5' d='M1 1l5 5 5-5'/></svg>\")",
                          backgroundRepeat: 'no-repeat',
                          backgroundPosition: 'right 14px center',
                        }}
                      >
                        {DOC_TYPES.map((d) => (
                          <option
                            key={d.id}
                            value={d.id}
                            className="bg-canvas-2"
                          >
                            {d.id === 'auto' ? `✦ ${d.label}` : d.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="mb-1">
                      <div className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted/60">
                        Presets
                      </div>

                      <div className="mb-3.5">
                        <div className="mb-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/50">
                          Style
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {universal.map((p) => {
                            const on = presetIds.includes(p.id);
                            return (
                              <button
                                key={p.id}
                                title={p.description}
                                onClick={() =>
                                  setPresetIds((s) =>
                                    s.includes(p.id)
                                      ? s.filter((x) => x !== p.id)
                                      : [...s, p.id]
                                  )
                                }
                                className={chipClass(on, true)}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/50">
                          Spécifique au type
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[...specific]
                            .sort(
                              (a, b) =>
                                Number(!isPresetActionable(a, docType)) -
                                Number(!isPresetActionable(b, docType))
                            )
                            .map((p) => {
                              const act = isPresetActionable(p, docType);
                              const on = presetIds.includes(p.id);
                              return (
                                <button
                                  key={p.id}
                                  disabled={!act}
                                  title={
                                    act
                                      ? p.description
                                      : 'Choisis le type concerné'
                                  }
                                  onClick={() =>
                                    setPresetIds((s) =>
                                      s.includes(p.id)
                                        ? s.filter((x) => x !== p.id)
                                        : [...s, p.id]
                                    )
                                  }
                                  className={chipClass(on, act)}
                                >
                                  {p.label}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <button
                    onClick={() => fileRef.current?.click()}
                    className="flex w-full flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--line-2)] bg-[var(--panel)] px-6 py-12 text-center transition hover:border-[var(--aurora-a)] hover:bg-[var(--panel-2)]"
                  >
                    <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-xl text-white">
                      ⇪
                    </span>
                    <span className="text-[13px] font-medium text-paper">
                      Dépose ou choisis un fichier
                    </span>
                    <span className="text-[11px] text-muted">
                      PDF, .txt ou .md — importé fidèlement, sans réécriture
                      (max 8 Mo)
                    </span>
                  </button>
                )}
              </div>

              <div className="flex-shrink-0 border-t border-[var(--line)] p-[18px]">
                <button
                  onClick={() =>
                    mode === 'create'
                      ? beginGenerate()
                      : fileRef.current?.click()
                  }
                  disabled={busy}
                  className="relative flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] py-3.5 text-[13px] font-semibold text-white shadow-[0_10px_30px_-10px_var(--aurora-a)] transition hover:-translate-y-px disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  {clarifying
                    ? 'Analyse de ta demande…'
                    : loading
                      ? mode === 'create'
                        ? 'Rédaction…'
                        : 'Lecture du fichier…'
                      : mode === 'create'
                        ? pendingTemplate
                          ? 'Générer dans le template'
                          : 'Générer le document'
                        : 'Choisir un fichier'}
                  {!busy && (
                    <span className="rounded bg-black/25 px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[10px] text-white/90">
                      ⌘ ↵
                    </span>
                  )}
                </button>
                {error && (
                  <p className="mt-3 rounded-lg bg-[rgba(255,94,162,0.12)] px-3 py-2 text-xs text-[var(--aurora-c)]">
                    {error}
                  </p>
                )}
              </div>
              </section>
            )}

            {/* ---- Workspace ---- */}
            <section className="card ws-card">
              <div className="ws-head flex flex-shrink-0 items-center gap-3.5 border-b border-[var(--line)] px-[18px] py-2.5">
                <div className="flex gap-1 rounded-xl bg-[var(--panel)] p-1">
                  <div className="flex items-center gap-2 rounded-[9px] bg-[var(--panel-2)] px-3 py-1.5 text-xs text-paper">
                    {doc && (
                      <i
                        className="h-1.5 w-1.5 rounded-full bg-[var(--green)]"
                        style={{ boxShadow: '0 0 6px var(--green)' }}
                      />
                    )}
                    <span className="max-w-[160px] truncate">
                      {doc ? docTitle || 'document' : 'aucun document'}
                    </span>
                  </div>
                  <button
                    onClick={newDoc}
                    title="Nouveau"
                    className="rounded-[9px] px-2.5 py-1.5 text-xs text-muted transition hover:text-paper"
                  >
                    +
                  </button>
                </div>
                <div className="ml-auto flex items-center gap-1.5 text-xs text-muted">
                  <span className="flex items-center gap-1.5 rounded-full bg-[var(--panel)] px-2.5 py-1 text-[11px]">
                    <i className="h-[5px] w-[5px] rounded-full bg-[var(--green)]" />
                    {doc ? 'Synchronisé' : 'En attente'}
                  </span>
                  <button
                    onClick={printDoc}
                    disabled={!doc}
                    title="Imprimer / PDF (A4)"
                    className="grid h-8 w-8 place-items-center rounded-[9px] text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-30"
                  >
                    ⎙
                  </button>
                  <button
                    onClick={() => setFocus((v) => !v)}
                    disabled={!doc}
                    title={focus ? 'Réduire' : 'Agrandir le document'}
                    className="grid h-8 w-8 place-items-center rounded-[9px] text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-30"
                  >
                    {focus ? '⤡' : '⤢'}
                  </button>
                </div>
              </div>

              <div className="doc-area thin-scroll flex flex-1 justify-center overflow-y-auto p-5">
                {questions && !loading && (
                  <Questionnaire
                    questions={questions}
                    busy={busy}
                    onSubmit={(answers) => runGenerate(answers)}
                    onSkip={() => runGenerate([])}
                    onCancel={() => setQuestions(null)}
                  />
                )}

                {clarifying && !questions && (
                  <div className="flex max-w-md flex-col items-center justify-center self-center py-12 text-center">
                    <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-xl text-white">
                      <span className="pulse-dot">✦</span>
                    </div>
                    <h2 className="serif grad-text text-[1.7rem]">
                      J&apos;analyse ta demande…
                    </h2>
                    <p className="mt-2 text-[13px] text-muted">
                      Je vérifie s&apos;il me manque des informations pour
                      rédiger un document juridiquement complet.
                    </p>
                  </div>
                )}

                {!doc && !loading && !questions && !clarifying && (
                  <div className="flex max-w-xl flex-col items-center justify-center py-12 text-center">
                    <motion.h1
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-[2.6rem] leading-[1.1] tracking-tight"
                    >
                      Le studio de tes{' '}
                      <span className="serif grad-text">documents.</span>
                    </motion.h1>
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.12 }}
                      className="mt-3 max-w-sm text-[13px] text-muted"
                    >
                      Trois façons de commencer — le document se construit ici,
                      en direct.
                    </motion.p>

                    <div className="mt-10 grid w-full grid-cols-3 gap-3">
                      {[
                        {
                          icon: '✦',
                          title: 'Décrire',
                          sub: 'En langage naturel',
                          onClick: focusDescribe,
                        },
                        {
                          icon: '⇪',
                          title: 'Importer',
                          sub: 'PDF · txt · md',
                          onClick: startImport,
                        },
                        {
                          icon: '▦',
                          title: 'Template',
                          sub: 'Structure prête',
                          onClick: () => setGallery(true),
                        },
                      ].map((t) => (
                        <button
                          key={t.title}
                          onClick={t.onClick}
                          className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-3 py-6 text-center transition hover:-translate-y-0.5 hover:border-[var(--line-2)] hover:bg-[var(--panel-2)]"
                        >
                          <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-lg text-white">
                            {t.icon}
                          </span>
                          <span className="text-[13px] font-medium text-paper">
                            {t.title}
                          </span>
                          <span className="text-[11px] text-muted">
                            {t.sub}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="mt-8 w-full text-left">
                      <p className="mb-2 font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.18em] text-muted/60">
                        Exemples rapides
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {SUGGESTIONS.map((s) => (
                          <button
                            key={s.label}
                            onClick={() => {
                              setDescription(s.fill);
                              focusDescribe();
                            }}
                            className="rounded-full border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5 text-xs text-muted transition hover:border-[var(--line-2)] hover:text-paper"
                          >
                            + {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {loading && (
                  <div className="w-full max-w-[640px] animate-pulse space-y-4 self-start rounded-[14px] bg-white px-16 py-14 sheet-shadow">
                    <div className="h-3 w-28 rounded bg-line-paper" />
                    <div className="h-9 w-2/3 rounded bg-line-paper" />
                    <div className="mt-10 h-4 w-1/3 rounded bg-line-paper" />
                    <div className="h-3 w-full rounded bg-line-paper" />
                    <div className="h-3 w-11/12 rounded bg-line-paper" />
                    <div className="h-3 w-3/4 rounded bg-line-paper" />
                  </div>
                )}

                {doc && !loading && !questions && (
                  <div className="animate-settle w-full self-start">
                    <PagePreview signature={`${styleVariant}|${focus}`}>
                      <DocumentSheet
                        doc={doc}
                        styleVariant={styleVariant}
                        onChange={editCommit}
                      />
                    </PagePreview>
                  </div>
                )}
              </div>
            </section>

            {/* ---- Inspecteur ---- */}
            {!focus && (
              <aside className="card inspector-card">
              <div className="flex flex-shrink-0 items-center justify-between border-b border-[var(--line)] px-[18px] py-3.5">
                <div className="flex items-center gap-2 text-[13px] font-medium">
                  <span className="grid h-[18px] w-[18px] place-items-center rounded-[5px] bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-[10px] font-bold text-white">
                    i
                  </span>
                  Inspecteur
                </div>
              </div>

              <div className="thin-scroll flex-1 overflow-y-auto">
                <div className="border-b border-[var(--line)] px-[18px] py-4">
                  <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.12em] text-muted/50">
                    Document
                  </div>
                  {doc ? (
                    <>
                      <InspRow k="Type" v={typeLabel} />
                      <InspRow
                        k="Langue"
                        v={doc.meta.language || 'fr-FR'}
                      />
                      <InspRow
                        k="Sections"
                        v={String(doc.sections.length)}
                      />
                      <InspRow
                        k="Presets actifs"
                        v={String(presetIds.length)}
                      />
                      <InspRow
                        k="Conformité"
                        v={
                          <span className="rounded-full bg-[rgba(93,255,163,0.1)] px-2 py-0.5 text-[10px] font-semibold text-[var(--green)]">
                            JSON ✓
                          </span>
                        }
                      />
                      {doc.meta.createdAt && (
                        <InspRow k="Créé le" v={doc.meta.createdAt} />
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-muted/70">
                      Aucun document. Compose à gauche ou choisis un template.
                    </p>
                  )}
                </div>

                <div className="border-b border-[var(--line)] px-[18px] py-4">
                  <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.12em] text-muted/50">
                    Style de rendu
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {STYLES.map((st) => (
                      <button
                        key={st.id}
                        onClick={() => setStyleVariant(st.id)}
                        disabled={!doc}
                        className={`rounded-[10px] px-3 py-2 text-left text-xs transition disabled:opacity-40 ${
                          styleVariant === st.id
                            ? 'bg-gradient-to-br from-[rgba(124,92,255,0.3)] to-[rgba(34,211,238,0.2)] text-paper'
                            : 'text-muted hover:bg-[var(--panel)] hover:text-paper'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-b border-[var(--line)] px-[18px] py-4">
                  <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.12em] text-muted/50">
                    ↪ Assistant
                  </div>
                  <div className="mb-2.5 rounded-xl border border-[rgba(124,92,255,0.2)] bg-gradient-to-br from-[rgba(124,92,255,0.1)] to-[rgba(34,211,238,0.06)] px-3.5 py-3 text-xs leading-relaxed text-paper">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--aurora-b)]">
                      <span className="grid h-3.5 w-3.5 place-items-center rounded bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-[8px] text-white">
                        N
                      </span>
                      Noqta
                    </div>
                    {doc
                      ? 'Demande une retouche en langage naturel : « ajoute une clause de pénalité », « ton plus formel »…'
                      : 'Génère ou importe un document, puis je le retouche à la demande.'}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={instruction}
                      onChange={(e) => setInstruction(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && refine()}
                      disabled={!doc || refining}
                      placeholder="Demande une retouche…"
                      className="flex-1 rounded-[10px] border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-xs text-paper outline-none transition placeholder:text-muted/40 focus:border-[var(--aurora-a)] focus:bg-[var(--panel-2)] disabled:opacity-50"
                    />
                    <button
                      onClick={refine}
                      disabled={!doc || refining || instruction.trim().length < 3}
                      className="grid w-10 place-items-center rounded-[10px] bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-sm font-semibold text-white transition disabled:opacity-40"
                    >
                      {refining ? '…' : '↑'}
                    </button>
                  </div>
                </div>

                <div className="px-[18px] py-4">
                  <div className="flex flex-col gap-1.5">
                    <button
                      onClick={undo}
                      disabled={!canUndo}
                      className="rounded-[10px] px-3 py-2 text-left text-xs text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-30"
                    >
                      ↶ Revenir en arrière
                    </button>
                    <button
                      onClick={redo}
                      disabled={!canRedo}
                      className="rounded-[10px] px-3 py-2 text-left text-xs text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-30"
                    >
                      ↷ Rétablir
                    </button>
                    <button
                      onClick={() => setGallery(true)}
                      className="rounded-[10px] px-3 py-2 text-left text-xs text-muted transition hover:bg-[var(--panel)] hover:text-paper"
                    >
                      ⊞ Templates
                    </button>
                    <button
                      onClick={newDoc}
                      className="rounded-[10px] px-3 py-2 text-left text-xs text-muted transition hover:bg-[var(--panel)] hover:text-paper"
                    >
                      ＋ Nouveau document
                    </button>
                    <button
                      onClick={printDoc}
                      disabled={!doc}
                      className="rounded-[10px] px-3 py-2 text-left text-xs text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-40"
                    >
                      ⎙ Exporter en PDF
                    </button>
                    <button
                      onClick={downloadJson}
                      disabled={!doc}
                      className="rounded-[10px] px-3 py-2 text-left text-xs text-muted transition hover:bg-[var(--panel)] hover:text-paper disabled:opacity-40"
                    >
                      ↓ Exporter le JSON
                    </button>
                  </div>
                </div>
              </div>
              </aside>
            )}
          </div>
        </div>
      </div>

      {/* Overlay glisser-déposer */}
      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(6,8,15,0.8)] backdrop-blur-sm"
          >
            <div className="rounded-3xl border-2 border-dashed border-[var(--aurora-a)] px-16 py-14 text-center">
              <p className="serif grad-text text-3xl">Dépose ton fichier</p>
              <p className="mt-2 text-muted">
                PDF, .txt ou .md — importé fidèlement, sans réécriture
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importFile(f);
        }}
      />

      <TemplateGallery
        open={gallery}
        docType={docType}
        onClose={() => setGallery(false)}
        onPickSkeleton={useSkeleton}
        onPickGenerate={templateGenerate}
      />
    </>
  );
}

function InspRow({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5 text-xs">
      <span className="text-muted">{k}</span>
      <span className="font-medium text-paper">{v}</span>
    </div>
  );
}

// Dimensions d'une page A4 à 96 dpi : 210 × 297 mm.
const A4_W = 794;
const A4_H = 1123;
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 2;
const clampZoom = (z: number) =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

/**
 * Aperçu A4 zoomable.
 *
 * On utilise la propriété CSS `zoom` (et NON `transform: scale`) : `zoom`
 * réserve réellement la place mise à l'échelle dans le flux, donc le
 * conteneur défile correctement et le document n'est JAMAIS coupé en bas.
 *
 * Par défaut : ajusté à la largeur de la colonne → tout le document est
 * visible (on déroule pour le parcourir). L'utilisateur peut ensuite
 * zoomer / dézoomer librement, ou revenir à « Ajuster ».
 */
function PagePreview({
  children,
  signature,
}: {
  children: React.ReactNode;
  signature: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pages, setPages] = useState(1);

  // Zoom « ajusté » = largeur dispo / largeur A4 (jamais > 100 %).
  const computeFit = useCallback(() => {
    const w = wrapRef.current?.clientWidth ?? A4_W;
    return clampZoom(Math.min(1, w / A4_W));
  }, []);

  // Recalcule le zoom ajusté + le nombre de pages au resize / changement.
  useLayoutEffect(() => {
    const recompute = () => {
      if (fit) setZoom(computeFit());
      const h = sheetRef.current?.scrollHeight ?? A4_H;
      setPages(Math.max(1, Math.ceil(h / A4_H)));
    };
    recompute();
    const ro = new ResizeObserver(recompute);
    if (wrapRef.current) ro.observe(wrapRef.current);
    if (sheetRef.current) ro.observe(sheetRef.current);
    window.addEventListener('resize', recompute);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', recompute);
    };
  }, [fit, computeFit, signature]);

  const nudge = (d: number) => {
    setFit(false);
    setZoom((z) => clampZoom(z + d));
  };

  const Btn = ({
    label,
    title,
    onClick,
    active,
  }: {
    label: string;
    title: string;
    onClick: () => void;
    active?: boolean;
  }) => (
    <button
      title={title}
      onClick={onClick}
      className={`grid h-7 min-w-7 place-items-center rounded-md px-2 text-xs transition ${
        active
          ? 'bg-gradient-to-br from-[var(--aurora-a)] to-[var(--aurora-b)] text-white'
          : 'text-muted hover:bg-[var(--panel-2)] hover:text-paper'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div ref={wrapRef} className="w-full">
      {/* Barre de zoom — collée en haut de la zone défilante */}
      <div className="zoom-bar sticky top-0 z-10 mb-3 flex justify-center">
        <div className="flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[rgba(10,13,24,0.85)] p-1 backdrop-blur">
          <Btn label="−" title="Dézoomer" onClick={() => nudge(-0.1)} />
          <button
            title="Ajuster à la largeur"
            onClick={() => setFit(true)}
            className="min-w-[3.5rem] rounded-md px-2 py-1 text-center text-xs font-medium text-paper transition hover:bg-[var(--panel-2)]"
          >
            {Math.round(zoom * 100)}%
          </button>
          <Btn label="+" title="Zoomer" onClick={() => nudge(0.1)} />
          <div className="mx-1 h-4 w-px bg-[var(--line)]" />
          <Btn
            label="⤢ Ajuster"
            title="Tout voir (largeur)"
            onClick={() => setFit(true)}
            active={fit}
          />
          <Btn
            label="100%"
            title="Taille réelle"
            onClick={() => {
              setFit(false);
              setZoom(1);
            }}
            active={!fit && zoom === 1}
          />
        </div>
      </div>

      {/* Défilement horizontal quand on zoome au-delà de la largeur */}
      <div className="zoom-scroll overflow-x-auto pb-4">
        <div
          className="page-zoom relative mx-auto"
          style={{ width: A4_W, zoom }}
        >
          <div ref={sheetRef}>{children}</div>

          {/* Repères de saut de page (format impression A4) */}
          {Array.from({ length: Math.max(0, pages - 1) }).map((_, i) => (
            <div
              key={i}
              aria-hidden
              className="page-guide pointer-events-none absolute left-0 right-0 flex items-center"
              style={{ top: (i + 1) * A4_H }}
            >
              <div className="h-px flex-1 border-t border-dashed border-[#c9ccd6]" />
              <span className="mx-2 select-none rounded bg-[#eef0f5] px-2 py-0.5 font-[family-name:var(--font-mono)] text-[10px] text-[#9aa0ad]">
                page {i + 2}
              </span>
              <div className="h-px flex-1 border-t border-dashed border-[#c9ccd6]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
