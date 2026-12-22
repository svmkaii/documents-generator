'use client';

import { Reorder, useDragControls } from 'motion/react';
import { useLayoutEffect, useRef } from 'react';
import type { CanonicalDoc } from '@/lib/docgen';
import type { TemplateStyle } from '@/lib/templates';

/**
 * Textarea qui s'agrandit toujours à la hauteur exacte de son contenu.
 * Remplace l'ancienne estimation `rows = longueur / 88` qui tronquait
 * visuellement les clauses longues / multi-lignes (texte coupé, invisible).
 */
function AutoTextarea({
  value,
  onChange,
  onKeyDown,
  className,
  placeholder,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  className?: string;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const lastW = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    // Recalcule aussi quand la largeur change (switch de style, resize de
    // colonne) — sinon le retour à la ligne change et le texte se recoupe.
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (w !== lastW.current) {
        lastW.current = w;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={onChange}
      onKeyDown={onKeyDown}
      rows={1}
      placeholder={placeholder}
      className={className}
      style={{ resize: 'none', overflow: 'hidden' }}
    />
  );
}

type Section = CanonicalDoc['sections'][number];
type Block = Section['blocks'][number];

interface Props {
  doc: CanonicalDoc;
  styleVariant: TemplateStyle;
  onChange: (doc: CanonicalDoc) => void;
}

const clone = (d: CanonicalDoc): CanonicalDoc => JSON.parse(JSON.stringify(d));

// ---- Styles visuels par template (feuille blanche, accent aurora) ------
const STYLES: Record<
  TemplateStyle,
  { pad: string; title: string; head: string; section: string; body: string }
> = {
  classic: {
    pad: 'px-[20mm] py-[18mm]',
    title:
      'serif text-center text-[2.4rem] leading-[1.1] tracking-tight',
    head: 'border-b border-line-paper pb-5 mb-9',
    section:
      'text-base font-semibold uppercase tracking-[0.06em] text-ink mb-3',
    body: '',
  },
  modern: {
    pad: 'px-[22mm] py-[16mm]',
    title: 'serif text-[2.7rem] leading-[1.05] tracking-tight',
    head: 'mb-10',
    section:
      'text-[13px] font-bold uppercase tracking-[0.18em] text-accent mb-3 pl-3 border-l-2 border-accent',
    body: '',
  },
  compact: {
    pad: 'px-[16mm] py-[14mm]',
    title: 'serif text-2xl tracking-tight',
    head: 'border-b border-line-paper pb-3 mb-6',
    section: 'text-[0.95rem] font-bold text-ink mb-1.5',
    body: 'text-[13px]',
  },
  creative: {
    pad: 'px-[22mm] py-[18mm]',
    title: 'serif text-[3rem] leading-[1] tracking-tight',
    head: 'mb-10',
    section:
      'text-base font-bold text-ink mb-3 inline-block bg-accent/10 px-3 py-1 rounded',
    body: '',
  },
};

const field =
  'edit-field w-full text-[#333] leading-relaxed px-1.5 -mx-1.5 py-0.5';

export default function DocumentSheet({ doc, styleVariant, onChange }: Props) {
  const s = STYLES[styleVariant] ?? STYLES.classic;

  const setSections = (sections: Section[]) =>
    onChange({ ...clone(doc), sections });

  const patchTitle = (v: string) => {
    const d = clone(doc);
    d.meta.title = v;
    onChange(d);
  };

  return (
    <article
      className={`doc-sheet relative mx-auto rounded-[14px] bg-white text-[#1a1a1a] sheet-shadow ${s.pad} ${s.body}`}
      style={{ width: '210mm', minHeight: '297mm' }}
    >
      <header className={s.head}>
        {styleVariant === 'creative' && (
          <div className="mb-5 h-1.5 w-20 rounded-full bg-accent" />
        )}
        <div className="mb-4 flex gap-3.5 border-b border-[#eee] pb-4 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.14em] text-[#999]">
          <span>{doc.meta.type?.replace(/_/g, ' ') || 'document'}</span>
          <span>{doc.meta.language || 'fr'}</span>
          {doc.meta.createdAt && <span>{doc.meta.createdAt}</span>}
        </div>
        <AutoTextarea
          value={doc.meta.title}
          onChange={(e) => patchTitle(e.target.value)}
          className={`edit-field block w-full ${s.title}`}
        />
      </header>

      <Reorder.Group
        axis="y"
        values={doc.sections}
        onReorder={setSections}
        as="div"
        className="space-y-7"
      >
        {doc.sections.map((section, si) => (
          <SectionItem
            key={section.id ?? si}
            section={section}
            index={si}
            total={doc.sections.length}
            styleClass={s.section}
            onChange={(ns) => {
              const d = clone(doc);
              d.sections[si] = ns;
              onChange(d);
            }}
            onDelete={() => {
              const d = clone(doc);
              d.sections.splice(si, 1);
              onChange(d);
            }}
            onAddBelow={() => {
              const d = clone(doc);
              d.sections.splice(si + 1, 0, {
                id: `s${Date.now()}`,
                heading: 'Nouvelle section',
                blocks: [{ type: 'paragraph', content: '' } as Block],
              });
              onChange(d);
            }}
          />
        ))}
      </Reorder.Group>
    </article>
  );
}

// ---- Une section déplaçable -------------------------------------------
function SectionItem({
  section,
  total,
  styleClass,
  onChange,
  onDelete,
  onAddBelow,
}: {
  section: Section;
  index: number;
  total: number;
  styleClass: string;
  onChange: (s: Section) => void;
  onDelete: () => void;
  onAddBelow: () => void;
}) {
  const controls = useDragControls();
  const ref = useRef<HTMLDivElement>(null);

  const setBlocks = (blocks: Block[]) => onChange({ ...section, blocks });
  const setHeading = (heading: string) => onChange({ ...section, heading });

  return (
    <Reorder.Item
      value={section}
      dragListener={false}
      dragControls={controls}
      as="section"
      className="group relative"
    >
      <div ref={ref} className="relative">
        {/* Poignée + actions de section (au survol) */}
        <div className="absolute -left-11 top-0 flex flex-col gap-1 opacity-0 transition group-hover:opacity-100">
          <button
            onPointerDown={(e) => controls.start(e)}
            title="Glisser pour réordonner"
            className="grip grid h-7 w-7 place-items-center rounded-md bg-paper-2 text-ink-soft hover:text-accent"
          >
            ⠿
          </button>
          <button
            onClick={onAddBelow}
            title="Ajouter une section en dessous"
            className="grid h-7 w-7 place-items-center rounded-md bg-paper-2 text-ink-soft hover:text-accent"
          >
            +
          </button>
          {total > 1 && (
            <button
              onClick={onDelete}
              title="Supprimer la section"
              className="grid h-7 w-7 place-items-center rounded-md bg-paper-2 text-ink-soft hover:text-accent"
            >
              ×
            </button>
          )}
        </div>

        <input
          value={section.heading ?? ''}
          onChange={(e) => setHeading(e.target.value)}
          placeholder="Titre de section (vide = sans titre)"
          className={`edit-field block w-full ${styleClass}`}
        />

        <div className="space-y-3">
          {section.blocks.map((block, bi) => (
            <BlockEditor
              key={bi}
              block={block}
              onChange={(nb) => {
                const nbs = [...section.blocks];
                nbs[bi] = nb;
                setBlocks(nbs);
              }}
              onDelete={() => {
                const nbs = [...section.blocks];
                nbs.splice(bi, 1);
                setBlocks(
                  nbs.length
                    ? nbs
                    : [{ type: 'paragraph', content: '' } as Block]
                );
              }}
              onMove={(dir) => {
                const j = bi + dir;
                if (j < 0 || j >= section.blocks.length) return;
                const nbs = [...section.blocks];
                [nbs[bi], nbs[j]] = [nbs[j], nbs[bi]];
                setBlocks(nbs);
              }}
              onAdd={(kind) => {
                const nb: Block =
                  kind === 'list'
                    ? ({ type: 'list', ordered: false, items: [''] } as Block)
                    : kind === 'kv'
                      ? ({
                          type: 'key_value',
                          items: [{ key: '', value: '' }],
                        } as Block)
                      : ({ type: 'paragraph', content: '' } as Block);
                const nbs = [...section.blocks];
                nbs.splice(bi + 1, 0, nb);
                setBlocks(nbs);
              }}
            />
          ))}
        </div>
      </div>
    </Reorder.Item>
  );
}

// ---- Édition d'un bloc -------------------------------------------------
function BlockEditor({
  block,
  onChange,
  onDelete,
  onMove,
  onAdd,
}: {
  block: Block;
  onChange: (b: Block) => void;
  onDelete: () => void;
  onMove: (dir: -1 | 1) => void;
  onAdd: (kind: 'paragraph' | 'list' | 'kv') => void;
}) {
  const t = (block as { type: string }).type;

  const Toolbar = (
    <div className="absolute -right-10 top-0 flex flex-col gap-1 opacity-0 transition group-hover/b:opacity-100">
      <button onClick={() => onMove(-1)} title="Monter" className="h-6 w-6 rounded bg-paper-2 text-xs text-ink-soft hover:text-accent">↑</button>
      <button onClick={() => onMove(1)} title="Descendre" className="h-6 w-6 rounded bg-paper-2 text-xs text-ink-soft hover:text-accent">↓</button>
      <button onClick={() => onAdd('paragraph')} title="Ajouter un paragraphe" className="h-6 w-6 rounded bg-paper-2 text-xs text-ink-soft hover:text-accent">¶</button>
      <button onClick={() => onAdd('list')} title="Ajouter une liste" className="h-6 w-6 rounded bg-paper-2 text-xs text-ink-soft hover:text-accent">≣</button>
      <button onClick={() => onAdd('kv')} title="Ajouter des champs" className="h-6 w-6 rounded bg-paper-2 text-xs text-ink-soft hover:text-accent">⊟</button>
      <button onClick={onDelete} title="Supprimer le bloc" className="h-6 w-6 rounded bg-paper-2 text-xs text-ink-soft hover:text-accent">×</button>
    </div>
  );

  if (t === 'paragraph') {
    const content = (block as { content: string }).content ?? '';
    return (
      <div className="group/b relative">
        {Toolbar}
        <AutoTextarea
          value={content}
          onChange={(e) =>
            onChange({ type: 'paragraph', content: e.target.value } as Block)
          }
          className={`${field} text-[13.5px]`}
          placeholder="Paragraphe…"
        />
      </div>
    );
  }

  if (t === 'list') {
    const b = block as { ordered?: boolean; items: string[] };
    const items = b.items ?? [];
    return (
      <div className="group/b relative">
        {Toolbar}
        <div className="space-y-1.5">
          {items.map((it, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1.5 select-none text-ink-soft">
                {b.ordered ? `${i + 1}.` : '•'}
              </span>
              <AutoTextarea
                value={it}
                onChange={(e) => {
                  const ni = [...items];
                  ni[i] = e.target.value;
                  onChange({
                    type: 'list',
                    ordered: b.ordered,
                    items: ni,
                  } as Block);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    const ni = [...items];
                    ni.splice(i + 1, 0, '');
                    onChange({
                      type: 'list',
                      ordered: b.ordered,
                      items: ni,
                    } as Block);
                  }
                }}
                className={`${field} text-[13.5px]`}
                placeholder="Élément…"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (t === 'key_value') {
    const b = block as { items: { key: string; value: string }[] };
    const items = b.items ?? [];
    return (
      <div className="group/b relative">
        {Toolbar}
        <dl className="grid grid-cols-[minmax(130px,auto)_1fr] gap-x-6 gap-y-2 text-[13.5px]">
          {items.map((kv, i) => (
            <div key={i} className="contents">
              <input
                value={kv.key}
                onChange={(e) => {
                  const ni = [...items];
                  ni[i] = { ...kv, key: e.target.value };
                  onChange({ type: 'key_value', items: ni } as Block);
                }}
                className={`${field} font-medium text-ink-soft`}
                placeholder="Libellé"
              />
              <AutoTextarea
                value={kv.value}
                onChange={(e) => {
                  const ni = [...items];
                  ni[i] = { ...kv, value: e.target.value };
                  onChange({ type: 'key_value', items: ni } as Block);
                }}
                className={field}
                placeholder="Valeur"
              />
            </div>
          ))}
        </dl>
      </div>
    );
  }

  return (
    <pre className="overflow-x-auto rounded bg-paper-2 p-3 text-xs text-ink-soft">
      {JSON.stringify(block, null, 2)}
    </pre>
  );
}
