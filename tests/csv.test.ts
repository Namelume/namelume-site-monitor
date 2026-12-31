import { describe, expect, it } from 'vitest';
import type { TrackedSite } from '../src/app/api.ts';
import { decodeText, parseCsv, readSites, writeSites } from '../src/app/csv.ts';

const cells = (text: string) => parseCsv(text).map((row) => row.cells);
const inputs = (text: string) => readSites(text).map(({ input }) => input);

describe('reading CSV', () => {
  it('handles quotes, separators inside quotes, and empty lines', () => {
    expect(cells('a,"b, ""c""",d\r\n\r\n , ,\ne,f\n')).toEqual([
      ['a', 'b, "c"', 'd'],
      ['e', 'f'],
    ]);
  });

  it('gives the right line number after a line break inside quotes', () => {
    expect(parseCsv('a,"x\r\ny"\r\nb,z').map((row) => row.line)).toEqual([1, 3]);
    expect(cells('a,"x\r\ny"')).toEqual([['a', 'x\r\ny']]);
  });

  it.each([';', '\t'])('understands the separator %j', (separator) => {
    expect(inputs(`domain${separator}label\na.com${separator}One, two`)).toEqual([
      { address: 'a.com', label: 'One, two', note: '' },
    ]);
  });

  it('uses the column names, in any order', () => {
    expect(inputs('Note, Label ,DOMAIN\nn,l,a.com')).toEqual([
      { address: 'a.com', label: 'l', note: 'n' },
    ]);
  });

  it('works without column names', () => {
    expect(inputs('a.com,Client\nb.com')).toEqual([
      { address: 'a.com', label: 'Client', note: '' },
      { address: 'b.com', label: '', note: '' },
    ]);
  });

  it('explains files it cannot use', () => {
    expect(() => readSites('name,phone\nx,1')).toThrow('column with the name "domain"');
    expect(() => readSites('')).toThrow('No websites');
    expect(() => readSites('domain\na.com\n"b.com\nc.com')).toThrow('line 3');
  });

  it("reads Excel's different ways of saving text", () => {
    const text = 'domain,label\na.com,Café';
    expect(decodeText(Buffer.from(`\uFEFF${text}`, 'utf8'))).toBe(text);
    expect(decodeText(Buffer.from(`\uFEFF${text}`, 'utf16le'))).toBe(text);
    expect(decodeText(Buffer.from(text, 'latin1'))).toBe(text);
  });
});

describe('writing CSV', () => {
  const entry = (label: string): TrackedSite => ({
    id: '1',
    site: { domain: 'a.com', host: 'a.com', registeredDomain: 'a.com' },
    label,
    note: '',
  });

  it('starts with the mark that Excel needs for Tamil and other scripts', () => {
    const text = writeSites([entry('மாதிரி')]);
    expect(text.startsWith('\uFEFFdomain,label,note,status')).toBe(true);
    expect(text).toContain('a.com,மாதிரி,,Not checked yet');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)'])('does not let Excel run %s', (label) => {
    expect(writeSites([entry(label)])).toContain(`a.com,'${label},`);
  });
});
