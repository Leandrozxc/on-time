import { useEffect } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface RecordActionsProps {
  itemLabel: string;
  isConfirmingDelete: boolean;
  isDeleting: boolean;
  disabled?: boolean;
  onEdit: () => void;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}

export function RecordActions({
  itemLabel,
  isConfirmingDelete,
  isDeleting,
  disabled = false,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: RecordActionsProps) {
  useEffect(() => {
    if (!isConfirmingDelete) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCancelDelete();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isConfirmingDelete, onCancelDelete]);

  if (isConfirmingDelete) {
    return (
      <div className="flex items-center gap-1.5 rounded-lg border border-destructive-border bg-destructive-surface p-1 shrink-0 animate-fade-in">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          className="h-8 px-2.5"
          disabled={isDeleting}
          onClick={onConfirmDelete}
        >
          {isDeleting ? 'Deleting...' : 'Confirm'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 px-2.5"
          disabled={isDeleting}
          onClick={onCancelDelete}
        >
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 shrink-0">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        aria-label={`Edit ${itemLabel}`}
        onClick={onEdit}
      >
        <Pencil className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Edit</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-destructive hover:bg-destructive-surface hover:text-destructive"
        disabled={disabled}
        aria-label={`Delete ${itemLabel}`}
        onClick={onRequestDelete}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Delete</span>
      </Button>
    </div>
  );
}
