// CSV import/export built on PapaParse.
import Papa from 'papaparse';
import { downloadBlob } from './format';

export const STUDENT_COLUMNS = [
  'student_number',
  'full_name',
  'email',
  'phone',
  'department',
  'course',
  'institution',
  'academic_year',
  'enrollment_date',
];

export const SAMPLE_STUDENT_CSV = `student_number,full_name,email,phone,department,course,institution,academic_year,enrollment_date
STU-2026-001,Aarav Sharma,aarav.sharma@example.com,+91 98765 43210,Computer Science,B.Tech Computer Science,Sunrise Institute of Technology,2022-2026,2022-08-01
STU-2026-002,Diya Patel,diya.patel@example.com,+91 91234 56789,Data Science,M.Sc Data Science,Sunrise Institute of Technology,2024-2026,2024-07-15
`;

/** Parse a CSV file into normalised row objects. Throws a friendly Error. */
export function parseCsvFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Please choose a CSV file.'));
    if (!/\.csv$/i.test(file.name)) return reject(new Error('That file is not a .csv file.'));
    if (file.size > 5 * 1024 * 1024) return reject(new Error('CSV is larger than 5 MB. Split it into smaller files.'));

    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, '_'),
      complete: (result) => {
        const rows = (result.data || []).filter((r) =>
          Object.values(r).some((v) => String(v || '').trim() !== '')
        );
        if (!rows.length) {
          return reject(new Error('The file has no data rows.'));
        }
        resolve({ rows, errors: result.errors || [] });
      },
      error: (err) => reject(new Error(err?.message || 'Could not read the CSV file.')),
    });
  });
}

export function toCsv(rows, columns) {
  const header = columns || Object.keys(rows[0] || {});
  return Papa.unparse({ fields: header, data: rows.map((r) => header.map((c) => r[c] ?? '')) });
}

export function downloadCsv(rows, columns, filename) {
  const csv = toCsv(rows, columns);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function downloadSampleCsv() {
  downloadBlob(new Blob([SAMPLE_STUDENT_CSV], { type: 'text/csv;charset=utf-8;' }), 'students-sample.csv');
}
