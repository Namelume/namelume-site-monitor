import type { TrackedSite } from '../app/api.ts';
import { Dialog } from './Dialog.tsx';

export function DeleteDialog({ entry, onClose }: { entry: TrackedSite; onClose: () => void }) {
  return (
    <Dialog title={`Delete ${entry.site.domain}?`} onClose={onClose}>
      <p>
        This removes the website, its client name and its note from your list in this app. The
        website itself is not affected.
      </p>
      <div className="actions end">
        <button autoFocus onClick={onClose}>
          Cancel
        </button>
        <button
          className="danger"
          onClick={() => {
            void window.siteMonitor.deleteSite(entry.id);
            onClose();
          }}
        >
          Delete
        </button>
      </div>
    </Dialog>
  );
}
