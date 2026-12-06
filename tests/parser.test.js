import { describe, it, expect } from 'vitest';
import { parseResumeText, detectHeading } from '../src/parsers/parseResumeText.js';
import { linesFromItems } from '../src/parsers/fileExtract.js';

const TEXT = `JORDAN RIVERA
Operations Analyst
Austin, TX | jordan.rivera@example.com | +1 555 010 0199 | linkedin.com/in/jordan-sample

SUMMARY
Operations analyst with four years of experience.

EXPERIENCE
Operations Analyst | Northwind Logistics
Mar 2022 - Present
• Built weekly reports in Excel and SQL
• Automated data pulls with Python

Logistics Coordinator, Bluebird Freight
Jun 2020 - Feb 2022
• Scheduled shipments across 3 centres

EDUCATION
University of Sampleton
B.Sc. Supply Chain Management 2016 - 2020

SKILLS
Analysis: Excel, SQL, Power BI
Tools: Python, Jira

CERTIFICATIONS
Lean Six Sigma Yellow Belt - Sample Institute 2021

LANGUAGES
English (Native), Spanish (Conversational)

HOBBIES
Chess and hiking
`;

describe('resume text parser', () => {
  const { resume, warnings, unplaced } = parseResumeText(TEXT, 'jordan.pdf');
  it('reads contact details', () => {
    expect(resume.basics.fullName).toBe('Jordan Rivera');
    expect(resume.basics.email).toBe('jordan.rivera@example.com');
    expect(resume.basics.phone).toContain('555');
    expect(resume.basics.links[0].label).toBe('LinkedIn');
    expect(resume.basics.location).toBe('Austin, TX');
  });
  it('splits roles with dates and bullets, copying text verbatim', () => {
    const [a, b] = resume.sections.experience;
    expect(resume.sections.experience).toHaveLength(2);
    expect(a.start).toBe('Mar 2022'); expect(a.end).toBe('Present');
    expect(a.role).toBe('Operations Analyst'); expect(a.org).toBe('Northwind Logistics');
    expect(a.bullets.split('\n')).toHaveLength(2);
    expect(b.start).toBe('Jun 2020');
  });
  it('reads education, skills, certifications and languages', () => {
    expect(resume.sections.education[0].school).toBe('University of Sampleton');
    expect(resume.sections.education[0].end).toBe('2020');
    expect(resume.sections.skills.map((s) => s.category)).toEqual(['Analysis', 'Tools']);
    expect(resume.sections.certifications[0].date).toBe('2021');
    expect(resume.sections.languages.map((l) => l.language)).toEqual(['English', 'Spanish']);
  });
  it('asks the user to confirm and reports text it could not place', () => {
    expect(warnings.some((w) => w.level === 'confirm')).toBe(true);
    expect(unplaced.join(' ')).toContain('Chess');
  });
  it('never invents data from nothing', () => {
    const empty = parseResumeText('hello there').resume;
    expect(empty.basics.email).toBe('');
    expect(Object.values(empty.sections).flat()).toHaveLength(0);
  });
  it('recognises heading synonyms', () => {
    expect(detectHeading('Work History:')).toBe('experience');
    expect(detectHeading('Technical Skills')).toBe('skills');
    expect(detectHeading('I led a team of five.')).toBeNull();
  });
});

describe('pdf line grouping', () => {
  it('joins fragments on the same baseline in reading order', () => {
    const items = [
      { str: 'World', transform: [1, 0, 0, 1, 60, 700], width: 30 },
      { str: 'Hello', transform: [1, 0, 0, 1, 10, 700.5], width: 30 },
      { str: 'Second line', transform: [1, 0, 0, 1, 10, 680], width: 60 },
    ];
    expect(linesFromItems(items)).toBe('Hello World\nSecond line');
  });
});
