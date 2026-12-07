import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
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
  detectCaptureKind,
  formatBatchSummary,
  formatBytes,
  formatTimestamp,
} from '../utils/format';

const ACCEPTED_EXTENSIONS = '.png,.jpg,.jpeg,.webp,.pdf,.txt,.md';

function isEditableTarget(target) {
  if (!target || !(target instanceof Element)) return false;
  if (target.isContentEditable) return true;
  return Boolean(
    target.closest(
      'input:not([type="file"]), textarea, select, [contenteditable="true"], [contenteditable=""]'
    )
  );
}

function revokePreview(url) {
  if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url);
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
        className={`${sizeClass} shrink-0 border border-[#DFD9CD] bg-[#EFECE4] object-cover`}
      />
    );
  }

  return (
    <div
      className={`flex ${sizeClass} shrink-0 items-center justify-center border border-[#DFD9CD] bg-[#EFECE4] text-[#57534B]`}
    >
      {kind === 'pdf' ? (
        <FileText className={iconClass} />
      ) : kind === 'image' ? (
        <ImageIcon className={iconClass} />
      ) : (
        <StickyNote className={iconClass} />
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  if (status === 'indexing') {
    return (
      <span className="inline-flex items-center gap-1 border border-[#E8C4B9] bg-[#FBF1EE] px-1.5 py-0.5 font-mono text-[10px] text-[#B84323]">
        <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
        Indexing...
      </span>
    );
  }
  if (status === 'indexed') {
    return (
      <span className="inline-flex items-center gap-1 border border-[#BBD6C7] bg-[#EFF7F2] px-1.5 py-0.5 font-mono text-[10px] text-[#1F563E]">
        <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
        Indexed
      </span>
    );
  }
  if (status === 'duplicate') {
    return (
      <span className="inline-flex items-center gap-1 border border-[#D8B98B] bg-[#FDF7EC] px-1.5 py-0.5 font-mono text-[10px] text-[#7A5218]">
        Duplicate
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 border border-[#E5A999] bg-[#FBF1EE] px-1.5 py-0.5 font-mono text-[10px] text-[#8F2D13]">
        Error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center border border-[#DFD9CD] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] text-[#878176]">
      Ready
    </span>
  );
}

function DuplicateConflictBox({
  record,
  disabled,
  onInspectItem,
  onForceSave,
  compact = false,
}) {
  if (!record) return null;

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#D8B98B] bg-[#FDF7EC] px-2.5 py-1.5 text-[11px] text-[#4D3818]">
        <span
          className="min-w-0 flex-1 truncate font-mono text-[10px]"
          title={record.filename}
        >
          Matches: {record.filename}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {onInspectItem && (
            <button
              type="button"
              onClick={() => onInspectItem(record)}
              className="border border-[#CFC8B9] bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] font-medium text-[#181715] hover:border-[#181715]"
            >
              Inspect
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={onForceSave}
            className="border border-[#B84323] bg-[#B84323] px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-[#9D361A] disabled:opacity-60"
          >
            Save anyway
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="space-y-2 border border-[#D8B98B] bg-[#FDF7EC] p-2.5 text-xs text-[#4D3818]"
    >
      <div className="flex items-start gap-2">
        <CopyCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B84323]" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-[#181715]">
            Already in vault (exact SHA-256 match)
          </p>
          <p
            className="mt-0.5 truncate font-mono text-[11px] text-[#57534B]"
            title={record.filename}
          >
            {record.filename} · {formatTimestamp(record.created_at)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onInspectItem && (
          <button
            type="button"
            onClick={() => onInspectItem(record)}
            className="inline-flex h-7 items-center gap-1 border border-[#CFC8B9] bg-[#FFFFFF] px-2 text-[11px] font-medium text-[#181715] hover:border-[#181715]"
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            Inspect existing
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={onForceSave}
          className="inline-flex h-7 items-center border border-[#B84323] bg-[#B84323] px-2 text-[11px] font-medium text-white hover:bg-[#9D361A] disabled:opacity-60"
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
  onCloseModal,
  isModal = false,
}) {
  const fileInputId = useId();
  const noteTitleId = useId();
  const noteContentId = useId();
  const noteInputId = useId();
  const inputRef = useRef(null);
  const sectionRef = useRef(null);

  const [captureMode, setCaptureMode] = useState('file'); // 'file' | 'note'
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

  useEffect(() => {
    return () => {
      for (const entry of queuedFilesRef.current) {
        revokePreview(entry.previewUrl);
      }
    };
  }, []);

  function appendIncomingFiles(fileList, { fromClipboard = false } = {}) {
    const incoming = Array.from(fileList || []).filter(Boolean);
    if (incoming.length === 0) return;

    setQueuedFiles((prev) =>
      appendFilesToQueue(prev, incoming, { fromClipboard })
    );
    setErrorMessage('');
    setBatchSummary(null);
    setSuccessRecord(null);
  }

  useEffect(() => {
    if (captureMode !== 'file') return undefined;

    function handleWindowPaste(event) {
      if (isSubmitting) return;
      if (!sectionRef.current || sectionRef.current.getClientRects().length === 0) {
        return;
      }
      const activeEl =
        event.target instanceof Element ? event.target : document.activeElement;
      if (isEditableTarget(activeEl)) {
        return;
      }

      const items = Array.from(event.clipboardData?.items || []);
      const imageBlobs = items
        .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter(Boolean);

      const fallbackBlobs =
        imageBlobs.length > 0
          ? imageBlobs
          : Array.from(event.clipboardData?.files || []).filter((file) =>
              file.type.startsWith('image/')
            );

      if (fallbackBlobs.length === 0) return;
      event.preventDefault();

      const now = new Date();
      const pastedFiles = fallbackBlobs.map((blob) => {
        const mimeType = blob.type || 'image/png';
        return new File(
          [blob],
          buildClipboardImageFilename(mimeType, now),
          { type: mimeType }
        );
      });
      appendIncomingFiles(pastedFiles, { fromClipboard: true });
    }

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [captureMode, isSubmitting]);

  function handleModeSwitch(nextMode) {
    if (nextMode === captureMode || isSubmitting) return;
    setCaptureMode(nextMode);
    setErrorMessage('');
    setBatchSummary(null);
    setNoteDuplicateConflict(null);
    setSuccessRecord(null);
  }

  function handleFileInputChange(event) {
    const files = Array.from(event.target.files || []);
    if (files.length > 0) {
      appendIncomingFiles(files);
    }
    event.target.value = '';
  }

  function removeQueueEntry(entryId) {
    if (isSubmitting) return;
    setQueuedFiles((prev) => {
      const target = prev.find((item) => item.id === entryId);
      if (target) {
        revokePreview(target.previewUrl);
      }
      return prev.filter((item) => item.id !== entryId);
    });
    setErrorMessage('');
    setBatchSummary(null);
  }

  function clearQueue() {
    if (isSubmitting) return;
    for (const entry of queuedFiles) {
      revokePreview(entry.previewUrl);
    }
    setQueuedFiles([]);
    setErrorMessage('');
    setBatchSummary(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!isSubmitting) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isSubmitting) return;
    const files = Array.from(event.dataTransfer.files || []);
    if (files.length > 0) {
      appendIncomingFiles(files);
    }
  }

  function updateQueueEntry(entryId, patch) {
    setQueuedFiles((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, ...patch } : item))
    );
  }

  async function submitFileBatch() {
    const itemsToProcess = queuedFiles.filter(
      (entry) => entry.status === 'ready' || entry.status === 'error'
    );
    if (itemsToProcess.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage('');
    setBatchSummary(null);
    setSuccessRecord(null);

    let indexedCount = 0;
    let duplicateCount = 0;
    let errorCount = 0;
    let lastCreated = null;
    const succeededIds = new Set();

    try {
      for (let i = 0; i < itemsToProcess.length; i += 1) {
        const entry = itemsToProcess[i];
        setBatchProgress({ current: i + 1, total: itemsToProcess.length });
        updateQueueEntry(entry.id, {
          status: 'indexing',
          error: '',
          duplicateOf: null,
        });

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
            updateQueueEntry(entry.id, {
              status: 'duplicate',
              duplicateOf: err.duplicateOf,
            });
          } else {
            errorCount += 1;
            updateQueueEntry(entry.id, {
              status: 'error',
              error:
                err?.message ||
                'Unable to ingest this file. Check file format and content.',
            });
          }
        }
      }

      if (succeededIds.size > 0) {
        setQueuedFiles((prev) => {
          for (const entry of prev) {
            if (succeededIds.has(entry.id)) {
              revokePreview(entry.previewUrl);
            }
          }
          return prev.filter((entry) => !succeededIds.has(entry.id));
        });
      }

      if (
        itemsToProcess.length === 1 &&
        indexedCount === 1 &&
        duplicateCount === 0 &&
        errorCount === 0
      ) {
        setNote('');
        setSuccessRecord(lastCreated);
        if (isModal && onCloseModal) {
          onCloseModal();
        }
      } else if (duplicateCount === 0 && errorCount === 0) {
        setNote('');
        setBatchSummary({
          text: formatBatchSummary({
            total: itemsToProcess.length,
            indexed: indexedCount,
            duplicates: 0,
            errors: 0,
          }),
          hasIssues: false,
        });
        if (isModal && onCloseModal) {
          onCloseModal();
        }
      } else if (itemsToProcess.length > 1) {
        setBatchSummary({
          text: formatBatchSummary({
            total: itemsToProcess.length,
            indexed: indexedCount,
            duplicates: duplicateCount,
            errors: errorCount,
          }),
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
    updateQueueEntry(entryId, {
      status: 'indexing',
      error: '',
      duplicateOf: null,
    });

    try {
      const created = await ingestFile(entry.file, note, { force: true });
      setQueuedFiles((prev) => {
        for (const item of prev) {
          if (item.id === entryId) {
            revokePreview(item.previewUrl);
          }
        }
        return prev.filter((item) => item.id !== entryId);
      });
      setSuccessRecord(created);
      onIngested?.(created);
    } catch (err) {
      updateQueueEntry(entryId, {
        status: 'error',
        error: err?.message || 'Unable to save duplicate file.',
      });
    } finally {
      setBatchProgress(null);
      setIsSubmitting(false);
    }
  }

  async function submitQuickNoteCapture({ force = false } = {}) {
    if (isSubmitting || !noteContent.trim()) return;

    setIsSubmitting(true);
    setErrorMessage('');
    setNoteDuplicateConflict(null);
    setSuccessRecord(null);

    try {
      const created = await ingestQuickNote(
        { title: noteTitle, content: noteContent, note },
        { force }
      );
      setNoteTitle('');
      setNoteContent('');
      setNote('');
      setSuccessRecord(created);
      onIngested?.(created);
      if (isModal && onCloseModal) {
        onCloseModal();
      }
    } catch (err) {
      if (err?.status === 409 && err?.duplicateOf) {
        setNoteDuplicateConflict(err.duplicateOf);
      } else {
        setErrorMessage(
          err?.message || 'Unable to save note. Check content and try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (captureMode === 'file') {
      submitFileBatch();
    } else {
      submitQuickNoteCapture({ force: false });
    }
  }

  const actionableCount = queuedFiles.filter(
    (entry) => entry.status === 'ready' || entry.status === 'error'
  ).length;
  const singleEntry = queuedFiles.length === 1 ? queuedFiles[0] : null;
  const submitDisabled =
    isSubmitting ||
    (captureMode === 'file' ? actionableCount === 0 : !noteContent.trim());

  let fileButtonLabel = 'Index to Vault';
  if (actionableCount >= 2) {
    fileButtonLabel = `Index ${actionableCount} Items to Vault`;
  } else if (actionableCount === 1 && queuedFiles.length > 1) {
    fileButtonLabel = 'Index 1 Item to Vault';
  }

  return (
    <section
      ref={sectionRef}
      aria-label="Capture and index document"
      className={`border border-[#DFD9CD] bg-[#FFFFFF] ${isModal ? 'p-5' : 'p-4'}`}
    >
      <div className="mb-3 flex items-center justify-between border-b border-[#EFECE4] pb-2.5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#878176]">
            01 / Capture to Vault
          </p>
          <h2 className="font-serif text-lg font-medium text-[#181715]">
            {captureMode === 'file'
              ? 'Index Screenshots, PDFs, or Files'
              : 'Save Quick Note or Link'}
          </h2>
        </div>
        {isModal && onCloseModal && (
          <button
            type="button"
            onClick={onCloseModal}
            aria-label="Close capture dialog"
            className="flex h-7 w-7 items-center justify-center border border-[#DFD9CD] text-[#57534B] hover:border-[#181715] hover:text-[#181715]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Capture mode"
        className="mb-3.5 grid grid-cols-2 border border-[#DFD9CD] bg-[#EFECE4] p-0.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={captureMode === 'file'}
          onClick={() => handleModeSwitch('file')}
          disabled={isSubmitting}
          className={`flex items-center justify-center gap-1.5 py-1.5 text-xs transition-colors ${
            captureMode === 'file'
              ? 'border border-[#DFD9CD] bg-[#FFFFFF] font-medium text-[#181715]'
              : 'border border-transparent text-[#57534B] hover:text-[#181715]'
          }`}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>File / Screenshot</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={captureMode === 'note'}
          onClick={() => handleModeSwitch('note')}
          disabled={isSubmitting}
          className={`flex items-center justify-center gap-1.5 py-1.5 text-xs transition-colors ${
            captureMode === 'note'
              ? 'border border-[#DFD9CD] bg-[#FFFFFF] font-medium text-[#181715]'
              : 'border border-transparent text-[#57534B] hover:text-[#181715]'
          }`}
        >
          <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Quick Note / Link</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {captureMode === 'file' ? (
          <>
            <input
              ref={inputRef}
              id={fileInputId}
              type="file"
              multiple
              accept={ACCEPTED_EXTENSIONS}
              onChange={handleFileInputChange}
              disabled={isSubmitting}
              className="sr-only"
            />

            {queuedFiles.length === 0 ? (
              <label
                htmlFor={fileInputId}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center border border-dashed px-4 py-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#B84323] bg-[#FBF1EE]'
                    : 'border-[#C7BFB0] bg-[#FAF9F5] hover:border-[#181715] hover:bg-[#EFECE4]/50'
                }`}
              >
                <Upload
                  className={`mb-2 h-5 w-5 ${
                    isDragging ? 'text-[#B84323]' : 'text-[#57534B]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-[#181715]">
                  Drop files,{' '}
                  <span className="text-[#B84323] underline underline-offset-2">
                    browse
                  </span>
                  , or paste screenshots
                </span>
                <span className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 font-mono text-[11px] text-[#878176]">
                  <span>PNG · JPG · WEBP · PDF · TXT · MD</span>
                  <span aria-hidden="true">·</span>
                  <kbd className="border border-[#DFD9CD] bg-[#FFFFFF] px-1 py-0.5 text-[10px] text-[#57534B]">
                    Ctrl+V
                  </kbd>
                </span>
              </label>
            ) : (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border bg-[#FAF9F5] transition-colors ${
                  isDragging ? 'border-[#B84323] bg-[#FBF1EE]' : 'border-[#CFC8B9]'
                }`}
              >
                {/* Queue Header Bar */}
                <div className="flex items-center justify-between border-b border-[#EFECE4] bg-[#F4F1EA] px-3 py-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#57534B]">
                    {queuedFiles.length}{' '}
                    {queuedFiles.length === 1 ? 'file' : 'files'} queued
                  </span>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={fileInputId}
                      className={`inline-flex items-center gap-1 font-mono text-[10px] font-medium text-[#B84323] ${
                        isSubmitting
                          ? 'pointer-events-none opacity-40'
                          : 'cursor-pointer hover:underline'
                      }`}
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Add files
                    </label>
                    <button
                      type="button"
                      onClick={clearQueue}
                      disabled={isSubmitting}
                      className="font-mono text-[10px] text-[#57534B] hover:text-[#181715] disabled:opacity-40"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {/* Single-File Rich Preview vs. Multi-File Queue List */}
                {singleEntry ? (
                  <div className="space-y-2.5 p-3">
                    <div className="flex items-start gap-3">
                      <QueueThumbnail entry={singleEntry} />

                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-sm font-medium text-[#181715]"
                          title={singleEntry.file.name}
                        >
                          {singleEntry.file.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#878176]">
                          <span>{formatBytes(singleEntry.file.size)}</span>
                          {singleEntry.fromClipboard && (
                            <span className="inline-flex items-center gap-1 border border-[#E8C4B9] bg-[#FBF1EE] px-1.5 py-0.5 text-[10px] text-[#B84323]">
                              <Clipboard className="h-2.5 w-2.5" aria-hidden="true" />
                              Clipboard
                            </span>
                          )}
                          {singleEntry.status !== 'ready' && (
                            <StatusBadge status={singleEntry.status} />
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeQueueEntry(singleEntry.id)}
                        disabled={isSubmitting}
                        aria-label={`Remove ${singleEntry.file.name}`}
                        className="flex h-6 w-6 shrink-0 items-center justify-center text-[#57534B] hover:text-[#B84323] disabled:opacity-40"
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
                      <div
                        role="alert"
                        className="flex items-start gap-2 border border-[#E5A999] bg-[#FBF1EE] px-2.5 py-2 text-xs text-[#8F2D13]"
                      >
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{singleEntry.error}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <ul
                    aria-label="Queued files for batch indexing"
                    className="max-h-64 divide-y divide-[#EFECE4] overflow-y-auto"
                  >
                    {queuedFiles.map((entry) => (
                      <li key={entry.id} className="space-y-1.5 px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <QueueThumbnail entry={entry} compact />

                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate text-xs font-medium text-[#181715]"
                              title={entry.file.name}
                            >
                              {entry.file.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#878176]">
                              <span>{formatBytes(entry.file.size)}</span>
                              {entry.fromClipboard && (
                                <span className="inline-flex items-center gap-0.5 text-[#B84323]">
                                  <Clipboard className="h-2.5 w-2.5" aria-hidden="true" />
                                  Clip
                                </span>
                              )}
                              <StatusBadge status={entry.status} />
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeQueueEntry(entry.id)}
                            disabled={isSubmitting || entry.status === 'indexing'}
                            aria-label={`Remove ${entry.file.name}`}
                            className="flex h-6 w-6 shrink-0 items-center justify-center text-[#57534B] hover:text-[#B84323] disabled:opacity-35"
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
                          <p className="border border-[#E5A999] bg-[#FBF1EE] px-2 py-1 text-[11px] text-[#8F2D13]">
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
              <label
                htmlFor={noteTitleId}
                className="mb-1 flex items-center justify-between text-xs font-medium text-[#57534B]"
              >
                <span>Title (optional)</span>
                <span className="font-mono text-[10px] text-[#878176]">
                  auto if blank
                </span>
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
                placeholder="e.g. Postgres pool tuning, ChromaDB guide..."
                className="h-9 w-full border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-sm text-[#181715] placeholder:text-[#878176] focus:border-[#B84323] focus:outline-none disabled:bg-[#EFECE4]"
              />
            </div>

            <div>
              <label
                htmlFor={noteContentId}
                className="mb-1 flex items-center justify-between text-xs font-medium text-[#57534B]"
              >
                <span>Note or URL</span>
                <span className="font-mono text-[10px] text-[#878176]">
                  saved as .md
                </span>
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
                placeholder="Paste a URL, terminal command, snippet, or quick note..."
                className="w-full resize-y border border-[#CFC8B9] bg-[#FFFFFF] px-3 py-2 text-sm text-[#181715] placeholder:text-[#878176] focus:border-[#B84323] focus:outline-none disabled:bg-[#EFECE4]"
              />
            </div>
          </div>
        )}

        {/* Context Note */}
        <div>
          <label
            htmlFor={noteInputId}
            className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#57534B]"
          >
            <span>Context note (optional)</span>
            <span className="font-mono text-[10px] text-[#878176]">
              {captureMode === 'file' && queuedFiles.length > 1
                ? 'applied to batch'
                : 'improves recall'}
            </span>
          </label>
          <textarea
            id={noteInputId}
            rows={captureMode === 'note' ? 2 : 3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isSubmitting}
            placeholder="Why did you save this? Add project context, keywords, or summary..."
            className="w-full resize-y border border-[#CFC8B9] bg-[#FFFFFF] px-3 py-2 text-sm text-[#181715] placeholder:text-[#878176] focus:border-[#B84323] focus:outline-none disabled:bg-[#EFECE4]"
          />
        </div>

        {/* Quick Note Duplicate Notice (409) */}
        {captureMode === 'note' && noteDuplicateConflict && (
          <DuplicateConflictBox
            record={noteDuplicateConflict}
            disabled={isSubmitting}
            onInspectItem={onInspectItem}
            onForceSave={() => submitQuickNoteCapture({ force: true })}
          />
        )}

        {/* Batch Summary Notice */}
        {batchSummary && (
          <div
            role="status"
            className={`flex items-start gap-2 border px-3 py-2 text-xs leading-relaxed ${
              batchSummary.hasIssues
                ? 'border-[#D8B98B] bg-[#FDF7EC] text-[#4D3818]'
                : 'border-[#BBD6C7] bg-[#EFF7F2] text-[#1F563E]'
            }`}
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{batchSummary.text}</span>
          </div>
        )}

        {/* Inline Error Feedback */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 border border-[#E5A999] bg-[#FBF1EE] px-3 py-2.5 text-xs leading-relaxed text-[#8F2D13]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Single-Item Success Feedback */}
        {successRecord && !errorMessage && !batchSummary && !noteDuplicateConflict && (
          <div
            role="status"
            className="flex items-start gap-2 border border-[#BBD6C7] bg-[#EFF7F2] px-3 py-2 text-xs leading-relaxed text-[#1F563E]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 truncate">
              Indexed <strong className="font-medium">{successRecord.filename}</strong>
            </span>
          </div>
        )}

        {/* Submit Action */}
        <button
          type="submit"
          disabled={submitDisabled}
          className="flex h-10 w-full items-center justify-center gap-2 border border-[#B84323] bg-[#B84323] px-4 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:border-[#9D361A] hover:bg-[#9D361A] disabled:cursor-not-allowed disabled:border-[#DFD9CD] disabled:bg-[#EFECE4] disabled:text-[#878176]"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {captureMode === 'file'
                ? batchProgress && batchProgress.total > 1
                  ? `Indexing ${batchProgress.current} of ${batchProgress.total}...`
                  : 'Extracting & embedding locally...'
                : 'Embedding & saving note...'}
            </>
          ) : captureMode === 'file' ? (
            fileButtonLabel
          ) : (
            'Save Note to Vault'
          )}
        </button>
      </form>
    </section>
  );
}
