import { useCallback } from 'react';
import { useLocale } from 'next-intl';
import { useProfileTaxonomy } from '@/services/gql/taxonomy';
import { localName, type TaxonomyIndex, type TaxonomyNames } from '@/lib/taxonomyTree';

/**
 * Labels for the fixed sector and skill lists.
 *
 * The CODES are not defined here: user-service owns them (it validates every
 * profile write and every directory filter) and serves them through the
 * `profileTaxonomy` query (see useProfileTaxonomy). This file only translates
 * them, in all 5 locales. A code the backend adds before it gets a label here
 * still renders, humanised ("SUPPLY_CHAIN" → "Supply chain").
 *
 * Values saved before the lists existed are free text: they are shown as
 * written (never matched to a filter).
 */

type Locale = 'en' | 'de' | 'fr' | 'it' | 'nl';
type Labels = Record<string, Record<Locale, string>>;

const SECTOR_LABELS: Labels = {
  ACCOUNTING_FINANCE: { en: 'Accounting & finance', de: 'Rechnungswesen & Finanzen', fr: 'Comptabilité et finance', it: 'Contabilità e finanza', nl: 'Accountancy en financiën' },
  AGRICULTURE_FOOD: { en: 'Agriculture & food', de: 'Landwirtschaft & Lebensmittel', fr: 'Agriculture et alimentation', it: 'Agricoltura e alimentare', nl: 'Landbouw en voeding' },
  ARTS_MEDIA: { en: 'Arts, media & entertainment', de: 'Kunst, Medien & Unterhaltung', fr: 'Arts, médias et divertissement', it: 'Arte, media e intrattenimento', nl: 'Kunst, media en entertainment' },
  BANKING_INSURANCE: { en: 'Banking & insurance', de: 'Banken & Versicherungen', fr: 'Banque et assurance', it: 'Banche e assicurazioni', nl: 'Bankwezen en verzekeringen' },
  CONSTRUCTION_REAL_ESTATE: { en: 'Construction & real estate', de: 'Bau & Immobilien', fr: 'Construction et immobilier', it: 'Edilizia e immobiliare', nl: 'Bouw en vastgoed' },
  CONSULTING: { en: 'Consulting & professional services', de: 'Beratung & freiberufliche Dienstleistungen', fr: 'Conseil et services professionnels', it: 'Consulenza e servizi professionali', nl: 'Advies en zakelijke dienstverlening' },
  EDUCATION_RESEARCH: { en: 'Education & research', de: 'Bildung & Forschung', fr: 'Éducation et recherche', it: 'Istruzione e ricerca', nl: 'Onderwijs en onderzoek' },
  ENERGY_MINING: { en: 'Energy & mining', de: 'Energie & Bergbau', fr: 'Énergie et mines', it: 'Energia e miniere', nl: 'Energie en mijnbouw' },
  ENGINEERING: { en: 'Engineering', de: 'Ingenieurwesen', fr: 'Ingénierie', it: 'Ingegneria', nl: 'Techniek' },
  GOVERNMENT_PUBLIC: { en: 'Government & public sector', de: 'Verwaltung & öffentlicher Sektor', fr: 'Administration et secteur public', it: 'Pubblica amministrazione', nl: 'Overheid en publieke sector' },
  HEALTHCARE: { en: 'Healthcare', de: 'Gesundheitswesen', fr: 'Santé', it: 'Sanità', nl: 'Gezondheidszorg' },
  HOSPITALITY_TOURISM: { en: 'Hospitality & tourism', de: 'Gastgewerbe & Tourismus', fr: 'Hôtellerie et tourisme', it: 'Ospitalità e turismo', nl: 'Horeca en toerisme' },
  OFFICE_ADMINISTRATION: { en: 'Office & administration', de: 'Büro & Verwaltung', fr: 'Secrétariat et administration', it: 'Segreteria e amministrazione', nl: 'Kantoor en administratie' },
  HUMAN_RESOURCES: { en: 'Human resources', de: 'Personalwesen', fr: 'Ressources humaines', it: 'Risorse umane', nl: 'Personeelszaken' },
  INFORMATION_TECHNOLOGY: { en: 'Technology & IT', de: 'Technologie & IT', fr: 'Technologie et informatique', it: 'Tecnologia e IT', nl: 'Technologie en IT' },
  LEGAL: { en: 'Legal', de: 'Recht', fr: 'Juridique', it: 'Legale', nl: 'Juridisch' },
  LOGISTICS_TRANSPORT: { en: 'Logistics & transport', de: 'Logistik & Transport', fr: 'Logistique et transport', it: 'Logistica e trasporti', nl: 'Logistiek en transport' },
  MANUFACTURING: { en: 'Manufacturing', de: 'Produktion & Fertigung', fr: 'Industrie manufacturière', it: 'Manifattura', nl: 'Productie en industrie' },
  MARKETING_SALES: { en: 'Marketing & sales', de: 'Marketing & Vertrieb', fr: 'Marketing et ventes', it: 'Marketing e vendite', nl: 'Marketing en verkoop' },
  NONPROFIT_DEVELOPMENT: { en: 'Non-profit & development', de: 'Gemeinnützige Arbeit & Entwicklung', fr: 'Associatif et développement', it: 'Non profit e cooperazione', nl: 'Non-profit en ontwikkelingssamenwerking' },
  RETAIL_TRADE: { en: 'Retail & trade', de: 'Handel', fr: 'Commerce et distribution', it: 'Commercio e vendita al dettaglio', nl: 'Handel en detailhandel' },
  TELECOMMUNICATIONS: { en: 'Telecommunications', de: 'Telekommunikation', fr: 'Télécommunications', it: 'Telecomunicazioni', nl: 'Telecommunicatie' },
};

const SKILL_LABELS: Labels = {
  ACCOUNTING: { en: 'Accounting', de: 'Buchhaltung', fr: 'Comptabilité', it: 'Contabilità', nl: 'Boekhouding' },
  AUDITING: { en: 'Auditing', de: 'Wirtschaftsprüfung', fr: 'Audit', it: 'Revisione contabile', nl: 'Accountantscontrole' },
  TAX: { en: 'Tax', de: 'Steuern', fr: 'Fiscalité', it: 'Fiscalità', nl: 'Belastingen' },
  FINANCIAL_ANALYSIS: { en: 'Financial analysis', de: 'Finanzanalyse', fr: 'Analyse financière', it: 'Analisi finanziaria', nl: 'Financiële analyse' },
  INVESTMENT: { en: 'Investment', de: 'Investitionen', fr: 'Investissement', it: 'Investimenti', nl: 'Investeringen' },
  FUNDRAISING: { en: 'Fundraising', de: 'Spendenakquise', fr: 'Collecte de fonds', it: 'Raccolta fondi', nl: 'Fondsenwerving' },
  BUSINESS_DEVELOPMENT: { en: 'Business development', de: 'Geschäftsentwicklung', fr: 'Développement commercial', it: 'Sviluppo commerciale', nl: 'Bedrijfsontwikkeling' },
  ENTREPRENEURSHIP: { en: 'Entrepreneurship', de: 'Unternehmertum', fr: 'Entrepreneuriat', it: 'Imprenditorialità', nl: 'Ondernemerschap' },
  STRATEGY: { en: 'Business strategy', de: 'Unternehmensstrategie', fr: "Stratégie d'entreprise", it: 'Strategia aziendale', nl: 'Bedrijfsstrategie' },
  PROJECT_MANAGEMENT: { en: 'Project management', de: 'Projektmanagement', fr: 'Gestion de projet', it: 'Gestione di progetti', nl: 'Projectmanagement' },
  OPERATIONS: { en: 'Operations management', de: 'Betriebsführung', fr: 'Gestion des opérations', it: 'Gestione operativa', nl: 'Operationeel management' },
  SUPPLY_CHAIN: { en: 'Supply chain & logistics', de: 'Lieferkette & Logistik', fr: "Chaîne d'approvisionnement et logistique", it: 'Catena di fornitura e logistica', nl: 'Toeleveringsketen en logistiek' },
  PROCUREMENT: { en: 'Procurement', de: 'Einkauf', fr: 'Achats', it: 'Approvvigionamento', nl: 'Inkoop' },
  IMPORT_EXPORT: { en: 'Import & export', de: 'Import & Export', fr: 'Import-export', it: 'Import-export', nl: 'Import en export' },
  SALES: { en: 'Sales', de: 'Vertrieb', fr: 'Vente', it: 'Vendite', nl: 'Verkoop' },
  MARKETING: { en: 'Marketing', de: 'Marketing', fr: 'Marketing', it: 'Marketing', nl: 'Marketing' },
  DIGITAL_MARKETING: { en: 'Digital marketing', de: 'Digitales Marketing', fr: 'Marketing numérique', it: 'Marketing digitale', nl: 'Digitale marketing' },
  COMMUNICATIONS_PR: { en: 'Communications & PR', de: 'Kommunikation & PR', fr: 'Communication et relations publiques', it: 'Comunicazione e PR', nl: 'Communicatie en pr' },
  CUSTOMER_SERVICE: { en: 'Customer service', de: 'Kundenservice', fr: 'Service client', it: 'Assistenza clienti', nl: 'Klantenservice' },
  HR_RECRUITING: { en: 'HR & recruiting', de: 'Personal & Recruiting', fr: 'RH et recrutement', it: 'Risorse umane e selezione', nl: 'HR en werving' },
  TEACHING_TRAINING: { en: 'Teaching & training', de: 'Lehre & Schulung', fr: 'Enseignement et formation', it: 'Insegnamento e formazione', nl: 'Lesgeven en training' },
  MENTORING_COACHING: { en: 'Mentoring & coaching', de: 'Mentoring & Coaching', fr: 'Mentorat et coaching', it: 'Mentoring e coaching', nl: 'Mentoring en coaching' },
  RESEARCH: { en: 'Research', de: 'Forschung', fr: 'Recherche', it: 'Ricerca', nl: 'Onderzoek' },
  DATA_ANALYSIS: { en: 'Data analysis', de: 'Datenanalyse', fr: 'Analyse de données', it: 'Analisi dei dati', nl: 'Data-analyse' },
  DATA_SCIENCE_AI: { en: 'Data science & AI', de: 'Data Science & KI', fr: 'Science des données et IA', it: 'Data science e IA', nl: 'Datawetenschap en AI' },
  SOFTWARE_DEVELOPMENT: { en: 'Software development', de: 'Softwareentwicklung', fr: 'Développement logiciel', it: 'Sviluppo software', nl: 'Softwareontwikkeling' },
  WEB_MOBILE_DEVELOPMENT: { en: 'Web & mobile development', de: 'Web- & App-Entwicklung', fr: 'Développement web et mobile', it: 'Sviluppo web e mobile', nl: 'Web- en app-ontwikkeling' },
  CLOUD_DEVOPS: { en: 'Cloud & DevOps', de: 'Cloud & DevOps', fr: 'Cloud et DevOps', it: 'Cloud e DevOps', nl: 'Cloud en DevOps' },
  CYBERSECURITY: { en: 'Cybersecurity', de: 'Cybersicherheit', fr: 'Cybersécurité', it: 'Sicurezza informatica', nl: 'Cyberbeveiliging' },
  IT_SUPPORT: { en: 'IT support', de: 'IT-Support', fr: 'Support informatique', it: 'Assistenza informatica', nl: 'IT-ondersteuning' },
  PRODUCT_MANAGEMENT: { en: 'Product management', de: 'Produktmanagement', fr: 'Gestion de produit', it: 'Gestione del prodotto', nl: 'Productmanagement' },
  UX_UI_DESIGN: { en: 'UX/UI design', de: 'UX/UI-Design', fr: 'Design UX/UI', it: 'Design UX/UI', nl: 'UX/UI-ontwerp' },
  GRAPHIC_DESIGN: { en: 'Graphic design', de: 'Grafikdesign', fr: 'Design graphique', it: 'Progettazione grafica', nl: 'Grafisch ontwerp' },
  WRITING_EDITING: { en: 'Writing & editing', de: 'Schreiben & Lektorat', fr: 'Rédaction et révision', it: 'Scrittura e redazione', nl: 'Schrijven en redactie' },
  TRANSLATION: { en: 'Translation & interpreting', de: 'Übersetzen & Dolmetschen', fr: 'Traduction et interprétariat', it: 'Traduzione e interpretariato', nl: 'Vertalen en tolken' },
  PHOTO_VIDEO: { en: 'Photography & video', de: 'Fotografie & Video', fr: 'Photo et vidéo', it: 'Fotografia e video', nl: 'Fotografie en video' },
  LEGAL_ADVICE: { en: 'Legal advice', de: 'Rechtsberatung', fr: 'Conseil juridique', it: 'Consulenza legale', nl: 'Juridisch advies' },
  COMPLIANCE_RISK: { en: 'Compliance & risk', de: 'Compliance & Risikomanagement', fr: 'Conformité et gestion des risques', it: 'Conformità e gestione del rischio', nl: 'Compliance en risicobeheer' },
  REAL_ESTATE: { en: 'Real estate', de: 'Immobilien', fr: 'Immobilier', it: 'Immobiliare', nl: 'Vastgoed' },
  CONSTRUCTION: { en: 'Construction', de: 'Bauwesen', fr: 'Construction', it: 'Edilizia', nl: 'Bouw' },
  CIVIL_ENGINEERING: { en: 'Civil engineering', de: 'Bauingenieurwesen', fr: 'Génie civil', it: 'Ingegneria civile', nl: 'Civiele techniek' },
  ELECTRICAL_ENGINEERING: { en: 'Electrical engineering', de: 'Elektrotechnik', fr: 'Génie électrique', it: 'Ingegneria elettrica', nl: 'Elektrotechniek' },
  MECHANICAL_ENGINEERING: { en: 'Mechanical engineering', de: 'Maschinenbau', fr: 'Génie mécanique', it: 'Ingegneria meccanica', nl: 'Werktuigbouwkunde' },
  AGRIBUSINESS: { en: 'Agribusiness & farming', de: 'Agrarwirtschaft & Ackerbau', fr: 'Agro-industrie et agriculture', it: 'Agroindustria e agricoltura', nl: 'Agribusiness en landbouw' },
  MEDICINE_NURSING: { en: 'Medicine & nursing', de: 'Medizin & Pflege', fr: 'Médecine et soins infirmiers', it: 'Medicina e infermieristica', nl: 'Geneeskunde en verpleging' },
  PUBLIC_HEALTH: { en: 'Public health', de: 'Öffentliche Gesundheit', fr: 'Santé publique', it: 'Sanità pubblica', nl: 'Volksgezondheid' },
  PUBLIC_POLICY: { en: 'Public policy', de: 'Politikgestaltung', fr: 'Politiques publiques', it: 'Politiche pubbliche', nl: 'Overheidsbeleid' },
  EVENT_MANAGEMENT: { en: 'Event management', de: 'Eventmanagement', fr: "Gestion d'événements", it: 'Organizzazione di eventi', nl: 'Evenementenorganisatie' },
};

/** Same shape as user-service's CODE_PATTERN. */
const CODE = /^[A-Z][A-Z0-9_]{1,63}$/;

function asLocale(locale: string): Locale {
  return (['en', 'de', 'fr', 'it', 'nl'] as const).includes(locale as Locale) ? (locale as Locale) : 'en';
}

function humanise(code: string): string {
  const words = code.toLowerCase().split('_').filter(Boolean).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * One label for a code, in this order:
 *  0. the server `label` (`profileTaxonomy(locale)`: the person's language, English when untranslated;
 *     since the label-only download this is where nearly every label comes from);
 *  1. the backend name in `locale` (`profileTaxonomy.areas[].names`, an all-languages download);
 *  2. the label table above (the fixed lists that shipped first);
 *  3. the backend English name (a new code that has no translation yet);
 *  4. the humanised code ("SUPPLY_CHAIN" → "Supply chain");
 *  5. legacy free text, exactly as written.
 */
function label(
  table: Labels,
  names: ReadonlyMap<string, TaxonomyNames> | undefined,
  value: string | null | undefined,
  locale: string,
  served?: ReadonlyMap<string, string>,
): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  const fromServer = served?.get(raw)?.trim();
  if (fromServer) return fromServer;
  const backend = names?.get(raw);
  const own = localName(backend, locale);
  if (own) return own;
  const entry = table[raw];
  if (entry) return entry[asLocale(locale)];
  const en = localName(backend, 'en');
  if (en) return en;
  return CODE.test(raw) ? humanise(raw) : raw;
}

export function sectorLabel(value: string | null | undefined, locale = 'en', index?: TaxonomyIndex): string {
  return label(SECTOR_LABELS, index?.sectorNames, value, locale, index?.sectorLabels);
}

export function skillLabel(value: string | null | undefined, locale = 'en', index?: TaxonomyIndex): string {
  return label(SKILL_LABELS, index?.skillNames, value, locale, index?.skillLabels);
}

/** Area labels have no legacy table: backend name, then humanised code. */
export function areaLabel(value: string | null | undefined, locale = 'en', index?: TaxonomyIndex): string {
  return label({}, index?.areaNames, value, locale, index?.areaLabels);
}

/**
 * Labels in the current locale: the ONE helper every place that shows a sector
 * or skill uses. Display only: submit the code, never the label. The category
 * list is fetched once (cache-first) and shared, so adding this hook to a
 * screen costs no extra request once any screen has loaded it.
 */
export function useTaxonomyLabels() {
  const locale = useLocale();
  const { index } = useProfileTaxonomy();
  const sector = useCallback((value: string | null | undefined) => sectorLabel(value, locale, index), [locale, index]);
  const skill = useCallback((value: string | null | undefined) => skillLabel(value, locale, index), [locale, index]);
  const area = useCallback((value: string | null | undefined) => areaLabel(value, locale, index), [locale, index]);
  return { sector, skill, area, locale, index };
}

/** `{ code, label }` options for a picker, sorted by label in `locale`. */
export function taxonomyOptions(
  codes: readonly string[],
  labelOf: (code: string) => string,
  locale: string,
): { code: string; label: string }[] {
  return codes
    .map((code) => ({ code, label: labelOf(code) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale, { sensitivity: 'base' }));
}
