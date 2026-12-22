// web/lib/parseImport.ts
//
// Structuration DÉTERMINISTE du texte importé en JSON canonique.
// Règle d'or : on ne réécrit RIEN. Le texte reste mot pour mot celui du
// fichier ; on ne fait que détecter titres / listes / paragraphes pour
// permettre l'édition. Aucune IA dans ce chemin.

import type { CanonicalDoc } from '@/lib/docgen';

type Block = CanonicalDoc['sections'][number]['blocks'][number];

const BULLET = /^\s*([-–•*‣◦]|\d+[.)])\s+(.*)$/;
const MD_H = /^(#{1,4})\s+(.*)$/;

function looksLikeHeading(line: string): boolean {
  const t = line.trim();
  if (t.length === 0 || t.length > 70) return false;
  if (/[.!?,;]$/.test(t)) return false;
  if (/^(article|titre|chapitre|section|annexe)\b/i.test(t)) return true;
  if (/:$/.test(t) && t.length < 48) return true;
  const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters.length >= 3 && letters === letters.toUpperCase()) return true;
  // Titre court de 1 à 6 mots, première lettre capitale, sans ponctuation finale
  const words = t.split(/\s+/);
  if (words.length <= 6 && /^[A-ZÀ-Ý0-9]/.test(t) && !/[.]/.test(t))
    return true;
  return false;
}

export function parseToCanonical(
  filename: string,
  rawText: string,
  type: string,
  title: string
): CanonicalDoc {
  const isMd = filename.toLowerCase().endsWith('.md');
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/ /g, ' ').trimEnd());

  const sections: CanonicalDoc['sections'] = [];
  let current: CanonicalDoc['sections'][number] = {
    id: 's0',
    heading: '',
    blocks: [],
  };
  let paraBuf: string[] = [];
  let listBuf: string[] = [];
  let listOrdered = false;

  const flushPara = () => {
    if (paraBuf.length) {
      current.blocks.push({
        type: 'paragraph',
        content: paraBuf.join('\n'),
      } as Block);
      paraBuf = [];
    }
  };
  const flushList = () => {
    if (listBuf.length) {
      current.blocks.push({
        type: 'list',
        ordered: listOrdered,
        items: [...listBuf],
      } as Block);
      listBuf = [];
    }
  };
  const flushBlocks = () => {
    flushPara();
    flushList();
  };
  const pushSection = () => {
    flushBlocks();
    if (current.heading || current.blocks.length) sections.push(current);
  };

  let sidx = 0;
  for (const rawLine of lines) {
    const line = rawLine;
    const trimmed = line.trim();

    if (trimmed === '') {
      flushBlocks();
      continue;
    }

    // Titre Markdown
    const md = isMd ? trimmed.match(MD_H) : null;
    if (md) {
      pushSection();
      sidx += 1;
      current = { id: `s${sidx}`, heading: md[2].trim(), blocks: [] };
      continue;
    }

    // Puce / numérotation
    const b = trimmed.match(BULLET);
    if (b) {
      flushPara();
      const ordered = /\d/.test(b[1]);
      if (listBuf.length && ordered !== listOrdered) flushList();
      listOrdered = ordered;
      listBuf.push(b[2].trim());
      continue;
    }
    flushList();

    // Titre détecté → nouvelle section
    if (looksLikeHeading(trimmed) && (current.blocks.length || paraBuf.length)) {
      pushSection();
      sidx += 1;
      current = {
        id: `s${sidx}`,
        heading: trimmed.replace(/:$/, ''),
        blocks: [],
      };
      continue;
    }
    if (
      looksLikeHeading(trimmed) &&
      !current.heading &&
      !current.blocks.length &&
      !paraBuf.length
    ) {
      current.heading = trimmed.replace(/:$/, '');
      continue;
    }

    // Sinon : ligne de paragraphe (texte conservé verbatim)
    paraBuf.push(trimmed);
  }
  pushSection();

  if (sections.length === 0) {
    sections.push({
      id: 's0',
      heading: '',
      blocks: [{ type: 'paragraph', content: rawText.trim() } as Block],
    });
  }

  return {
    meta: { type, title, language: 'fr', createdAt: new Date().toISOString().slice(0, 10) },
    sections,
  };
}
