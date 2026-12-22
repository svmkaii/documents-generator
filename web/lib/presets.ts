// web/lib/presets.ts
//
// Registre de presets. Chaque preset injecte une consigne dans le prompt de
// génération quand il est actif. Un preset est "actionnable" si son champ
// `appliesTo` contient '*' (universel) ou l'id du type de document courant ;
// sinon il est affiché grisé (non actionnable pour ce type).

export interface Preset {
  id: string;
  label: string;
  description: string;
  /** Types de doc concernés, ou '*' pour universel. */
  appliesTo: string[];
  /** Fragment injecté dans le system prompt quand le preset est actif. */
  prompt: string;
}

/** Types de document proposés dans le sélecteur (id ↔ libellé). */
export const DOC_TYPES: { id: string; label: string }[] = [
  { id: 'auto', label: 'Détection automatique' },
  { id: 'cv', label: 'CV' },
  { id: 'lettre_motivation', label: 'Lettre de motivation' },
  { id: 'lettre_demission', label: 'Lettre de démission' },
  { id: 'contrat_freelance', label: 'Contrat freelance' },
  { id: 'contrat_prestation', label: 'Contrat de prestation' },
  { id: 'contrat_travail', label: 'Contrat de travail' },
  { id: 'devis', label: 'Devis' },
  { id: 'facture', label: 'Facture' },
  { id: 'attestation', label: 'Attestation' },
  { id: 'autre', label: 'Autre' },
];

export const PRESETS: Preset[] = [
  // ---------- Universels ----------
  {
    id: 'formal_tone',
    label: 'Ton formel',
    description: 'Registre soutenu, vouvoiement, formulations professionnelles.',
    appliesTo: ['*'],
    prompt:
      'Adopte un ton formel et soutenu, un vocabulaire professionnel et le vouvoiement.',
  },
  {
    id: 'concise',
    label: 'Concis',
    description: 'Phrases courtes, pas de remplissage, droit au but.',
    appliesTo: ['*'],
    prompt:
      'Sois concis : phrases courtes, aucune redondance, supprime le superflu tout en restant complet.',
  },
  {
    id: 'lang_en',
    label: 'En anglais',
    description: 'Génère intégralement le document en anglais.',
    appliesTo: ['*'],
    prompt:
      'Rédige TOUT le document en anglais (headings, contenu, métadonnées title).',
  },

  // ---------- CV ----------
  {
    id: 'ats',
    label: 'Format ATS',
    description:
      'Compatible robots de recrutement : mono-colonne, titres standards, mots-clés.',
    appliesTo: ['cv'],
    prompt: `Optimise le CV pour les ATS (Applicant Tracking Systems) :
- structure strictement mono-colonne, aucune table ni encadré ni colonne ;
- intitulés de sections standards et explicites : "Expérience professionnelle", "Formation", "Compétences", "Langues" ;
- chaque expérience en puces commençant par un verbe d'action, avec résultats chiffrés quand c'est plausible ;
- pas de caractères décoratifs ni d'abréviations exotiques ;
- intègre naturellement les mots-clés métier pertinents pour le poste visé.`,
  },
  {
    id: 'cv_one_page',
    label: 'Une page max',
    description: 'Synthétise pour tenir sur une seule page.',
    appliesTo: ['cv'],
    prompt:
      'Synthétise le contenu pour qu’il tienne sur une seule page : garde l’essentiel, fusionne ou supprime les éléments secondaires.',
  },
  {
    id: 'cv_summary',
    label: 'Accroche en tête',
    description: 'Ajoute un résumé professionnel de 2-3 lignes en ouverture.',
    appliesTo: ['cv'],
    prompt:
      'Ajoute en première section une accroche / résumé professionnel percutant de 2 à 3 lignes positionnant le profil.',
  },

  // ---------- Lettres ----------
  {
    id: 'lm_afnor',
    label: 'Mise en forme AFNOR',
    description: 'Coordonnées, lieu/date, objet, formule de politesse normés.',
    appliesTo: ['lettre_motivation', 'lettre_demission'],
    prompt:
      'Respecte la mise en forme épistolaire AFNOR : bloc expéditeur, bloc destinataire, lieu et date, objet explicite, formule d’appel et formule de politesse conformes.',
  },
  {
    id: 'lm_hook',
    label: 'Accroche percutante',
    description: 'Première phrase qui capte l’attention du recruteur.',
    appliesTo: ['lettre_motivation'],
    prompt:
      'Commence la lettre par une accroche forte et personnalisée (pas de "Je me permets de vous écrire").',
  },

  // ---------- Contrats ----------
  {
    id: 'clause_rgpd',
    label: 'Clause RGPD',
    description: 'Section sur le traitement des données personnelles.',
    appliesTo: ['contrat_freelance', 'contrat_prestation', 'contrat_travail'],
    prompt:
      'Ajoute une section dédiée à la protection des données personnelles conforme au RGPD (finalités, durée, sous-traitance, droits des personnes).',
  },
  {
    id: 'clause_confid',
    label: 'Confidentialité',
    description: 'Clause de confidentialité / non-divulgation.',
    appliesTo: ['contrat_freelance', 'contrat_prestation', 'contrat_travail'],
    prompt:
      'Ajoute une clause de confidentialité couvrant les informations échangées pendant et après la mission.',
  },
  {
    id: 'clause_pi',
    label: 'Cession de droits (PI)',
    description: 'Transfert de propriété intellectuelle des livrables.',
    appliesTo: ['contrat_freelance', 'contrat_prestation'],
    prompt:
      'Ajoute une clause de cession des droits de propriété intellectuelle des livrables au client, à compter du paiement intégral.',
  },
  {
    id: 'droit_fr',
    label: 'Droit français',
    description: 'Clause de loi applicable et juridiction compétente.',
    appliesTo: ['contrat_freelance', 'contrat_prestation', 'contrat_travail'],
    prompt:
      'Ajoute une clause indiquant que le contrat est régi par le droit français et désignant le tribunal compétent en cas de litige.',
  },

  // ---------- Devis / Facture ----------
  {
    id: 'tva_20',
    label: 'TVA 20%',
    description: 'Affiche montants HT, TVA 20% et TTC.',
    appliesTo: ['devis', 'facture'],
    prompt:
      'Détaille les montants en HT, applique une TVA à 20% et affiche le total TTC.',
  },
  {
    id: 'auto_entrepreneur',
    label: 'Auto-entrepreneur',
    description: 'Mention "TVA non applicable, art. 293 B du CGI".',
    appliesTo: ['devis', 'facture'],
    prompt:
      'Ajoute la mention légale "TVA non applicable, article 293 B du CGI" et n’applique aucune TVA.',
  },
  {
    id: 'acompte_30',
    label: 'Acompte 30%',
    description: 'Prévoit un acompte de 30% à la commande.',
    appliesTo: ['devis', 'facture'],
    prompt:
      'Prévois explicitement un acompte de 30% à la commande, le solde étant dû à la livraison.',
  },
];

/** Un preset est actionnable pour ce type s’il est universel ou ciblé dessus. */
export function isPresetActionable(preset: Preset, docType: string): boolean {
  if (preset.appliesTo.includes('*')) return true;
  if (!docType || docType === 'auto') return false;
  return preset.appliesTo.includes(docType);
}

/** Concatène les consignes des presets actifs en un bloc pour le system prompt. */
export function buildPresetInstructions(activeIds: string[]): string {
  const active = PRESETS.filter((p) => activeIds.includes(p.id));
  if (active.length === 0) return '';
  return (
    '\n\nCONTRAINTES SUPPLÉMENTAIRES (presets activés par l’utilisateur) :\n' +
    active.map((p) => `- ${p.label} : ${p.prompt}`).join('\n')
  );
}
