// web/lib/templates.ts
//
// Templates par type de document. Chaque template combine :
//  - style : variante visuelle du rendu (typo / accents / densité)
//  - skeleton : structure canonique pré-remplie (placeholders à compléter)
//
// "Démarrer du squelette" = instantané, sans IA. "Générer dedans" = l'IA
// remplit cette structure à partir de ta description.

import type { CanonicalDoc } from '@/lib/docgen';

export type TemplateStyle = 'classic' | 'modern' | 'compact' | 'creative';

export interface DocTemplate {
  id: string;
  docType: string;
  name: string;
  description: string;
  style: TemplateStyle;
  skeleton: CanonicalDoc;
}

const today = () => new Date().toISOString().slice(0, 10);

function doc(
  type: string,
  title: string,
  sections: CanonicalDoc['sections']
): CanonicalDoc {
  return { meta: { type, title, language: 'fr', createdAt: today() }, sections };
}

export const TEMPLATES: DocTemplate[] = [
  // ---------------- CV ----------------
  {
    id: 'cv-ats',
    docType: 'cv',
    name: 'CV — ATS',
    description: 'Mono-colonne sobre, titres standards, optimisé robots RH.',
    style: 'classic',
    skeleton: doc('cv', 'CV — [Prénom Nom]', [
      {
        id: 'profil',
        heading: 'Profil professionnel',
        blocks: [{ type: 'paragraph', content: '[2–3 lignes de positionnement : métier, années d’expérience, valeur clé.]' }],
      },
      {
        id: 'experience',
        heading: 'Expérience professionnelle',
        blocks: [
          { type: 'key_value', items: [{ key: '[Poste] — [Entreprise]', value: '[mois aaaa – mois aaaa]' }] },
          { type: 'list', ordered: false, items: ['[Réalisation chiffrée]', '[Responsabilité clé]'] },
        ],
      },
      { id: 'formation', heading: 'Formation', blocks: [{ type: 'key_value', items: [{ key: '[Diplôme]', value: '[Établissement, année]' }] }] },
      { id: 'competences', heading: 'Compétences', blocks: [{ type: 'list', ordered: false, items: ['[Compétence]', '[Compétence]', '[Outil]'] }] },
      { id: 'langues', heading: 'Langues', blocks: [{ type: 'key_value', items: [{ key: 'Français', value: 'Natif' }, { key: 'Anglais', value: 'Courant' }] }] },
    ]),
  },
  {
    id: 'cv-moderne',
    docType: 'cv',
    name: 'CV — Moderne',
    description: 'Accents colorés sur les sections, rythme aéré.',
    style: 'modern',
    skeleton: doc('cv', '[Prénom Nom]', [
      { id: 'accroche', heading: 'En bref', blocks: [{ type: 'paragraph', content: '[Phrase d’accroche percutante.]' }] },
      {
        id: 'experience',
        heading: 'Parcours',
        blocks: [
          { type: 'key_value', items: [{ key: '[Poste]', value: '[Entreprise · dates]' }] },
          { type: 'paragraph', content: '[Contexte et impact en 1–2 phrases.]' },
        ],
      },
      { id: 'competences', heading: 'Expertises', blocks: [{ type: 'list', ordered: false, items: ['[Domaine]', '[Domaine]'] }] },
      { id: 'formation', heading: 'Formation', blocks: [{ type: 'key_value', items: [{ key: '[Diplôme]', value: '[Année]' }] }] },
    ]),
  },

  // ---------------- Lettre de motivation ----------------
  {
    id: 'lm-afnor',
    docType: 'lettre_motivation',
    name: 'Lettre de motivation — AFNOR',
    description: 'Coordonnées, objet, formules normés.',
    style: 'classic',
    skeleton: doc('lettre_motivation', 'Lettre de motivation', [
      { id: 'entete', heading: '', blocks: [{ type: 'key_value', items: [{ key: 'Expéditeur', value: '[Prénom Nom, adresse, email, tél.]' }, { key: 'Destinataire', value: '[Société, service, adresse]' }, { key: 'Lieu et date', value: '[Ville], le [date]' }, { key: 'Objet', value: 'Candidature au poste de [intitulé]' }] }] },
      { id: 'corps', heading: '', blocks: [{ type: 'paragraph', content: 'Madame, Monsieur,' }, { type: 'paragraph', content: '[Accroche : pourquoi cette entreprise, ce poste.]' }, { type: 'paragraph', content: '[Vous : compétences et réalisations en lien avec le besoin.]' }, { type: 'paragraph', content: '[Nous : ce que vous apporterez, proposition d’entretien.]' }] },
      { id: 'formule', heading: '', blocks: [{ type: 'paragraph', content: 'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.' }, { type: 'paragraph', content: '[Signature]' }] },
    ]),
  },

  // ---------------- Contrat de prestation ----------------
  {
    id: 'contrat-prestation',
    docType: 'contrat_prestation',
    name: 'Contrat de prestation',
    description: 'Articles standards : objet, prix, durée, PI, résiliation.',
    style: 'classic',
    skeleton: doc('contrat_prestation', 'Contrat de prestation de services', [
      { id: 'parties', heading: 'Entre les parties', blocks: [{ type: 'key_value', items: [{ key: 'Le Prestataire', value: '[Nom, statut, SIRET, adresse]' }, { key: 'Le Client', value: '[Nom, adresse]' }] }] },
      { id: 'objet', heading: 'Article 1 — Objet', blocks: [{ type: 'paragraph', content: '[Description précise de la prestation.]' }] },
      { id: 'duree', heading: 'Article 2 — Durée', blocks: [{ type: 'paragraph', content: '[Date de début, durée, conditions de renouvellement.]' }] },
      { id: 'prix', heading: 'Article 3 — Prix et modalités de paiement', blocks: [{ type: 'paragraph', content: '[Montant, échéancier, pénalités de retard.]' }] },
      { id: 'pi', heading: 'Article 4 — Propriété intellectuelle', blocks: [{ type: 'paragraph', content: '[Cession des droits sur les livrables au paiement intégral.]' }] },
      { id: 'resiliation', heading: 'Article 5 — Résiliation', blocks: [{ type: 'paragraph', content: '[Conditions et préavis de résiliation.]' }] },
      { id: 'signatures', heading: 'Signatures', blocks: [{ type: 'key_value', items: [{ key: 'Le Prestataire', value: 'Fait à …, le …' }, { key: 'Le Client', value: 'Fait à …, le …' }] }] },
    ]),
  },

  // ---------------- Devis ----------------
  {
    id: 'devis-detaille',
    docType: 'devis',
    name: 'Devis détaillé',
    description: 'Lignes, totaux HT/TVA/TTC, conditions.',
    style: 'modern',
    skeleton: doc('devis', 'Devis n° [AAAA-001]', [
      { id: 'emetteur', heading: '', blocks: [{ type: 'key_value', items: [{ key: 'Émetteur', value: '[Nom, SIRET, adresse]' }, { key: 'Client', value: '[Nom, adresse]' }, { key: 'Date', value: '[date]' }, { key: 'Validité', value: '30 jours' }] }] },
      { id: 'prestations', heading: 'Prestations', blocks: [{ type: 'key_value', items: [{ key: '[Prestation 1]', value: '[montant HT]' }, { key: '[Prestation 2]', value: '[montant HT]' }] }] },
      { id: 'totaux', heading: 'Totaux', blocks: [{ type: 'key_value', items: [{ key: 'Total HT', value: '[montant]' }, { key: 'TVA 20 %', value: '[montant]' }, { key: 'Total TTC', value: '[montant]' }] }] },
      { id: 'conditions', heading: 'Conditions', blocks: [{ type: 'paragraph', content: '[Acompte, délais, modalités de règlement.]' }] },
    ]),
  },

  // ---------------- Facture ----------------
  {
    id: 'facture',
    docType: 'facture',
    name: 'Facture',
    description: 'Mentions légales obligatoires + lignes.',
    style: 'classic',
    skeleton: doc('facture', 'Facture n° [AAAA-001]', [
      { id: 'parties', heading: '', blocks: [{ type: 'key_value', items: [{ key: 'Émetteur', value: '[Nom, SIRET, TVA intra]' }, { key: 'Client', value: '[Nom, adresse]' }, { key: "Date d'émission", value: '[date]' }, { key: 'Échéance', value: '[date]' }] }] },
      { id: 'lignes', heading: 'Détail', blocks: [{ type: 'key_value', items: [{ key: '[Désignation]', value: '[montant HT]' }] }] },
      { id: 'totaux', heading: 'Récapitulatif', blocks: [{ type: 'key_value', items: [{ key: 'Total HT', value: '[montant]' }, { key: 'TVA', value: '[montant]' }, { key: 'Net à payer TTC', value: '[montant]' }] }] },
      { id: 'mentions', heading: 'Mentions', blocks: [{ type: 'paragraph', content: 'En cas de retard : pénalités au taux légal + indemnité forfaitaire de 40 €. Pas d’escompte pour paiement anticipé.' }] },
    ]),
  },

  // ---------------- Attestation ----------------
  {
    id: 'attestation',
    docType: 'attestation',
    name: 'Attestation',
    description: 'Attestation sur l’honneur générique.',
    style: 'classic',
    skeleton: doc('attestation', 'Attestation', [
      { id: 'declarant', heading: '', blocks: [{ type: 'paragraph', content: 'Je soussigné(e) [Prénom Nom], demeurant [adresse],' }] },
      { id: 'objet', heading: '', blocks: [{ type: 'paragraph', content: 'atteste sur l’honneur que [objet de l’attestation].' }] },
      { id: 'mention', heading: '', blocks: [{ type: 'paragraph', content: 'Fait pour servir et valoir ce que de droit.' }, { type: 'paragraph', content: 'Fait à [ville], le [date].' }, { type: 'paragraph', content: '[Signature]' }] },
    ]),
  },

  // ---------------- Vierge (tout type) ----------------
  {
    id: 'vierge',
    docType: 'autre',
    name: 'Page vierge',
    description: 'Un titre, une section. Repars de zéro.',
    style: 'classic',
    skeleton: doc('autre', '[Titre du document]', [
      { id: 's1', heading: '[Titre de section]', blocks: [{ type: 'paragraph', content: '[Ton contenu…]' }] },
    ]),
  },
];

export function templatesForType(docType: string): DocTemplate[] {
  // Aucun type choisi → on expose TOUTE la bibliothèque par défaut.
  if (!docType || docType === 'auto') return TEMPLATES;
  const matching = TEMPLATES.filter((t) => t.docType === docType);
  const vierge = TEMPLATES.filter((t) => t.id === 'vierge');
  return [...matching, ...vierge];
}

export const getTemplate = (id: string): DocTemplate | undefined =>
  TEMPLATES.find((t) => t.id === id);
