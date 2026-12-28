import { useEffect, useRef, useState } from 'react';
import { Upload } from './icons';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';
import { Spinner } from './ui/spinner';

// File drop (LC32): drag a file in, paste one from the clipboard, or browse.
// Shows the accepted types and the size limit. Type and size are the
// caller's to check: every picked file is handed to `onFiles` as-is.
export function FileDrop({
  onFiles,
  accept,
  typesLabel,
  sizeLabel,
  disabled,
  uploadingName,
  paste = true,
  multiple = true,
  size = 'md',
  className,
}: {
  onFiles: (files: File[]) => void;
  /** `accept` attribute for the hidden input, e.g. "image/png,image/jpeg". */
  accept?: string;
  /** Human list of accepted types, e.g. "PNG, JPG or TXT". */
  typesLabel?: string;
  /** Human size limit, e.g. "10 MB". */
  sizeLabel?: string;
  disabled?: boolean;
  /** Name of the file being uploaded; switches the zone to its busy state. */
  uploadingName?: string | null;
  /** Listen for a pasted file while the zone is on screen. */
  paste?: boolean;
  multiple?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const t = ui.finding.fileDrop;
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const busy = !!uploadingName;
  const off = disabled || busy;

  // Keep the latest callback without re-binding the paste listener.
  const cb = useRef(onFiles);
  cb.current = onFiles;

  useEffect(() => {
    if (!paste || off) return;
    function onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length === 0) return;
      e.preventDefault();
      cb.current(files);
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [paste, off]);

  function take(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  }

  return (
    <div
      onDragOver={(e) => {
        if (off) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (off) return;
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={cn(
        'relative flex flex-col items-center justify-center gap-1 border border-dashed border-input px-3 text-center text-muted-foreground transition-[background-color,border-color,transform] hover:border-foreground/50',
        size === 'sm' ? 'h-24 rounded-xl text-xs' : 'min-h-[240px] rounded-2xl text-[13px]',
        over && 'scale-[1.012] border-foreground bg-foreground/[0.06] text-foreground',
        disabled && 'opacity-60',
        className,
      )}
    >
      {busy ? (
        <>
          <Spinner size={20} label={t.uploading(uploadingName)} />
          <span className="max-w-full truncate text-foreground">{t.uploading(uploadingName)}</span>
        </>
      ) : (
        <>
          <Upload aria-hidden="true" className={cn('h-4 w-4 transition-transform', over && '-translate-y-1.5 scale-125')} />
          <button
            type="button"
            disabled={off}
            onClick={() => inputRef.current?.click()}
            className="min-h-6 rounded-sm font-medium text-foreground underline underline-offset-4 after:absolute after:inset-0 disabled:cursor-not-allowed"
          >
            {paste ? t.promptPaste : t.prompt}
          </button>
          {size === 'md' && typesLabel && sizeLabel && <span className="text-xs">{t.limits(typesLabel, sizeLabel)}</span>}
        </>
      )}
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label={t.inputLabel}
        accept={accept}
        multiple={multiple}
        disabled={off}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
