import { createBlankResume, createEntry } from './resume.js';

/**
 * A clearly fictional demo resume so visitors can explore the app immediately.
 * Every name, employer, school and email below is made up (example.com addresses only).
 */
export function createSampleResume() {
  const r = createBlankResume('Sample resume (fictional)');
  r.template = 'professional';
  r.basics = {
    fullName: 'Jordan Rivera',
    headline: 'Operations Analyst',
    email: 'jordan.rivera@example.com',
    phone: '+1 555 010 0199',
    location: 'Austin, TX',
    links: [
      { id: 'l1', label: 'LinkedIn', url: 'linkedin.com/in/jordan-rivera-sample' },
      { id: 'l2', label: 'Portfolio', url: 'example.com/jordan' },
    ],
  };
  r.summary =
    'Operations analyst with four years of experience in logistics reporting and process improvement. ' +
    'Comfortable turning messy spreadsheets into clear dashboards and working with warehouse, finance and customer teams.';

  const add = (key, values) => r.sections[key].push({ ...createEntry(key), ...values });

  add('experience', {
    role: 'Operations Analyst', org: 'Northwind Logistics (fictional)', location: 'Austin, TX',
    start: 'Mar 2022', end: 'Present',
    bullets: [
      'Built weekly delivery-performance reports in Excel and SQL for 6 regional managers',
      'Reduced manual reporting time by automating data pulls with Python scripts',
      'Worked with warehouse leads to document and standardise the returns process',
      'Tracked carrier on-time rates and flagged recurring delays to the transport team',
    ].join('\n'),
  });
  add('experience', {
    role: 'Logistics Coordinator', org: 'Bluebird Freight (fictional)', location: 'Dallas, TX',
    start: 'Jun 2020', end: 'Feb 2022',
    bullets: [
      'Scheduled inbound and outbound shipments across 3 distribution centres',
      'Responsible for resolving customer delivery queries within the agreed service level',
      'Maintained shipment records and reconciled invoices with finance',
    ].join('\n'),
  });
  add('projects', {
    name: 'Delivery Dashboard', link: 'example.com/jordan/dashboard', tech: 'Power BI, SQL, Excel',
    bullets: [
      'Designed a dashboard showing on-time delivery, cost per shipment and exceptions by region',
      'Presented findings to the operations manager to prioritise carrier reviews',
    ].join('\n'),
  });
  add('education', {
    school: 'University of Sampleton (fictional)', degree: 'B.Sc.', field: 'Supply Chain Management',
    location: 'Texas', start: '2016', end: '2020', bullets: 'Dean’s list, 2018 and 2019',
  });
  add('skills', { category: 'Analysis', items: 'Excel, SQL, Power BI, Data cleaning, Reporting' });
  add('skills', { category: 'Tools', items: 'Python, Google Sheets, Jira, SAP' });
  add('skills', { category: 'Working style', items: 'Stakeholder communication, Process documentation' });
  add('certifications', { name: 'Lean Six Sigma Yellow Belt', issuer: 'Sample Institute (fictional)', date: '2021' });
  add('languages', { language: 'English', level: 'Native' });
  add('languages', { language: 'Spanish', level: 'Conversational' });
  return r;
}
