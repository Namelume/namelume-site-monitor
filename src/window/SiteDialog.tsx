import type { SyntheticEvent } from 'react';
import { useState } from 'react';
import type { TrackedSite } from '../app/api.ts';
import { Dialog } from './Dialog.tsx';

interface Props {
  /** The website to edit. Leave out to add a new one. */
  entry?: TrackedSite;
  onClose: () => void;
  onSaved: (id: string) => void;
}

export function SiteDialog({ entry, onClose, onSaved }: Props) {
  const [address, setAddress] = useState(entry?.site.host ?? '');
  const [label, setLabel] = useState(entry?.label ?? '');
  const [note, setNote] = useState(entry?.note ?? '');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);

  async function save(event: SyntheticEvent) {
    event.preventDefault();
    setSaving(true);
    const input = { address, label, note };
    try {
      const reply = entry
        ? await window.siteMonitor.editSite(entry.id, input)
        : await window.siteMonitor.addSite(input);
      if (reply.ok) {
        onSaved(reply.id);
        onClose();
        return;
      }
      setProblem(reply.reason);
    } catch {
      setProblem('This could not be saved. Check that the text is not too long.');
    }
    setSaving(false);
  }

  return (
    <Dialog title={entry ? 'Edit website' : 'Add website'} onClose={onClose}>
      <form onSubmit={(event) => void save(event)}>
        <label>
          Domain or web address
          <input
            autoFocus
            value={address}
            placeholder="example.com"
            spellCheck={false}
            aria-invalid={problem !== ''}
            aria-describedby="problem"
            onChange={(event) => setAddress(event.target.value)}
          />
        </label>
        <label>
          Client name (optional)
          <input value={label} maxLength={100} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <label>
          Note (optional)
          <textarea
            rows={3}
            value={note}
            maxLength={1000}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <p id="problem" className="problem" role="alert">
          {problem}
        </p>
        <div className="actions end">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={saving}>
            {entry ? 'Save' : 'Add website'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
