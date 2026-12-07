import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { deleteItem, resolveFileUrl } from '../api';
import {
  deriveHighlightTerms,
  formatTimestamp,
  getExtensionLabel,
  getTypeLabel,
} from '../utils/format';
import HighlightText from './HighlightText';

export default function DetailInspector({
  item,
  activeQuery,
  onClose,
  onDeleted,
}) {
  const [copied, setCopied] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    setCopied(false);
    setConfirmingDelete(false);
    setIsDeleting(false);
    setDeleteError('');
  }, [item?.id]);

  useEffect(() => {
    if (!item) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        if (confirmingDelete) {
          setConfirmingDelete(false);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, confirmingDelete, onClose]);

  if (!item) return null;

  const fileHref = resolveFileUrl(item.file_url);
  const pdfHref =
    item.file_type === 'pdf' && item.matched_page > 0
      ? `${fileHref}#page=${item.matched_page}`
      : fileHref;
  const hasSearchScores = typeof item.rrf_score === 'number';
  const highlightTerms = activeQuery
    ? deriveHighlightTerms(item.matched_terms, activeQuery)
    : [];
  const fullText = item.full_text || '';
  const lineCount = fullText ? fullText.split('\n').length : 0;

  async function handleCopyText() {
    if (!fullText) return;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in non-secure context; ignore silently.
    }
  }

  async function handleConfirmDelete() {
    if (isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteItem(item.id);
      onDeleted?.(item.id);
    } catch (err) {
      setDeleteError(err?.message || 'Could not delete document.');
      setIsDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#181715]/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${item.filename}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <aside className="flex h-full w-full max-w-2xl flex-col border-l border-[#DFD9CD] bg-[#FFFFFF]">
        {/* Sticky Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DFD9CD] bg-[#FAF9F5] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="border border-[#CFC8B9] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#57534B]">
                {getExtensionLabel(item)} · {getTypeLabel(item.file_type)}
              </span>
              {item.matched_page > 0 && (
                <span className="border border-[#E8C4B9] bg-[#FBF1EE] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#B84323]">
                  Page {item.matched_page}
                </span>
              )}
              <span className="font-mono text-[11px] tabular-nums text-[#878176]">
                {formatTimestamp(item.created_at)}
              </span>
            </div>
            <h2
              className="mt-1.5 break-words font-serif text-2xl font-medium leading-snug text-[#181715]"
              title={item.filename}
            >
              {item.filename}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={pdfHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 border border-[#CFC8B9] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#181715] transition-colors hover:border-[#181715]"
            >
              <span>Open file</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close detail inspector"
              className="flex h-8 w-8 items-center justify-center border border-[#CFC8B9] bg-[#FFFFFF] text-[#57534B] transition-colors hover:border-[#181715] hover:text-[#181715]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Inspector Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {hasSearchScores && (
            <div className="flex flex-wrap items-center gap-2 border border-[#DFD9CD] bg-[#FAF9F5] px-3.5 py-2.5 font-mono text-[11px] tabular-nums">
              <span className="font-medium text-[#B84323]">
                {Math.round((item.score || 0) * 100)}% match
              </span>
              {typeof item.rerank_score === 'number' && (
                <>
                  <span className="text-[#DFD9CD]">|</span>
                  <span className="font-medium text-[#B84323]">
                    Rerank {Number(item.rerank_score).toFixed(2)}
                  </span>
                </>
              )}
              <span className="text-[#DFD9CD]">|</span>
              <span className="text-[#57534B]">
                RRF {Number(item.rrf_score || 0).toFixed(3)}
              </span>
              <span className="text-[#DFD9CD]">|</span>
              <span className="text-[#57534B]">
                Semantic {Number(item.semantic_score || 0).toFixed(2)}
              </span>
              <span className="text-[#DFD9CD]">|</span>
              <span
                className={
                  Number(item.lexical_score || 0) > 0
                    ? 'text-[#B84323]'
                    : 'text-[#878176]'
                }
              >
                BM25{' '}
                {Number(item.lexical_score || 0) > 0
                  ? Number(item.lexical_score).toFixed(2)
                  : '—'}
              </span>
              {item.matched_page > 0 && (
                <>
                  <span className="text-[#DFD9CD]">|</span>
                  <span className="text-[#181715]">
                    Matched Page {item.matched_page}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Primary Source Preview */}
          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#878176]">
              Source Preview
            </p>
            {item.file_type === 'image' ? (
              <div className="border border-[#DFD9CD] bg-[#EFECE4] p-3">
                <a
                  href={fileHref}
                  target="_blank"
                  rel="noreferrer"
                  title="Open full-resolution screenshot in new tab"
                  className="block"
                >
                  <img
                    src={fileHref}
                    alt={item.filename}
                    className="mx-auto max-h-[420px] w-auto max-w-full object-contain border border-[#DFD9CD] bg-white"
                  />
                </a>
              </div>
            ) : item.file_type === 'pdf' ? (
              <div className="border border-[#DFD9CD] bg-[#EFECE4]">
                <iframe
                  src={pdfHref}
                  title={`PDF preview: ${item.filename}`}
                  className="h-[360px] w-full bg-white"
                />
              </div>
            ) : (
              <div className="border border-[#DFD9CD] bg-[#FAF9F5] px-4 py-3 font-mono text-xs text-[#57534B]">
                Plain-text / Markdown source stored locally at{' '}
                <a
                  href={fileHref}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#B84323] underline underline-offset-2"
                >
                  {item.file_url}
                </a>
              </div>
            )}
          </div>

          {/* User Context Note */}
          {item.note && (
            <div className="border border-[#DFD9CD] bg-[#EFECE4]/60 p-4">
              <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#878176]">
                Context Note
              </p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#181715]">
                <HighlightText text={item.note} terms={highlightTerms} />
              </p>
            </div>
          )}

          {/* Full Extracted Text */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#878176]">
                  Extracted Text ({item.file_type === 'image' ? 'RapidOCR' : item.file_type === 'pdf' ? 'pypdf' : 'UTF-8'})
                </p>
                <p className="font-mono text-[11px] tabular-nums text-[#878176]">
                  {fullText.length} chars · {lineCount}{' '}
                  {lineCount === 1 ? 'line' : 'lines'}
                </p>
              </div>

              {fullText && (
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="inline-flex h-8 items-center gap-1.5 border border-[#CFC8B9] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#57534B] transition-colors hover:border-[#181715] hover:text-[#181715]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#256B4E]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy text
                    </>
                  )}
                </button>
              )}
            </div>

            {fullText ? (
              <pre className="max-h-[380px] overflow-auto whitespace-pre-wrap break-words border border-[#DFD9CD] bg-[#FAF9F5] p-4 font-mono text-xs leading-relaxed text-[#181715]">
                <HighlightText text={fullText} terms={highlightTerms} />
              </pre>
            ) : (
              <div className="border border-dashed border-[#DFD9CD] bg-[#FAF9F5] p-4 text-xs italic text-[#878176]">
                No text was extracted from this file; this item is indexed using your context note.
              </div>
            )}
          </div>

          {/* Technical Metadata */}
          <div className="grid grid-cols-1 gap-2 border-t border-[#EFECE4] pt-4 font-mono text-[11px] text-[#878176] sm:grid-cols-2">
            <div className="truncate" title={item.id}>
              <span className="text-[#57534B]">ID:</span> {item.id}
            </div>
            <div className="truncate" title={item.stored_filename}>
              <span className="text-[#57534B]">Stored:</span> {item.stored_filename}
            </div>
          </div>
        </div>

        {/* Sticky Footer with Confirmed Delete */}
        <div className="border-t border-[#DFD9CD] bg-[#FAF9F5] px-5 py-3.5">
          {deleteError && (
            <div
              role="alert"
              className="mb-3 border border-[#E5A999] bg-[#FBF1EE] px-3 py-2 text-xs text-[#8F2D13]"
            >
              {deleteError}
            </div>
          )}

          {!confirmingDelete ? (
            <div className="flex items-center justify-between gap-4">
              <span className="font-mono text-[11px] text-[#878176]">
                Stored locally in ChromaDB &amp; uploads/
              </span>
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex h-9 items-center gap-1.5 border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#8F2D13] transition-colors hover:border-[#B84323] hover:bg-[#FBF1EE]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete item
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#E5A999] bg-[#FBF1EE] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#8F2D13]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Permanently delete this entry and unreferenced file?</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={isDeleting}
                  className="h-8 border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#57534B] hover:border-[#181715] hover:text-[#181715]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="inline-flex h-8 items-center gap-1.5 border border-[#B84323] bg-[#B84323] px-3 text-xs font-medium text-white hover:bg-[#9D361A] disabled:opacity-60"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    'Confirm delete'
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
