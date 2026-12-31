import type { ImportReply } from '../app/api.ts';
import { Dialog } from './Dialog.tsx';

interface Props {
  reply: Exclude<ImportReply, { kind: 'cancelled' }>;
  onClose: () => void;
}

const websites = (count: number) => (count === 1 ? '1 website' : `${count} websites`);

export function ImportDialog({ reply, onClose }: Props) {
  return (
    <Dialog title={reply.kind === 'done' ? 'Import finished' : 'Import failed'} onClose={onClose}>
      {reply.kind === 'failed' ? (
        <p>{reply.reason} Nothing was added.</p>
      ) : (
        <>
          <p>
            <b>{websites(reply.added)} added.</b>{' '}
            {reply.added > 0 && 'The first checks are running now.'}
          </p>
          {reply.skipped.length > 0 && (
            <>
              <h3>
                {reply.skipped.length === 1 ? '1 line' : `${reply.skipped.length} lines`} skipped
              </h3>
              <ul className="skipped">
                {reply.skipped.map(({ line, text, reason }) => (
                  <li key={line}>
                    Line {line}: <b>{text}</b>
                    <br />
                    {reason}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <div className="actions end">
        <button className="primary" autoFocus onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
