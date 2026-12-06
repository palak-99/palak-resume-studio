/**
 * Declarative description of every resume section.
 * The editor, the preview renderer and the ATS scanner all read from this file,
 * so adding a field or a section happens in one place.
 */

export const DEFAULT_SECTION_ORDER = [
  'summary', 'experience', 'internships', 'projects', 'education',
  'skills', 'certifications', 'achievements', 'volunteer', 'languages',
];

const roleFields = [
  { key: 'role', label: 'Job title', placeholder: 'e.g. Operations Analyst', half: true },
  { key: 'org', label: 'Company / organisation', placeholder: 'e.g. Company name', half: true },
  { key: 'location', label: 'Location', placeholder: 'City, Country', half: true },
  { key: 'start', label: 'Start date', placeholder: 'Jan 2021', quarter: true },
  { key: 'end', label: 'End date', placeholder: 'Mar 2023 or Present', quarter: true },
  { key: 'bullets', label: 'Achievements and responsibilities (one per line)', type: 'bullets' },
];

export const SECTIONS = {
  summary: { title: 'Professional Summary', kind: 'text' },

  experience: {
    title: 'Work Experience', kind: 'list', addLabel: 'Add position', fields: roleFields,
    label: (e) => [e.role, e.org].filter(Boolean).join(' · '),
  },
  internships: {
    title: 'Internships', kind: 'list', addLabel: 'Add internship', fields: roleFields,
    label: (e) => [e.role, e.org].filter(Boolean).join(' · '),
  },
  projects: {
    title: 'Projects', kind: 'list', addLabel: 'Add project',
    fields: [
      { key: 'name', label: 'Project name', half: true },
      { key: 'link', label: 'Link (optional)', placeholder: 'github.com/you/project', half: true },
      { key: 'tech', label: 'Technologies / tools used', placeholder: 'Comma separated' },
      { key: 'bullets', label: 'What you did and what resulted (one per line)', type: 'bullets' },
    ],
    label: (e) => e.name,
  },
  education: {
    title: 'Education', kind: 'list', addLabel: 'Add education',
    fields: [
      { key: 'school', label: 'School / university', half: true },
      { key: 'degree', label: 'Degree / qualification', placeholder: 'e.g. B.Com', half: true },
      { key: 'field', label: 'Field of study', half: true },
      { key: 'location', label: 'Location', half: true },
      { key: 'start', label: 'Start', placeholder: '2018', quarter: true },
      { key: 'end', label: 'End / expected', placeholder: '2022', quarter: true },
      { key: 'bullets', label: 'Details: grade, coursework, honours (one per line)', type: 'bullets' },
    ],
    label: (e) => [e.degree, e.school].filter(Boolean).join(' · '),
  },
  skills: {
    title: 'Skills', kind: 'list', addLabel: 'Add skill group',
    fields: [
      { key: 'category', label: 'Group name (optional)', placeholder: 'e.g. Tools', half: true },
      { key: 'items', label: 'Skills, comma separated', placeholder: 'Excel, SQL, Python', half: true },
    ],
    label: (e) => e.category || e.items,
  },
  certifications: {
    title: 'Certifications', kind: 'list', addLabel: 'Add certification',
    fields: [
      { key: 'name', label: 'Certification', half: true },
      { key: 'issuer', label: 'Issued by', half: true },
      { key: 'date', label: 'Date', quarter: true },
    ],
    label: (e) => e.name,
  },
  achievements: {
    title: 'Achievements', kind: 'list', addLabel: 'Add achievement',
    fields: [{ key: 'text', label: 'Achievement', type: 'textarea' }],
    label: (e) => e.text,
  },
  volunteer: {
    title: 'Volunteer Experience', kind: 'list', addLabel: 'Add volunteer role', fields: roleFields,
    label: (e) => [e.role, e.org].filter(Boolean).join(' · '),
  },
  languages: {
    title: 'Languages', kind: 'list', addLabel: 'Add language',
    fields: [
      { key: 'language', label: 'Language', half: true },
      { key: 'level', label: 'Proficiency', placeholder: 'e.g. Fluent', half: true },
    ],
    label: (e) => e.language,
  },
};

export const LIST_SECTION_KEYS = Object.keys(SECTIONS).filter((k) => SECTIONS[k].kind === 'list');

export const LINK_FIELDS = [
  { key: 'label', label: 'Label', placeholder: 'LinkedIn', half: true },
  { key: 'url', label: 'URL', placeholder: 'linkedin.com/in/you', half: true },
];

/** True when every field of an entry is blank. */
export function isEntryEmpty(entry) {
  return Object.entries(entry).every(([key, value]) => key === 'id' || !String(value ?? '').trim());
}
