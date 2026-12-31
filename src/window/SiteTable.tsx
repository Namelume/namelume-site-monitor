import type { AppState, TrackedSite } from '../app/api.ts';
import type { SslResult, Status } from '../engine/types.ts';
import type { Column, Sort } from './view.ts';
import { formatChecked, formatDate, formatDays, formatSeconds, STATUS_WORDS } from './view.ts';

const COLUMNS: [Column, string][] = [
  ['status', 'Status'],
  ['domain', 'Domain'],
  ['label', 'Client'],
  ['expiry', 'Domain ends'],
  ['ssl', 'SSL ends'],
  ['dns', 'DNS'],
  ['web', 'Up / down'],
  ['checked', 'Last checked'],
];

interface Props {
  sites: TrackedSite[];
  busy: AppState['busy'];
  sort: Sort;
  onSort: (sort: Sort) => void;
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}

export function SiteTable({ sites, busy, sort, onSort, selectedId, onSelect }: Props) {
  if (sites.length === 0)
    return <p className="nothing">No website matches this filter or search.</p>;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {COLUMNS.map(([column, name]) => {
              const active = sort.column === column;
              return (
                <th
                  key={column}
                  className={`column-${column}`}
                  aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'}
                >
                  <button
                    onClick={() => onSort({ column, descending: active && !sort.descending })}
                  >
                    {name}
                    <span aria-hidden="true">{active ? (sort.descending ? ' ▼' : ' ▲') : ''}</span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sites.map((entry) => (
            <tr
              key={entry.id}
              className={entry.id === selectedId ? 'selected' : ''}
              onClick={() => onSelect(entry.id)}
            >
              <SiteCells entry={entry} busy={busy[entry.id]} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SiteCells({
  entry,
  busy,
}: {
  entry: TrackedSite;
  busy: 'waiting' | 'checking' | undefined;
}) {
  const { site, label, result } = entry;
  return (
    <>
      <td>
        <StatusMark status={result?.status} />
      </td>
      <td>
        <button className="domain">{site.domain}</button>
      </td>
      <td className="label column-label" title={label}>
        {label}
      </td>
      <td>
        <EndDate {...result?.domainExpiry} />
      </td>
      <td>
        <EndDate {...result?.ssl} problem={sslProblem(result?.ssl)} />
      </td>
      <td>{result && <Word status={result.dns.status} good="OK" bad="Problem" />}</td>
      <td>
        {result && <Word status={result.web.status} good="Up" bad="Down" />}
        {result?.web.up && result.web.responseTimeMs !== undefined && (
          <small>{formatSeconds(result.web.responseTimeMs)}</small>
        )}
      </td>
      <td className="column-checked muted">
        {busy === 'checking'
          ? 'Checking…'
          : busy === 'waiting'
            ? 'Waiting…'
            : result
              ? formatChecked(result.checkedAt, new Date())
              : 'Not yet'}
      </td>
    </>
  );
}

export function StatusMark({ status }: { status: Status | undefined }) {
  return (
    <span className={`status ${status ?? 'none'}`}>
      <span className={`dot ${status ?? 'none'}`} />
      {status ? STATUS_WORDS[status] : 'Not checked yet'}
    </span>
  );
}

function Word({ status, good, bad }: { status: Status; good: string; bad: string }) {
  const word = status === 'green' ? good : status === 'grey' ? 'Not known' : bad;
  return <span className={`word ${status}`}>{word}</span>;
}

/** When the date is not the problem, name the real problem instead of the days left. */
function sslProblem(ssl: SslResult | undefined): string | undefined {
  if (ssl?.matchesDomain === false) return 'Wrong name';
  if (ssl?.trusted === false && ssl.status === 'yellow') return 'Not trusted';
  return undefined;
}

interface EndDateProps {
  expiresAt?: Date;
  daysLeft?: number;
  status?: Status;
  problem?: string | undefined;
}

function EndDate({ expiresAt, daysLeft, status, problem }: EndDateProps) {
  if (!status) return null;
  if (!expiresAt || daysLeft === undefined) {
    return <span className={`word ${status}`}>{status === 'red' ? 'Problem' : 'Not known'}</span>;
  }
  return (
    <>
      <span className={`word ${status}`}>{problem ?? formatDays(daysLeft)}</span>
      <small>{formatDate(expiresAt)}</small>
    </>
  );
}
