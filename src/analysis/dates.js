/** Parsing of the free-text dates people type on resumes ("Jan 2020", "03/2021", "2019", "Present"). */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const PRESENT = /^(present|current|now|ongoing|till date|to date|today)$/i;

/**
 * @returns {{ value:number, format:string, present:boolean } | null}
 *   value  = year*12 + month (month defaults to 1) so dates can be compared
 *   format = a label for the style used, so mixed styles can be flagged
 */
export function parseDate(input, now = new Date()) {
  const s = String(input ?? '').trim().replace(/^expected\s+/i, '').replace(/\./g, '');
  if (!s) return null;
  if (PRESENT.test(s)) return { value: now.getFullYear() * 12 + now.getMonth() + 1, format: 'present', present: true };

  let m = s.match(/^([A-Za-z]{3,9})\s+(\d{4})$/);
  if (m) {
    const idx = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (idx >= 0) return { value: Number(m[2]) * 12 + idx + 1, format: m[1].length > 3 ? 'Month YYYY' : 'Mon YYYY', present: false };
  }
  m = s.match(/^(\d{1,2})[/-](\d{4})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return { value: Number(m[2]) * 12 + Number(m[1]), format: 'MM/YYYY', present: false };
  m = s.match(/^(\d{4})[/-](\d{1,2})$/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return { value: Number(m[1]) * 12 + Number(m[2]), format: 'YYYY-MM', present: false };
  m = s.match(/^(\d{4})$/);
  if (m && +m[1] >= 1950 && +m[1] <= now.getFullYear() + 8) return { value: Number(m[1]) * 12 + 1, format: 'YYYY', present: false };
  return null;
}
