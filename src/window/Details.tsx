import type { ReactNode } from 'react';
import type { TrackedSite } from '../app/api.ts';
import type { Status } from '../engine/types.ts';
import { StatusMark } from './SiteTable.tsx';
import { formatChecked, formatDate, formatDays, formatSeconds } from './view.ts';

interface Props {
  entry: TrackedSite;
  busy: 'waiting' | 'checking' | undefined;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function Details({ entry, busy, onClose, onEdit, onDelete }: Props) {
  const { id, site, label, note, result } = entry;
  return (
    <aside aria-label={`Details for ${site.domain}`}>
      <div className="aside-title">
        <h2>{site.host}</h2>
        <button aria-label="Close details" onClick={onClose}>
          ✕
        </button>
      </div>
      {label && <p className="client">{label}</p>}
      {note && <p className="note">{note}</p>}
      <div className="actions">
        <button
          className="primary"
          disabled={busy !== undefined}
          onClick={() => void window.siteMonitor.checkSite(id)}
        >
          {busy ? 'Checking…' : 'Check this site'}
        </button>
        <button onClick={onEdit}>Edit</button>
        <button onClick={onDelete}>Delete</button>
      </div>

      {!result && <p>{busy ? 'The first check is running.' : 'Not checked yet.'}</p>}
      {result && (
        <>
          <Check title="Domain expiry" {...result.domainExpiry}>
            {result.domainExpiry.registeredDomain !== site.domain && (
              <Fact name="Registered name">{result.domainExpiry.registeredDomain}</Fact>
            )}
            <EndFact {...result.domainExpiry} />
            <Fact name="Registered on">
              {result.domainExpiry.createdAt && formatDate(result.domainExpiry.createdAt)}
            </Fact>
            <Fact name="Registrar">{result.domainExpiry.registrar}</Fact>
          </Check>
          <Check title="SSL certificate" {...result.ssl}>
            <EndFact {...result.ssl} />
            <Fact name="Issued by">{result.ssl.issuer}</Fact>
            <Fact name="Covers">{result.ssl.coveredNames?.join(', ')}</Fact>
          </Check>
          <Check title="DNS" {...result.dns}>
            <Fact name="Addresses">{result.dns.addresses.join(', ')}</Fact>
            <Fact name="Nameservers">{result.dns.nameservers.join(', ')}</Fact>
          </Check>
          <Check title="Up / down" {...result.web}>
            <Fact name="Answer code">{result.web.statusCode}</Fact>
            <Fact name="Response time">
              {result.web.responseTimeMs !== undefined && formatSeconds(result.web.responseTimeMs)}
            </Fact>
            <Fact name="Opened address">{result.web.finalUrl}</Fact>
          </Check>
          <p className="muted">Last checked: {formatChecked(result.checkedAt, new Date())}</p>
        </>
      )}
    </aside>
  );
}

function Check(props: { title: string; status: Status; reason: string; children: ReactNode }) {
  return (
    <section className="check">
      <h3>
        {props.title} <StatusMark status={props.status} />
      </h3>
      <p>{props.reason}</p>
      <dl>{props.children}</dl>
    </section>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  if (children === undefined || children === false || children === '') return null;
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function EndFact({ expiresAt, daysLeft }: { expiresAt?: Date; daysLeft?: number }) {
  if (!expiresAt || daysLeft === undefined) return null;
  return (
    <Fact name="Ends on">
      {formatDate(expiresAt)} ({formatDays(daysLeft)})
    </Fact>
  );
}
