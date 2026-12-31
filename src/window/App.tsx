import { useEffect, useState } from 'react';
import type { AppState, ExportReply, ImportReply, TrackedSite } from '../app/api.ts';
import { AboutDialog } from './AboutDialog.tsx';
import { DeleteDialog } from './DeleteDialog.tsx';
import { Details } from './Details.tsx';
import { ExportDialog } from './ExportDialog.tsx';
import { ImportDialog } from './ImportDialog.tsx';
import { SiteDialog } from './SiteDialog.tsx';
import { SiteTable } from './SiteTable.tsx';
import type { Filter, Sort } from './view.ts';
import { countByStatus, filterSites, sortSites } from './view.ts';

const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['red', 'Red'],
  ['yellow', 'Yellow'],
  ['green', 'Green'],
  ['grey', 'Could not check'],
];

type OpenDialog =
  | { kind: 'add' }
  | { kind: 'edit' | 'delete'; entry: TrackedSite }
  | { kind: 'about' }
  | { kind: 'import'; reply: Exclude<ImportReply, { kind: 'cancelled' }> }
  | { kind: 'export'; reply: Exclude<ExportReply, { kind: 'cancelled' }> };

const REFRESH_MS = 10 * 60 * 1000;

export function App() {
  const [state, setState] = useState<AppState>();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>({ column: 'status', descending: false });
  const [selectedId, setSelectedId] = useState<string>();
  const [dialog, setDialog] = useState<OpenDialog>();

  useEffect(() => {
    const stop = window.siteMonitor.onState(setState);
    const refresh = () => void window.siteMonitor.getState().then(setState);
    refresh();
    // "Days left" changes at midnight, even when nothing is checked.
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, []);

  if (!state) return null;

  const { sites, busy, notice } = state;
  const counts = countByStatus(sites);
  const shown = sortSites(filterSites(sites, filter, search), sort);
  const selected = sites.find((entry) => entry.id === selectedId);
  const busyCount = Object.keys(busy).length;
  const close = () => setDialog(undefined);
  const importSites = async () => {
    const reply = await window.siteMonitor.importSites();
    if (reply.kind !== 'cancelled') setDialog({ kind: 'import', reply });
  };
  const exportSites = async () => {
    const reply = await window.siteMonitor.exportSites();
    if (reply.kind !== 'cancelled') setDialog({ kind: 'export', reply });
  };

  return (
    <>
      <header>
        <h1>Namelume Site Monitor</h1>
        <span className="progress" role="status">
          {busyCount > 0 && `Checking: ${busyCount} left`}
        </span>
        <button className="on-dark" onClick={() => setDialog({ kind: 'about' })}>
          About / Help
        </button>
        <button className="on-dark" onClick={() => void importSites()}>
          Import
        </button>
        <button
          className="on-dark"
          disabled={sites.length === 0}
          onClick={() => void exportSites()}
        >
          Export
        </button>
        <button
          className="on-dark"
          disabled={sites.length === 0 || busyCount > 0}
          onClick={() => void window.siteMonitor.checkAll()}
        >
          Check all
        </button>
        <button className="primary" onClick={() => setDialog({ kind: 'add' })}>
          Add website
        </button>
      </header>

      {notice && (
        <div className="notice" role="alert">
          <span>{notice}</span>
          <button onClick={() => void window.siteMonitor.dismissNotice()}>Close</button>
        </div>
      )}

      {sites.length === 0 ? (
        <main className="empty">
          <h2>Add your first website</h2>
          <p>
            The app checks when its domain and SSL certificate end, whether its DNS works, and
            whether it opens.
          </p>
          <button className="primary" onClick={() => setDialog({ kind: 'add' })}>
            Add website
          </button>
        </main>
      ) : (
        <main className={selected ? 'with-details' : ''}>
          <section className="list">
            <div className="toolbar">
              <div className="filters" role="group" aria-label="Show">
                {FILTERS.map(([value, name]) => (
                  <button
                    key={value}
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {value !== 'all' && <span className={`dot ${value}`} />}
                    {name} <b>{counts[value]}</b>
                  </button>
                ))}
              </div>
              <input
                type="search"
                placeholder="Search domain, client or note"
                aria-label="Search domain, client or note"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <SiteTable
              sites={shown}
              busy={busy}
              sort={sort}
              onSort={setSort}
              selectedId={selected?.id}
              onSelect={setSelectedId}
            />
          </section>
          {selected && (
            <Details
              key={selected.id}
              entry={selected}
              busy={busy[selected.id]}
              onClose={() => setSelectedId(undefined)}
              onEdit={() => setDialog({ kind: 'edit', entry: selected })}
              onDelete={() => setDialog({ kind: 'delete', entry: selected })}
            />
          )}
        </main>
      )}

      {dialog?.kind === 'about' && <AboutDialog onClose={close} />}
      {dialog?.kind === 'import' && <ImportDialog reply={dialog.reply} onClose={close} />}
      {dialog?.kind === 'export' && <ExportDialog reply={dialog.reply} onClose={close} />}
      {dialog?.kind === 'add' && <SiteDialog onClose={close} onSaved={setSelectedId} />}
      {dialog?.kind === 'edit' && (
        <SiteDialog entry={dialog.entry} onClose={close} onSaved={setSelectedId} />
      )}
      {dialog?.kind === 'delete' && <DeleteDialog entry={dialog.entry} onClose={close} />}
    </>
  );
}
