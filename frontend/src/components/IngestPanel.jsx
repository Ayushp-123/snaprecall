import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clipboard,
  CopyCheck,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  StickyNote,
  Upload,
  X,
} from 'lucide-react';
import { ingestFile, ingestQuickNote } from '../api';
import {
  appendFilesToQueue,
  buildClipboardImageFilename,
  CONTEXT_TAGS,
  detectCaptureKind,
  formatBatchSummary,
  formatBytes,
  hasContextTag,
  toggleContextTag,
} from '../utils/format';

const ACCEPTED_EXTENSIONS = '.png,.jpg,.jpeg,.webp,.pdf,.txt,.md';

const STATUS_STYLES = {
  indexing: { label: 'Indexing', cls: 'border-[#E8C4B9] bg-[#FBF1EE] text-[#B84323]', spin: true },
  indexed: { label: 'Indexed', cls: 'border-[#BBD6C7] bg-[#EFF7F2] text-[#1F563E]', check: true },
  duplicate: { label: 'Duplicate', cls: 'border-[#D8B98B] bg-[#FDF7EC] text-[#7A5218]' },
  error: { label: 'Error', cls: 'border-[#E5A999] bg-[#FBF1EE] text-[#8F2D13]' },
  ready: { label: 'Ready', cls: 'border-[#E3DFD5] bg-[#FFFFFF] text-[#857F74]' },
};

function isEditableTarget(target) {
  if (!target || !(target instanceof Element)) return false;
  if (target.isContentEditable) return true;
  return Boolean(
    target.closest('input:not([type="file"]), textarea, select, [contenteditable="true"], [contenteditable=""]')
  );
}

function revokeEntries(entries) {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
  for (const entry of entries || []) {
    if (entry?.previewUrl) URL.revokeObjectURL(entry.previewUrl);
  }
}

function QueueThumbnail({ entry, compact = false }) {
  const kind = detectCaptureKind(entry.file);
  const sizeClass = compact ? 'h-9 w-9' : 'h-14 w-14';
  const iconClass = compact ? 'h-4 w-4' : 'h-5 w-5';

  if (kind === 'image' && entry.previewUrl) {
    return (
      <img
        src={entry.previewUrl}
        alt={entry.file.name}
        className={`${sizeClass} shrink-0 rounded-lg border border-[#E3DFD5] bg-[#EFECE4] object-cover`}
      />
    );
  }
  const Icon = kind === 'pdf' ? FileText : kind === 'image' ? ImageIcon : StickyNote;
  return (
    <div className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#EFECE4] text-[#5C5850]`}>
      <Icon className={iconClass} />
    </div>
  );
}

function StatusBadge({ status }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.ready;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${cfg.cls}`}>
      {cfg.spin && <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />}
      {cfg.check && <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />}
      {cfg.label}
    </span>
  );
}

function DuplicateConflictBox({ record, disabled, onInspectItem, onForceSave, compact = false }) {
  if (!record) return null;
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D8B98B] bg-[#FDF7EC] text-[#4D3818] ${compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <CopyCheck className="h-3.5 w-3.5 shrink-0 text-[#B84323]" />
        <span className="truncate font-mono text-[11px]" title={record.filename}>
          Duplicate: {record.filename}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {onInspectItem && (
          <button
            type="button"
            onClick={() => onInspectItem(record)}
            className="inline-flex h-6 items-center gap-1 rounded-lg border border-[#CFC8B9] bg-[#FFFFFF] px-2 text-[11px] font-medium text-[#1C1B18] transition-colors duration-150 hover:border-[#1C1B18]"
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            Inspect
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={onForceSave}
          className="inline-flex h-6 items-center rounded-lg border border-[#B84323] bg-[#B84323] px-2 text-[11px] font-medium text-white transition-colors duration-150 hover:bg-[#9E371B] disabled:opacity-60"
        >
          Save anyway
        </button>
      </div>
    </div>
  );
}

export default function IngestPanel({
  onIngested,
  onInspectItem,
  title = 'Capture',
  enableGlobalPaste = true,
  onClose = null,
}) {
  const fileInputId = useId();
  const noteTitleId = useId();
  const noteContentId = useId();
  const noteInputId = useId();
  const inputRef = useRef(null);
  const sectionRef = useRef(null);

  const [captureMode, setCaptureMode] = useState('file');
  const [queuedFiles, setQueuedFiles] = useState([]);
  const queuedFilesRef = useRef(queuedFiles);
  queuedFilesRef.current = queuedFiles;

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [note, setNote] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [batchProgress, setBatchProgress] = useState(null);
  const [batchSummary, setBatchSummary] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [noteDuplicateConflict, setNoteDuplicateConflict] = useState(null);
  const [successRecord, setSuccessRecord] = useState(null);

  useEffect(() => () => revokeEntries(queuedFilesRef.current), []);

  function resetFeedback() {
    setErrorMessage('');
    setBatchSummary(null);
    setSuccessRecord(null);
    setNoteDuplicateConflict(null);
  }

  function appendIncomingFiles(fileList, { fromClipboard = false } = {}) {
    const incoming = Array.from(fileList || []).filter(Boolean);
    if (incoming.length === 0) return;
    setQueuedFiles((prev) => appendFilesToQueue(prev, incoming, { fromClipboard }));
    resetFeedback();
  }

  useEffect(() => {
    if (captureMode !== 'file' || !enableGlobalPaste) return undefined;
    function handleWindowPaste(event) {
      if (isSubmitting || !sectionRef.current || sectionRef.current.getClientRects().length === 0) return;
      const activeEl = event.target instanceof Element ? event.target : document.activeElement;
      if (isEditableTarget(activeEl)) return;

      const items = Array.from(event.clipboardData?.items || []);
      const imageBlobs = items
        .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
        .map((i) => i.getAsFile())
        .filter(Boolean);
      const blobs = imageBlobs.length > 0
        ? imageBlobs
        : Array.from(event.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'));
      if (blobs.length === 0) return;

      event.preventDefault();
      const now = new Date();
      appendIncomingFiles(
        blobs.map((b) => new File([b], buildClipboardImageFilename(b.type || 'image/png', now), { type: b.type || 'image/png' })),
        { fromClipboard: true }
      );
    }
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [captureMode, enableGlobalPaste, isSubmitting]);

  function handleModeSwitch(nextMode) {
    if (nextMode === captureMode || isSubmitting) return;
    setCaptureMode(nextMode);
    resetFeedback();
  }

  function removeQueueEntry(entryId) {
    if (isSubmitting) return;
    setQueuedFiles((prev) => {
      revokeEntries(prev.filter((item) => item.id === entryId));
      return prev.filter((item) => item.id !== entryId);
    });
    setErrorMessage('');
    setBatchSummary(null);
  }

  function clearQueue() {
    if (isSubmitting) return;
    revokeEntries(queuedFiles);
    setQueuedFiles([]);
    setErrorMessage('');
    setBatchSummary(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function updateQueueEntry(entryId, patch) {
    setQueuedFiles((prev) => prev.map((item) => (item.id === entryId ? { ...item, ...patch } : item)));
  }

  async function submitFileBatch() {
    const itemsToProcess = queuedFiles.filter((e) => e.status === 'ready' || e.status === 'error');
    if (itemsToProcess.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    resetFeedback();

    let indexedCount = 0;
    let duplicateCount = 0;
    let errorCount = 0;
    let lastCreated = null;
    const succeededIds = new Set();

    try {
      for (let i = 0; i < itemsToProcess.length; i += 1) {
        const entry = itemsToProcess[i];
        setBatchProgress({ current: i + 1, total: itemsToProcess.length });
        updateQueueEntry(entry.id, { status: 'indexing', error: '', duplicateOf: null });
        try {
          const created = await ingestFile(entry.file, note, { force: false });
          indexedCount += 1;
          lastCreated = created;
          succeededIds.add(entry.id);
          updateQueueEntry(entry.id, { status: 'indexed' });
          onIngested?.(created);
        } catch (err) {
          if (err?.status === 409 && err?.duplicateOf) {
            duplicateCount += 1;
            updateQueueEntry(entry.id, { status: 'duplicate', duplicateOf: err.duplicateOf });
          } else {
            errorCount += 1;
            updateQueueEntry(entry.id, { status: 'error', error: err?.message || 'Could not index file.' });
          }
        }
      }

      if (succeededIds.size > 0) {
        setQueuedFiles((prev) => {
          revokeEntries(prev.filter((e) => succeededIds.has(e.id)));
          return prev.filter((e) => !succeededIds.has(e.id));
        });
      }

      if (duplicateCount === 0 && errorCount === 0) {
        setNote('');
        if (itemsToProcess.length === 1 && indexedCount === 1) {
          setSuccessRecord(lastCreated);
        } else {
          setBatchSummary({
            text: formatBatchSummary({ total: itemsToProcess.length, indexed: indexedCount, duplicates: 0, errors: 0 }),
            hasIssues: false,
          });
        }
      } else if (itemsToProcess.length > 1) {
        setBatchSummary({
          text: formatBatchSummary({ total: itemsToProcess.length, indexed: indexedCount, duplicates: duplicateCount, errors: errorCount }),
          hasIssues: true,
        });
      }
    } finally {
      setBatchProgress(null);
      setIsSubmitting(false);
    }
  }

  async function handleForceQueuedItem(entryId) {
    const entry = queuedFiles.find((item) => item.id === entryId);
    if (!entry || isSubmitting) return;

    setIsSubmitting(true);
    setBatchProgress({ current: 1, total: 1 });
    setErrorMessage('');
    updateQueueEntry(entryId, { status: 'indexing', error: '', duplicateOf: null });
    try {
      const created = await ingestFile(entry.file, note, { force: true });
      setQueuedFiles((prev) => {
        revokeEntries(prev.filter((i) => i.id === entryId));
        return prev.filter((i) => i.id !== entryId);
      });
      setSuccessRecord(created);
      onIngested?.(created);
    } catch (err) {
      updateQueueEntry(entryId, { status: 'error', error: err?.message || 'Could not save file.' });
    } finally {
      setBatchProgress(null);
      setIsSubmitting(false);
    }
  }

  async function submitQuickNoteCapture({ force = false } = {}) {
    if (isSubmitting || !noteContent.trim()) return;
    setIsSubmitting(true);
    resetFeedback();
    try {
      const created = await ingestQuickNote({ title: noteTitle, content: noteContent, note }, { force });
      setNoteTitle('');
      setNoteContent('');
      setNote('');
      setSuccessRecord(created);
      onIngested?.(created);
    } catch (err) {
      if (err?.status === 409 && err?.duplicateOf) setNoteDuplicateConflict(err.duplicateOf);
      else setErrorMessage(err?.message || 'Could not save note.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const actionableCount = queuedFiles.filter((e) => e.status === 'ready' || e.status === 'error').length;
  const singleEntry = queuedFiles.length === 1 ? queuedFiles[0] : null;
  const submitDisabled = isSubmitting || (captureMode === 'file' ? actionableCount === 0 : !noteContent.trim());
  const progressPercent = batchProgress && batchProgress.total > 0 ? Math.round((batchProgress.current / batchProgress.total) * 100) : 0;
  const inputClass =
    'w-full rounded-xl border border-[#CFC8B9] bg-[#FAF8F3]/65 px-3 text-sm text-[#1C1B18] placeholder:text-[#857F74] transition-all duration-150 focus:border-[#B84323] focus:bg-[#FFFFFF] focus:outline-none focus:ring-4 focus:ring-[#B84323]/10 disabled:bg-[#EFECE4]';

  return (
    <section ref={sectionRef} aria-label="Capture" className="sr-card overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between gap-2.5 border-b border-[#EFECE4] bg-[#FAF8F3] px-4 py-3.5 sm:px-5">
        <h2 className="font-serif text-[20px] font-medium leading-none tracking-[-0.015em] text-[#1C1B18]">
          {title}
        </h2>

        <div className="flex items-center gap-2">
          <div role="tablist" aria-label="Capture mode" className="grid w-36 grid-cols-2 rounded-xl border border-[#E3DFD5] bg-[#EFECE4] p-0.5 sm:w-40">
            {[
              { id: 'file', label: 'File', Icon: Upload },
              { id: 'note', label: 'Note', Icon: StickyNote },
            ].map(({ id, label, Icon }) => {
              const active = captureMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleModeSwitch(id)}
                  disabled={isSubmitting}
                  className={`flex items-center justify-center gap-1.5 rounded-[9px] py-1 text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                    active ? 'bg-[#FFFFFF] font-medium text-[#1C1B18] shadow-[0_1px_2px_rgba(28,27,24,0.07)]' : 'text-[#5C5850] hover:text-[#1C1B18]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#B84323]' : ''}`} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close capture dialog"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850] transition-colors hover:border-[#1C1B18] hover:text-[#1C1B18]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (captureMode === 'file') submitFileBatch();
          else submitQuickNoteCapture({ force: false });
        }}
        className="space-y-4.5 p-4 sm:p-5"
      >
        {captureMode === 'file' ? (
          <>
            <input
              ref={inputRef}
              id={fileInputId}
              type="file"
              multiple
              accept={ACCEPTED_EXTENSIONS}
              onChange={(e) => {
                if (e.target.files?.length) appendIncomingFiles(e.target.files);
                e.target.value = '';
              }}
              disabled={isSubmitting}
              className="sr-only"
            />

            {queuedFiles.length === 0 ? (
              <label
                htmlFor={fileInputId}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isSubmitting) setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                  if (!isSubmitting && e.dataTransfer.files?.length) appendIncomingFiles(e.dataTransfer.files);
                }}
                className={`group flex min-h-[192px] cursor-pointer flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed px-4 py-8 text-center transition-all duration-150 focus-within:border-[#B84323] focus-within:ring-4 focus-within:ring-[#B84323]/12 ${
                  isDragging
                    ? 'scale-[0.996] border-[#B84323] bg-[#FBF1EE] shadow-inner'
                    : 'border-[#CFC8B9] bg-[#FAF8F3]/85 hover:border-[#B84323]/65 hover:bg-[#FBF6F3]'
                }`}
              >
                <span
                  className={`mb-3 flex h-11 w-11 items-center justify-center rounded-xl border bg-[#FFFFFF] shadow-[0_2px_6px_rgba(28,27,24,0.06)] transition-all duration-150 group-hover:-translate-y-0.5 group-hover:shadow-[0_6px_14px_-4px_rgba(184,67,35,0.2)] ${
                    isDragging ? 'border-[#B84323] text-[#B84323]' : 'border-[#E3DFD5] text-[#B84323] group-hover:border-[#B84323]/60'
                  }`}
                >
                  <Upload className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-[#1C1B18]">
                  Drop or paste (Ctrl+V) ·{' '}
                  <span className="text-[#B84323] underline decoration-[#B84323]/55 underline-offset-2 group-hover:decoration-[#B84323]">
                    Browse
                  </span>
                </span>
                <span className="mt-2 rounded-full bg-[#EFECE4]/90 px-2.5 py-0.5 font-mono text-[10px] tracking-wide text-[#5C5850]">
                  PNG · JPG · WEBP · PDF · TXT · MD
                </span>
              </label>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isSubmitting) setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                  if (!isSubmitting && e.dataTransfer.files?.length) appendIncomingFiles(e.dataTransfer.files);
                }}
                className={`overflow-hidden rounded-xl border bg-[#FAF8F3] transition-all duration-150 ${isDragging ? 'border-[#B84323] bg-[#FBF1EE]' : 'border-[#E3DFD5]'}`}
              >
                <div className="flex items-center justify-between border-b border-[#EFECE4] bg-[#F4F1EA] px-3 py-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#5C5850]">
                    {batchProgress && isSubmitting
                      ? `Indexing ${batchProgress.current} of ${batchProgress.total}`
                      : `${queuedFiles.length} ${queuedFiles.length === 1 ? 'file' : 'files'}`}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <label
                      htmlFor={fileInputId}
                      className={`inline-flex items-center gap-1 font-mono text-[10px] font-medium text-[#B84323] ${isSubmitting ? 'pointer-events-none opacity-40' : 'cursor-pointer hover:underline'}`}
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Add
                    </label>
                    <button
                      type="button"
                      onClick={clearQueue}
                      disabled={isSubmitting}
                      className="font-mono text-[10px] text-[#5C5850] hover:text-[#1C1B18] disabled:opacity-40"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {batchProgress && isSubmitting && (
                  <div role="progressbar" aria-valuemin={0} aria-valuemax={batchProgress.total} aria-valuenow={batchProgress.current} className="h-1 w-full overflow-hidden bg-[#EFECE4]">
                    <div className="h-full bg-[#B84323] transition-all duration-200" style={{ width: `${progressPercent}%` }} />
                  </div>
                )}

                {singleEntry ? (
                  <div className="space-y-2.5 p-3">
                    <div className="flex items-start gap-3">
                      <QueueThumbnail entry={singleEntry} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#1C1B18]" title={singleEntry.file.name}>
                          {singleEntry.file.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#857F74]">
                          <span>{formatBytes(singleEntry.file.size)}</span>
                          {singleEntry.fromClipboard && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2 py-0.5 text-[10px] text-[#B84323]">
                              <Clipboard className="h-2.5 w-2.5" aria-hidden="true" />
                              Clipboard
                            </span>
                          )}
                          {singleEntry.status !== 'ready' && <StatusBadge status={singleEntry.status} />}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeQueueEntry(singleEntry.id)}
                        disabled={isSubmitting}
                        aria-label={`Remove ${singleEntry.file.name}`}
                        className="flex h-6 w-6 shrink-0 items-center justify-center text-[#5C5850] hover:text-[#B84323] disabled:opacity-40"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {singleEntry.status === 'duplicate' && singleEntry.duplicateOf && (
                      <DuplicateConflictBox
                        record={singleEntry.duplicateOf}
                        disabled={isSubmitting}
                        onInspectItem={onInspectItem}
                        onForceSave={() => handleForceQueuedItem(singleEntry.id)}
                      />
                    )}
                    {singleEntry.status === 'error' && singleEntry.error && (
                      <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#E5A999] bg-[#FBF1EE] px-2.5 py-2 text-xs text-[#8F2D13]">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{singleEntry.error}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <ul aria-label="Queued files" className="max-h-60 divide-y divide-[#EFECE4] overflow-y-auto">
                    {queuedFiles.map((entry) => (
                      <li
                        key={entry.id}
                        className={`space-y-1.5 px-3 py-2 transition-colors duration-150 ${entry.status === 'indexing' ? 'border-l-2 border-l-[#B84323] bg-[#FBF1EE]/45' : ''}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <QueueThumbnail entry={entry} compact />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-[#1C1B18]" title={entry.file.name}>
                              {entry.file.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#857F74]">
                              <span>{formatBytes(entry.file.size)}</span>
                              <StatusBadge status={entry.status} />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeQueueEntry(entry.id)}
                            disabled={isSubmitting || entry.status === 'indexing'}
                            aria-label={`Remove ${entry.file.name}`}
                            className="flex h-6 w-6 shrink-0 items-center justify-center text-[#5C5850] hover:text-[#B84323] disabled:opacity-35"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {entry.status === 'duplicate' && entry.duplicateOf && (
                          <DuplicateConflictBox
                            compact
                            record={entry.duplicateOf}
                            disabled={isSubmitting}
                            onInspectItem={onInspectItem}
                            onForceSave={() => handleForceQueuedItem(entry.id)}
                          />
                        )}
                        {entry.status === 'error' && entry.error && (
                          <p className="rounded-lg border border-[#E5A999] bg-[#FBF1EE] px-2.5 py-1 text-[11px] text-[#8F2D13]">
                            {entry.error}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div>
              <label htmlFor={noteTitleId} className="mb-1 block text-xs font-medium text-[#5C5850]">
                Title (optional)
              </label>
              <input
                id={noteTitleId}
                type="text"
                value={noteTitle}
                onChange={(e) => {
                  setNoteTitle(e.target.value);
                  setNoteDuplicateConflict(null);
                }}
                disabled={isSubmitting}
                placeholder="Title"
                className={`h-9.5 ${inputClass}`}
              />
            </div>

            <div>
              <label htmlFor={noteContentId} className="mb-1 block text-xs font-medium text-[#5C5850]">
                Note or URL
              </label>
              <textarea
                id={noteContentId}
                rows={4}
                value={noteContent}
                onChange={(e) => {
                  setNoteContent(e.target.value);
                  setNoteDuplicateConflict(null);
                }}
                disabled={isSubmitting}
                placeholder="Paste note or URL..."
                className={`resize-y py-2 ${inputClass}`}
              />
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={noteInputId} className="text-xs font-medium text-[#5C5850]">
              Context (optional)
            </label>
            <div role="group" aria-label="Context tags" className="flex flex-wrap items-center gap-1.5">
              {CONTEXT_TAGS.map((tag) => {
                const active = hasContextTag(note, tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    disabled={isSubmitting}
                    onClick={() => setNote((prev) => toggleContextTag(prev, tag))}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] leading-tight transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/30 disabled:opacity-50 ${
                      active
                        ? 'border-[#B84323] bg-[#B84323] font-semibold text-white shadow-[0_2px_6px_rgba(184,67,35,0.25)]'
                        : 'border-[#E3DFD5] bg-[#FAF8F3] text-[#5C5850] hover:border-[#B84323]/60 hover:bg-[#FFFFFF] hover:text-[#1C1B18]'
                    }`}
                  >
                    {active && <Check className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
                    <span>{tag}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <input
            id={noteInputId}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isSubmitting}
            placeholder="Add context..."
            className={`h-9.5 ${inputClass}`}
          />
        </div>

        {captureMode === 'note' && noteDuplicateConflict && (
          <DuplicateConflictBox
            record={noteDuplicateConflict}
            disabled={isSubmitting}
            onInspectItem={onInspectItem}
            onForceSave={() => submitQuickNoteCapture({ force: true })}
          />
        )}

        {batchSummary && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
              batchSummary.hasIssues ? 'border-[#D8B98B] bg-[#FDF7EC] text-[#4D3818]' : 'border-[#BBD6C7] bg-[#EFF7F2] text-[#1F563E]'
            }`}
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{batchSummary.text}</span>
          </div>
        )}

        {errorMessage && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#E5A999] bg-[#FBF1EE] px-3 py-2 text-xs text-[#8F2D13]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successRecord && !errorMessage && !batchSummary && !noteDuplicateConflict && (
          <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-[#BBD6C7] bg-[#EFF7F2] px-3 py-2 text-xs text-[#1F563E]">
            <div className="flex min-w-0 items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate">
                Indexed <strong className="font-medium">{successRecord.filename}</strong>
              </span>
            </div>
            {onInspectItem && (
              <button
                type="button"
                onClick={() => onInspectItem(successRecord)}
                className="inline-flex h-6 shrink-0 items-center gap-1 rounded-lg border border-[#BBD6C7] bg-[#FFFFFF] px-2 text-[11px] font-medium text-[#1F563E] transition-colors hover:border-[#1F563E]"
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                Inspect
              </button>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={submitDisabled}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#B84323] bg-[#B84323] px-4 text-xs font-semibold uppercase tracking-[0.06em] text-white shadow-[0_2px_10px_rgba(184,67,35,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-150 hover:border-[#9E371B] hover:bg-[#9E371B] active:scale-[0.992] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B84323]/25 disabled:cursor-not-allowed disabled:border-[#E3DFD5] disabled:bg-[#EFECE4] disabled:text-[#857F74] disabled:shadow-none"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {captureMode === 'file'
                ? batchProgress && batchProgress.total > 1
                  ? `Indexing ${batchProgress.current} / ${batchProgress.total}...`
                  : 'Indexing...'
                : 'Saving...'}
            </>
          ) : captureMode === 'file' ? (
            actionableCount >= 2 ? `Index (${actionableCount})` : 'Index'
          ) : (
            'Save'
          )}
        </button>
      </form>
    </section>
  );
}
