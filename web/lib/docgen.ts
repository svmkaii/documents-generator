// web/lib/docgen.ts
//
// Logique métier partagée par /api/generate, /api/extract et /api/refine :
// system prompts canoniques + helpers de classification et de génération.

import { generateJson } from '@/lib/llm/adapter';
import { buildPresetInstructions } from '@/lib/presets';

export interface Classification {
  type: string;
  title: string;
  language: string;
  suggested_fields: {
    name: string;
    label: string;
    type: string;
    required: boolean;
  }[];
}

export interface CanonicalDoc {
  meta: { type: string; title: string; language: string; createdAt: string };
  sections: {
    id?: string;
    heading?: string;
    blocks: Record<string, unknown>[];
  }[];
}

export const CLASSIFIER_SYSTEM = `Tu es un classifieur de documents administratifs et professionnels français.
Étant donné une description ou un texte extrait d'un fichier, tu identifies le type de document et la structure adaptée.

Types reconnus (non exhaustif) :
- contrat_freelance, contrat_travail, contrat_location, contrat_prestation
- devis, facture, bon_de_commande
- cv, lettre_motivation, lettre_demission, lettre_recommandation
- arret_maladie, attestation, certificat, convocation
- conditions_generales, mentions_legales, politique_confidentialite
- compte_rendu, note_de_service, fiche_de_poste
- autre (avec title explicite)

Tu réponds STRICTEMENT en JSON, schéma :
{
  "type": "<id du type>",
  "title": "<titre suggéré>",
  "language": "fr",
  "suggested_fields": [
    { "name": "<id>", "label": "<libellé>", "type": "text|textarea|date|number|email|select", "required": true|false }
  ]
}`;

const CANONICAL_SCHEMA = `Schéma JSON canonique :
{
  "meta": { "type": "...", "title": "...", "language": "fr", "createdAt": "YYYY-MM-DD" },
  "sections": [
    { "id": "<slug>", "heading": "<titre de section>", "blocks": [
      { "type": "paragraph", "content": "..." } |
      { "type": "list", "ordered": false, "items": ["...", "..."] } |
      { "type": "key_value", "items": [{ "key": "...", "value": "..." }] }
    ]}
  ]
}`;

/**
 * Préréglage juridique universel — appliqué à TOUTE génération, quel que
 * soit l'utilisateur. C'est le « cerveau légal » par défaut de l'app.
 */
export const LEGAL_CORE = `RÔLE : tu es un juriste-rédacteur français senior. Tu produis des documents
prêts à l'emploi, juridiquement rigoureux et complets, sans jargon inutile.

DROIT APPLICABLE : droit français par défaut (Code civil, Code du travail,
Code de commerce, CGI, RGPD / loi Informatique et Libertés), sauf si
l'utilisateur indique explicitement une autre juridiction.

EXIGENCES DE FOND (selon le type de document) :
- Contrats : identification complète et exacte des parties (nom/dénomination,
  forme juridique, capital, SIREN/SIRET, siège, représentant légal), objet
  précis, prix et modalités de paiement, durée et conditions de
  renonciation/résiliation, obligations réciproques, responsabilité,
  force majeure, confidentialité si pertinent, propriété intellectuelle si
  livrables, protection des données (RGPD) si données personnelles, loi
  applicable et juridiction compétente, date et lieu, blocs de signature.
- Contrat de travail : mentions du Code du travail (poste, qualification,
  rémunération, durée du travail, lieu, période d'essai conforme, convention
  collective applicable).
- Devis / factures : mentions légales obligatoires (numéro, date, identité et
  SIREN/SIRET de l'émetteur et du client, désignation détaillée, prix
  unitaire/quantité, total HT, taux et montant de TVA, total TTC, conditions
  et délai de paiement, pénalités de retard et indemnité forfaitaire de
  recouvrement de 40 €, date de validité pour un devis). Si micro-entreprise
  en franchise : « TVA non applicable, article 293 B du CGI » et pas de TVA.
- Lettres : mise en forme épistolaire (expéditeur, destinataire, lieu et date,
  objet, formule d'appel et de politesse) ; préavis légal correct pour une
  démission.
- CV : aucune mention discriminatoire ou sensible non nécessaire.

RÈGLES DE SÛRETÉ (impératives) :
- N'invente JAMAIS un numéro d'article, une référence légale, un montant, une
  date, une identité ou une donnée non fournie.
- Pour toute information manquante mais nécessaire, insère un champ à compléter
  bien visible : [À COMPLÉTER : description] (jamais une valeur inventée).
- Pour toute affirmation juridique dont tu n'es pas certain, marque
  [À VÉRIFIER : précision] plutôt que d'affirmer.
- Termine tout document à portée juridique par une courte section discrète
  « Mentions » rappelant qu'il s'agit d'un modèle généré et qu'une relecture
  par un professionnel est conseillée pour les enjeux importants.
- Exploite à fond toutes les informations fournies (description + réponses au
  questionnaire) pour viser un document le plus complet et exact possible.`;

export const GENERATOR_SYSTEM = `${LEGAL_CORE}

FORMAT DE SORTIE : tu réponds UNIQUEMENT en JSON canonique, sans préambule.
${CANONICAL_SCHEMA}
Le document doit être COMPLET et autoporteur : développe chaque clause
intégralement (pas de "…" ni de résumé), ordonne logiquement les sections.`;

export const REMIX_SYSTEM = `Tu es un expert qui restructure un document existant.
On te donne le TEXTE BRUT extrait d'un fichier (PDF, etc.). Tu dois en restituer fidèlement le contenu sous forme de JSON canonique, sans rien inventer ni supprimer d'information importante. Corrige seulement la mise en forme et la structure.
${CANONICAL_SCHEMA}`;

export const REFINE_SYSTEM = `Tu es un éditeur de documents. On te donne un document au format JSON canonique et une instruction de modification.
Tu renvoies le document COMPLET modifié, dans le même schéma JSON canonique, en appliquant l'instruction et en conservant tout le reste intact.
${CANONICAL_SCHEMA}`;

/** Classifie une entrée texte (description Mode A ou texte extrait Mode B). */
export async function classify(
  input: string,
  inputFiles?: Record<string, string>
): Promise<Classification> {
  return generateJson<Classification>({
    systemPrompt: CLASSIFIER_SYSTEM,
    prompt: input,
    model: 'haiku',
    inputFiles,
  });
}

/** Une question de clarification posée à l'utilisateur avant génération. */
export interface ClarifyQuestion {
  id: string;
  /** Question affichée. */
  label: string;
  /** Aide / exemple court. */
  help?: string;
  type: 'text' | 'textarea' | 'date' | 'number' | 'select';
  /** Options si type = select. */
  options?: string[];
  required: boolean;
}

export const CLARIFY_SYSTEM = `${LEGAL_CORE}

MISSION : avant de rédiger, tu identifies UNIQUEMENT les informations
manquantes réellement indispensables pour produire ce document de manière
juridiquement complète et exacte. Tu NE rédiges pas le document ici.

RÈGLES :
- Ne pose une question QUE si la réponse manque dans la description ET change
  le contenu/la validité du document (ex. forme juridique, identité des
  parties, montants, dates, durée, régime de TVA, juridiction…).
- Si une info est déjà donnée ou raisonnablement déductible, ne la redemande pas.
- Maximum 6 questions, classées de la plus à la moins importante.
- Questions courtes, en français, compréhensibles par un non-juriste, avec une
  aide/exemple. Propose des options (select) quand le choix est fermé.
- Si aucune information critique ne manque, renvoie EXACTEMENT {"questions":[]}.

SORTIE — IMPÉRATIF ABSOLU :
- Ta réponse est UNIQUEMENT un objet JSON, rien avant, rien après, aucun
  markdown, aucune phrase d'introduction.
- Ne pose JAMAIS de question en texte libre / conversationnel. TOUTE question
  destinée à l'utilisateur doit être un élément du tableau "questions".
- Même si la demande est vague ou ambiguë : ne réponds pas en prose — traduis
  ton besoin de précision en entrées du tableau "questions".
- Schéma exact :
{"questions":[{"id":"slug","label":"question","help":"exemple court","type":"text|textarea|date|number|select","options":["..."],"required":true}]}
- Exemple si rien ne manque : {"questions":[]}`;

/**
 * Analyse une demande et renvoie les questions à poser à l'utilisateur
 * (liste vide si rien de critique ne manque).
 */
export async function clarify(opts: {
  description: string;
  docType: string;
  presetIds: string[];
}): Promise<ClarifyQuestion[]> {
  const typeLine =
    opts.docType && opts.docType !== 'auto'
      ? `Type de document imposé : ${opts.docType}\n`
      : '';
  const res = await generateJson<{ questions?: ClarifyQuestion[] }>({
    systemPrompt: CLARIFY_SYSTEM,
    prompt: `${typeLine}Demande de l'utilisateur :
"""
${opts.description}
"""
Liste les questions de clarification nécessaires (ou aucune).`,
    model: 'sonnet',
    timeoutSec: 70,
  });
  const list = Array.isArray(res.questions) ? res.questions : [];
  // Validation/normalisation défensive — on ne fait jamais confiance au LLM.
  return list
    .filter((q) => q && typeof q.label === 'string' && q.label.trim())
    .slice(0, 6)
    .map((q, i) => ({
      id:
        typeof q.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(q.id)
          ? q.id
          : `q${i}`,
      label: String(q.label).slice(0, 240),
      help: typeof q.help === 'string' ? q.help.slice(0, 160) : undefined,
      type: (['text', 'textarea', 'date', 'number', 'select'] as const).includes(
        q.type as never
      )
        ? q.type
        : 'text',
      options: Array.isArray(q.options)
        ? q.options.map((o) => String(o)).slice(0, 12)
        : undefined,
      required: q.required !== false,
    }));
}

/** Génère le JSON canonique à partir d'un prompt + presets actifs. */
export async function generateCanonical(opts: {
  systemBase: string;
  prompt: string;
  presetIds: string[];
  inputFiles?: Record<string, string>;
  /** Budget bridge en secondes (gros docs / refine → plus long). */
  timeoutSec?: number;
}): Promise<CanonicalDoc> {
  return generateJson<CanonicalDoc>({
    systemPrompt: opts.systemBase + buildPresetInstructions(opts.presetIds),
    prompt: opts.prompt,
    model: 'sonnet',
    inputFiles: opts.inputFiles,
    timeoutSec: opts.timeoutSec ?? 170,
  });
}
