import type { ExportReply } from '../app/api.ts';
import { Dialog } from './Dialog.tsx';

interface Props {
  reply: Exclude<ExportReply, { kind: 'cancelled' }>;
  onClose: () => void;
}

export function ExportDialog({ reply, onClose }: Props) {
  const done = reply.kind === 'done';
  return (
    <Dialog title={done ? 'Export finished' : 'Export failed'} onClose={onClose}>
      <p className="path">{done ? `Your list is saved here: ${reply.path}` : reply.reason}</p>
      <div className="actions end">
        <button className="primary" autoFocus onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
