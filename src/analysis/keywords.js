/**
 * Keyword extraction from a job description and matching against a resume.
 * Pure functions, no DOM, so they are unit tested.
 *
 * The job description is only ever used as a checklist. Nothing here writes
 * a keyword into the resume.
 */

/** Groups of equivalent spellings. The first entry is the preferred, spelled-out form. */
export const SYNONYM_GROUPS = [
  ['javascript', 'js'], ['typescript', 'ts'], ['kubernetes', 'k8s'], ['postgresql', 'postgres'],
  ['machine learning', 'ml'], ['artificial intelligence', 'ai'], ['node.js', 'nodejs', 'node js'],
  ['react', 'react.js', 'reactjs'], ['amazon web services', 'aws'], ['google cloud platform', 'gcp'],
  ['microsoft azure', 'azure'], ['continuous integration', 'ci/cd', 'ci cd'], ['search engine optimization', 'seo'],
  ['customer relationship management', 'crm'], ['key performance indicators', 'kpis', 'kpi'],
  ['application programming interface', 'api', 'apis'], ['user experience', 'ux'], ['user interface', 'ui'],
  ['human resources', 'hr'], ['microsoft excel', 'excel', 'ms excel'], ['microsoft office', 'ms office'],
  ['structured query language', 'sql'], ['object oriented programming', 'oop'], ['quality assurance', 'qa'],
  ['business intelligence', 'bi'], ['enterprise resource planning', 'erp'], ['electronic health records', 'ehr', 'emr'],
  ['project management', 'project manager'], ['.net', 'dotnet', 'net core', 'asp.net'],
];

const KNOWN_TERMS = [
  // engineering and data
  'python', 'java', 'javascript', 'typescript', 'c++', 'c#', 'go', 'golang', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'scala', 'r',
  'html', 'css', 'react', 'angular', 'vue', 'node.js', 'django', 'flask', 'spring', 'spring boot', '.net', 'graphql', 'rest', 'api',
  'sql', 'nosql', 'postgresql', 'mysql', 'mongodb', 'redis', 'oracle', 'snowflake', 'spark', 'hadoop', 'kafka', 'airflow', 'etl',
  'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'terraform', 'jenkins', 'git', 'github', 'linux', 'ci/cd', 'devops', 'microservices',
  'machine learning', 'deep learning', 'tensorflow', 'pytorch', 'nlp', 'data analysis', 'data science', 'data engineering',
  'tableau', 'power bi', 'excel', 'looker', 'statistics', 'a/b testing', 'selenium', 'junit', 'cypress', 'jira', 'agile', 'scrum', 'kanban',
  'cybersecurity', 'penetration testing', 'siem', 'iam', 'networking', 'tcp/ip', 'vpn',
  'autocad', 'solidworks', 'matlab', 'plc', 'cad', 'six sigma', 'lean', 'manufacturing',
  // business
  'project management', 'program management', 'stakeholder management', 'budgeting', 'forecasting', 'financial reporting', 'financial analysis',
  'accounts payable', 'accounts receivable', 'reconciliation', 'gaap', 'quickbooks', 'sap', 'erp', 'payroll', 'auditing', 'compliance', 'risk management',
  'salesforce', 'crm', 'hubspot', 'lead generation', 'account management', 'business development', 'negotiation', 'customer service',
  'customer success', 'supply chain', 'logistics', 'procurement', 'inventory management', 'vendor management', 'operations',
  'seo', 'sem', 'google analytics', 'content marketing', 'social media', 'email marketing', 'copywriting', 'brand management',
  'recruiting', 'talent acquisition', 'onboarding', 'employee relations', 'training', 'human resources',
  'public speaking', 'presentation', 'communication', 'leadership', 'mentoring', 'problem solving', 'cross-functional',
  // healthcare
  'patient care', 'ehr', 'emr', 'epic', 'hipaa', 'cpr', 'bls', 'acls', 'medication administration', 'clinical documentation', 'triage', 'telehealth',
  'medical coding', 'icd-10', 'phlebotomy', 'infection control',
];

const STOPWORDS = new Set(`a an the and or but if then else of to in on at by for with from as is are was were be been being this that these those it its
we you your our their they he she i me my not no nor so than too very can will would should could may might must shall do does did done have has had
about above across after again against all also among any around because before below between both during each either every few further here how into just
more most much other out over own same some such there through under until up upon use used using via what when where which while who whom why within without
etc per etc. get got make made including include includes plus well`.split(/\s+/));

const GENERIC = new Set(`experience experienced team teams work working works ability able role job position candidate candidates strong skills skill years year
looking join company responsibilities responsibility requirements requirement qualifications qualification preferred required plus bonus nice have proven
demonstrated excellent good great high level knowledge understanding familiarity proficiency proficient opportunity environment industry business
related relevant minimum degree equivalent etc ensure support provide providing develop developing new help helping part full time hours days week
benefits salary apply application equal employer employment people person individual individuals across within including will seeking hire hiring day
looking duties essential key main primary responsible manage managing build building create creating drive driving`.split(/\s+/));

/** Normalise text to lowercase tokens joined by single spaces (keeps c++, c#, node.js, ci/cd). */
export function normalizeText(text) {
  const prepared = String(text ?? '').toLowerCase().replace(/\.net\b/g, ' dotnet ').replace(/[’']s\b/g, '');
  const tokens = prepared.match(/[a-z0-9]+(?:[.\-/][a-z0-9]+)*(?:\+\+|#|\+)?/g) ?? [];
  return tokens.map(stemToken).join(' ');
}

/** Very light plural folding so "pipelines" matches "pipeline". Applied to both sides. */
function stemToken(token) {
  if (token.length > 4 && token.endsWith('ies')) return token.slice(0, -3) + 'y';
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss') && !token.endsWith('us')) return token.slice(0, -1);
  return token;
}

const padded = (normalized) => ` ${normalized} `;

function variantsOf(term) {
  const lower = term.toLowerCase();
  const group = SYNONYM_GROUPS.find((g) => g.includes(lower));
  return [...new Set(group ?? [lower])];
}

export function containsTerm(normalizedText, term) {
  const hay = padded(normalizedText);
  return variantsOf(term).some((v) => {
    const needle = normalizeText(v === '.net' ? 'dotnet' : v);
    return needle && hay.includes(` ${needle} `);
  });
}

/**
 * Pull the important terms out of a job description.
 * @returns {{term:string, count:number, known:boolean}[]} ranked, max 30
 */
export function extractKeywords(jobDescription, limit = 30) {
  const normalized = normalizeText(jobDescription);
  if (!normalized) return [];
  const hay = padded(normalized);
  const found = new Map();

  const countOf = (needle) => {
    let count = 0;
    let at = hay.indexOf(` ${needle} `);
    while (at !== -1) { count += 1; at = hay.indexOf(` ${needle} `, at + needle.length); }
    return count;
  };

  // 1) curated skill and tool terms
  for (const term of KNOWN_TERMS) {
    const count = countOf(normalizeText(term));
    if (count) found.set(term, { term, count, known: true });
  }
  // fold synonyms: if "js" was seen, report the preferred spelling once
  for (const group of SYNONYM_GROUPS) {
    const hits = group.filter((v) => found.has(v));
    if (hits.length > 1) {
      const total = hits.reduce((n, v) => n + found.get(v).count, 0);
      hits.forEach((v) => found.delete(v));
      found.set(group[0], { term: group[0], count: total, known: true });
    }
  }

  // 2) repeated words and two-word phrases that are not generic filler
  const tokens = normalized.split(' ');
  const usable = (t) => t.length > 2 && !STOPWORDS.has(t) && !GENERIC.has(t) && !/^\d+$/.test(t);
  const covered = new Set([...found.keys()].flatMap((t) => normalizeText(t).split(' ')));
  const unigram = new Map();
  const bigram = new Map();
  tokens.forEach((t, i) => {
    if (!usable(t)) return;
    unigram.set(t, (unigram.get(t) ?? 0) + 1);
    const next = tokens[i + 1];
    if (next && usable(next)) bigram.set(`${t} ${next}`, (bigram.get(`${t} ${next}`) ?? 0) + 1);
  });
  for (const [phrase, count] of bigram) {
    if (count >= 2 && !phrase.split(' ').every((t) => covered.has(t))) found.set(phrase, { term: phrase, count, known: false });
  }
  const inPhrase = (t) => [...found.keys()].some((k) => k.includes(' ') && k.split(' ').includes(t));
  for (const [word, count] of unigram) {
    if (count >= 2 && !covered.has(word) && !inPhrase(word) && !found.has(word)) found.set(word, { term: word, count, known: false });
  }

  return [...found.values()]
    .sort((a, b) => Number(b.known) - Number(a.known) || b.count - a.count || a.term.localeCompare(b.term))
    .slice(0, limit);
}

/**
 * Compare job-description keywords with the resume.
 * `sections` is a map of label -> text so we can report WHERE a keyword is evidenced.
 */
export function matchKeywords(keywords, sections) {
  const normalizedSections = Object.entries(sections).map(([label, text]) => [label, normalizeText(text)]);
  const matched = [];
  const missing = [];
  for (const kw of keywords) {
    const where = normalizedSections.filter(([, text]) => containsTerm(text, kw.term)).map(([label]) => label);
    if (where.length) {
      matched.push({ ...kw, where, skillsOnly: where.every((w) => w === 'Skills') });
    } else {
      missing.push(kw);
    }
  }
  const coverage = keywords.length ? Math.round((matched.length / keywords.length) * 100) : 0;
  return { matched, missing, coverage };
}

/** Lines of the posting that state hard requirements the candidate must judge for themselves. */
export function findRequirementLines(jobDescription) {
  const lines = String(jobDescription ?? '')
    .split(/\r?\n|(?<=[.;])\s+/)
    .map((l) => l.replace(/^\s*[-•*▪●◦·]\s*/, '').trim())
    .filter((l) => l.length > 8 && l.length < 220);
  const pattern = /\b\d{1,2}\s*\+?\s*(?:-\s*\d{1,2}\s*)?years?\b|\b(bachelor|master|phd|doctorate|degree|diploma|b\.?tech|m\.?tech|b\.?sc|m\.?sc|mba)\b|\bcertif(?:ied|ication|icate)s?\b|\blicen[sc]e[ds]?\b|\bclearance\b|\bauthori[sz]ed to work\b|\bsponsorship\b|\bvisa\b|\bregistered nurse\b|\b(?:cpa|pmp|cissp|rn)\b/i;
  return [...new Set(lines.filter((l) => pattern.test(l)))].slice(0, 10);
}
