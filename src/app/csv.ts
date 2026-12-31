import type { SiteInput, SkippedLine, TrackedSite } from './api.ts';
import { parseSite } from '../engine/domain.ts';

interface Row {
  /** The line in the file where this row starts, as a text editor or Excel shows it. */
  line: number;
  cells: string[];
}

/** A problem the user can understand and fix. */
export class CsvProblem extends Error {}

/** Excel saves CSV files in different ways. Finds out which one this is and turns it into text. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Excel uses a comma or a semicolon, depending on the country set in Windows. */
function findSeparator(text: string): string {
  const firstLine = (/[^\r\n]+/.exec(text)?.[0] ?? '').replace(/"[^"]*"/g, '');
  const count = (separator: string) => firstLine.split(separator).length;
  return [',', ';', '\t'].reduce((best, next) => (count(next) > count(best) ? next : best));
}

export function parseCsv(text: string): Row[] {
  const separator = findSeparator(text);
  const rows: Row[] = [];
  let line = 1;
  let row: Row = { line, cells: [] };
  let cell = '';
  let quotedSince = 0; // The line where an open quotation mark started, or 0.

  const endCell = () => {
    row.cells.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (row.cells.some((value) => value !== '')) rows.push(row);
    row = { line, cells: [] };
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i] ?? '';
    const newLine = char === '\n' || (char === '\r' && text[i + 1] !== '\n');
    if (newLine) line++;
    if (quotedSince) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"'; // Two quotation marks mean one real one.
        i++;
      } else quotedSince = 0;
    } else if (char === '"' && cell.trim() === '') {
      cell = '';
      quotedSince = line;
    } else if (char === separator) endCell();
    else if (newLine) endRow();
    else if (char !== '\r') cell += char;
  }
  if (quotedSince) {
    throw new CsvProblem(`A quotation mark (") on line ${quotedSince} is never closed.`);
  }
  endRow();
  return rows;
}

const FORMULA_START = /^[=+\-@\t\r]/;

/** Reads the websites from a CSV file. The columns can be in any order when they have names. */
export function readSites(text: string): { line: number; input: SiteInput }[] {
  const rows = parseCsv(text);
  const names = rows[0]?.cells.map((cell) => cell.toLowerCase()) ?? [];
  const hasNames = names.includes('domain');
  if (!hasNames && !rows.some(({ cells }) => parseSite(cells[0] ?? '').ok)) {
    throw new CsvProblem('No websites were found. The file needs a column with the name "domain".');
  }
  const place = (name: string, usual: number) => (hasNames ? names.indexOf(name) : usual);
  const [domain, label, note] = [place('domain', 0), place('label', 1), place('note', 2)];
  // Undo the mark that our own export adds in front of texts that look like a formula.
  const value = (cells: string[], index: number) =>
    (cells[index] ?? '').replace(/^'(?=[=+\-@])/, '');
  return rows.slice(hasNames ? 1 : 0).map(({ line, cells }) => ({
    line,
    input: { address: value(cells, domain), label: value(cells, label), note: value(cells, note) },
  }));
}

type Cell = string | number | undefined;

function writeCell(value: Cell): string {
  if (value === undefined) return '';
  if (typeof value === 'number') return String(value);
  // Without this mark, Excel would run a text like "=1+1" as a formula.
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",;\r\n\t]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const two = (n: number) => String(n).padStart(2, '0');
const day = (d: Date | undefined) =>
  d && `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const minute = (d: Date | undefined) =>
  d && `${day(d)} ${two(d.getHours())}:${two(d.getMinutes())}`;

const STATUS = { red: 'Red', yellow: 'Yellow', green: 'Green', grey: 'Could not check' };

const COLUMNS: [string, (entry: TrackedSite) => Cell][] = [
  ['domain', ({ site }) => site.host],
  ['label', ({ label }) => label],
  ['note', ({ note }) => note],
  ['status', ({ result }) => (result ? STATUS[result.status] : 'Not checked yet')],
  ['domain ends', ({ result }) => day(result?.domainExpiry.expiresAt)],
  ['domain days left', ({ result }) => result?.domainExpiry.daysLeft],
  ['registrar', ({ result }) => result?.domainExpiry.registrar],
  ['domain details', ({ result }) => result?.domainExpiry.reason],
  ['ssl ends', ({ result }) => day(result?.ssl.expiresAt)],
  ['ssl days left', ({ result }) => result?.ssl.daysLeft],
  ['ssl issuer', ({ result }) => result?.ssl.issuer],
  ['ssl details', ({ result }) => result?.ssl.reason],
  ['dns details', ({ result }) => result?.dns.reason],
  ['nameservers', ({ result }) => result?.dns.nameservers.join(' ')],
  ['up/down details', ({ result }) => result?.web.reason],
  ['answer code', ({ result }) => result?.web.statusCode],
  ['response time (ms)', ({ result }) => result?.web.responseTimeMs],
  ['last checked', ({ result }) => minute(result?.checkedAt)],
];

/** Writes the list with its latest results. The first character tells Excel that this is Unicode. */
export function writeSites(sites: TrackedSite[]): string {
  const rows = [
    COLUMNS.map(([name]) => name),
    ...sites.map((entry) => COLUMNS.map(([, read]) => writeCell(read(entry)))),
  ];
  return `\uFEFF${rows.map((row) => row.join(',')).join('\r\n')}\r\n`;
}

/** What to show for a skipped line, when the domain itself is missing or very long. */
export const skipped = (line: number, address: string, reason: string): SkippedLine => ({
  line,
  text: address.length > 80 ? `${address.slice(0, 80)}…` : address,
  reason: address === '' ? 'The domain is missing.' : reason,
});
