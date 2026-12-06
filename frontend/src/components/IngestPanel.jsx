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
  StickyNote,
  Upload,
  X,
} from 'lucide-react';
import { ingestFile, ingestQuickNote } from '../api';
import {
  buildClipboardImageFilename,
  formatBytes,
  formatTimestamp,
} from '../utils/format';

const ACCEPTED_EXTENSIONS = '.png,.jpg,.jpeg,.webp,.pdf,.txt,.md';

function detectKind(file) {
  const name = (file?.name || '').toLowerCase();
  if (/\.(png|jpe?g|webp)$/.test(name)) return 'image';
  if (/\.pdf$/.test(name)) return 'pdf';
  return 'note';
}

function isEditableTarget(target) {
  if (!target || !(target instanceof Element)) return false;
  if (target.isContentEditable) return true;
  return Boolean(
    target.closest(
      'input:not([type="file"]), textarea, select, [contenteditable="true"], [contenteditable=""]'
    )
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
  const [selectedFile, setSelectedFile] = useState(null);
  const [isClipboardPaste, setIsClipboardPaste] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [note, setNote] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [duplicateConflict, setDuplicateConflict] = useState(null);
  const [successRecord, setSuccessRecord] = useState(null);

  useEffect(() => {
    if (!selectedFile || detectKind(selectedFile) !== 'image') {
      setPreviewUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile]);

  function handleSelectFile(file, { fromClipboard = false } = {}) {
    if (!file) return;
    setSelectedFile(file);
    setIsClipboardPaste(fromClipboard);
    setErrorMessage('');
    setDuplicateConflict(null);
    setSuccessRecord(null);
  }

  useEffect(() => {
    if (captureMode !== 'file') return undefined;

    function handleWindowPaste(event) {
      if (!sectionRef.current || sectionRef.current.getClientRects().length === 0) {
        return;
      }
      const activeEl =
        event.target instanceof Element ? event.target : document.activeElement;
      if (isEditableTarget(activeEl)) {
        return;
      }

      const items = Array.from(event.clipboardData?.items || []);
      const imageItem = items.find(
        (item) => item.kind === 'file' && item.type.startsWith('image/')
      );
      const blob =
        imageItem?.getAsFile() ||
        Array.from(event.clipboardData?.files || []).find((file) =>
          file.type.startsWith('image/')
        );

      if (!blob) return;
      event.preventDefault();

      const mimeType = blob.type || 'image/png';
      const pastedFile = new File(
        [blob],
        buildClipboardImageFilename(mimeType),
        { type: mimeType }
      );
      handleSelectFile(pastedFile, { fromClipboard: true });
    }

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [captureMode]);

  function handleModeSwitch(nextMode) {
    if (nextMode === captureMode || isSubmitting) return;
    setCaptureMode(nextMode);
    setErrorMessage('');
    setDuplicateConflict(null);
    setSuccessRecord(null);
  }

  function handleFileInputChange(event) {
    const file = event.target.files?.[0];
    if (file) {
      handleSelectFile(file);
    }
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    setIsClipboardPaste(false);
    setPreviewUrl('');
    setErrorMessage('');
    setDuplicateConflict(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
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
    const file = event.dataTransfer.files?.[0];
    if (file) {
      handleSelectFile(file);
    }
  }

  async function submitCapture({ force = false } = {}) {
    if (isSubmitting) return;
    if (captureMode === 'file' && !selectedFile) return;
    if (captureMode === 'note' && !noteContent.trim()) return;

    setIsSubmitting(true);
    setErrorMessage('');
    setDuplicateConflict(null);
    setSuccessRecord(null);

    try {
      let created;
      if (captureMode === 'file') {
        created = await ingestFile(selectedFile, note, { force });
        setSelectedFile(null);
        setIsClipboardPaste(false);
        setPreviewUrl('');
        setNote('');
        if (inputRef.current) {
          inputRef.current.value = '';
        }
      } else {
        created = await ingestQuickNote(
          { title: noteTitle, content: noteContent, note },
          { force }
        );
        setNoteTitle('');
        setNoteContent('');
        setNote('');
      }

      setSuccessRecord(created);
      onIngested?.(created);
      if (isModal && onCloseModal) {
        onCloseModal();
      }
    } catch (err) {
      if (err?.status === 409 && err?.duplicateOf) {
        setDuplicateConflict({
          record: err.duplicateOf,
          mode: captureMode,
        });
      } else {
        setErrorMessage(
          err?.message ||
            (captureMode === 'file'
              ? 'Unable to ingest this file. Check file format and content.'
              : 'Unable to save note. Check content and try again.')
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitCapture({ force: false });
  }

  const fileKind = selectedFile ? detectKind(selectedFile) : null;
  const submitDisabled =
    isSubmitting ||
    (captureMode === 'file' ? !selectedFile : !noteContent.trim());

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
              ? 'Index Screenshot, PDF, or File'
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
            {!selectedFile ? (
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
                  Drop a file,{' '}
                  <span className="text-[#B84323] underline underline-offset-2">
                    browse
                  </span>
                  , or paste screenshot
                </span>
                <span className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 font-mono text-[11px] text-[#878176]">
                  <span>PNG · JPG · WEBP · PDF · TXT · MD</span>
                  <span aria-hidden="true">·</span>
                  <kbd className="border border-[#DFD9CD] bg-[#FFFFFF] px-1 py-0.5 text-[10px] text-[#57534B]">
                    Ctrl+V
                  </kbd>
                </span>
                <input
                  ref={inputRef}
                  id={fileInputId}
                  type="file"
                  accept={ACCEPTED_EXTENSIONS}
                  onChange={handleFileInputChange}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="border border-[#CFC8B9] bg-[#FAF9F5] p-3">
                <div className="flex items-start gap-3">
                  {fileKind === 'image' && previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={selectedFile.name}
                      className="h-14 w-14 shrink-0 border border-[#DFD9CD] bg-[#EFECE4] object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-[#DFD9CD] bg-[#EFECE4] text-[#57534B]">
                      {fileKind === 'pdf' ? (
                        <FileText className="h-5 w-5" />
                      ) : fileKind === 'image' ? (
                        <ImageIcon className="h-5 w-5" />
                      ) : (
                        <StickyNote className="h-5 w-5" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-sm font-medium text-[#181715]"
                      title={selectedFile.name}
                    >
                      {selectedFile.name}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#878176]">
                      <span>{formatBytes(selectedFile.size)}</span>
                      {isClipboardPaste && (
                        <span className="inline-flex items-center gap-1 border border-[#E8C4B9] bg-[#FBF1EE] px-1.5 py-0.5 text-[10px] text-[#B84323]">
                          <Clipboard className="h-2.5 w-2.5" aria-hidden="true" />
                          Clipboard
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    disabled={isSubmitting}
                    aria-label="Remove selected file"
                    className="flex h-6 w-6 shrink-0 items-center justify-center text-[#57534B] hover:text-[#B84323] disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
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
                  setDuplicateConflict(null);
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
                  setDuplicateConflict(null);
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
              improves recall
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

        {/* Duplicate Conflict Notice (409) */}
        {duplicateConflict?.record && (
          <div
            role="status"
            className="space-y-2.5 border border-[#D8B98B] bg-[#FDF7EC] p-3 text-xs text-[#4D3818]"
          >
            <div className="flex items-start gap-2">
              <CopyCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B84323]" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-[#181715]">
                  Already in vault (exact SHA-256 match)
                </p>
                <p
                  className="mt-0.5 truncate font-mono text-[11px] text-[#57534B]"
                  title={duplicateConflict.record.filename}
                >
                  {duplicateConflict.record.filename} ·{' '}
                  {formatTimestamp(duplicateConflict.record.created_at)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onInspectItem && (
                <button
                  type="button"
                  onClick={() => onInspectItem(duplicateConflict.record)}
                  className="inline-flex h-7 items-center gap-1.5 border border-[#CFC8B9] bg-[#FFFFFF] px-2.5 text-[11px] font-medium text-[#181715] transition-colors hover:border-[#181715]"
                >
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  Inspect existing
                </button>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitCapture({ force: true })}
                className="inline-flex h-7 items-center border border-[#B84323] bg-[#B84323] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[#9D361A] disabled:opacity-60"
              >
                Save anyway
              </button>
            </div>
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

        {/* Success Feedback */}
        {successRecord && !errorMessage && !duplicateConflict && (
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
                ? 'Extracting & embedding locally...'
                : 'Embedding & saving note...'}
            </>
          ) : captureMode === 'file' ? (
            'Index to Vault'
          ) : (
            'Save Note to Vault'
          )}
        </button>
      </form>
    </section>
  );
}
