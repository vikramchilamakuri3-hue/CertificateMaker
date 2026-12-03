import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Field, Modal, Textarea } from './index';

/**
 * Confirmation dialog. Pass `requireReason` to collect a mandatory
 * justification (used by certificate revocation).
 */
export default function ConfirmDialog({
  open, onClose, onConfirm, title, description, confirmLabel = 'Confirm',
  danger = false, requireReason = false, reasonLabel = 'Reason', busy = false,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const close = () => {
    setReason('');
    setError('');
    onClose();
  };

  const confirm = async () => {
    if (requireReason && reason.trim().length < 6) {
      setError('Please give a reason of at least 6 characters.');
      return;
    }
    setError('');
    await onConfirm(reason.trim());
    setReason('');
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        {danger && (
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-300">
            <AlertTriangle className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-sm text-muted">{description}</p>
          {requireReason && (
            <Field label={reasonLabel} error={error} required>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Issued with the wrong student name"
                rows={3}
              />
            </Field>
          )}
        </div>
      </div>
    </Modal>
  );
}
