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

  async function handleCopyText() {
    if (!fullText) return;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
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
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#DFD9CD] bg-[#FAF9F5] px-5 py-4">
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
              className="mt-1.5 break-words font-serif text-xl font-medium leading-snug text-[#181715]"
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
              <span>Open</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="flex h-8 w-8 items-center justify-center border border-[#CFC8B9] bg-[#FFFFFF] text-[#57534B] transition-colors hover:border-[#181715] hover:text-[#181715]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {hasSearchScores && (
            <div className="flex flex-wrap items-center gap-2 border border-[#DFD9CD] bg-[#FAF9F5] px-3 py-2 font-mono text-[11px] tabular-nums">
              <span className="font-medium text-[#B84323]">
                {Math.round((item.score || 0) * 100)}%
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
                  <span className="text-[#181715]">Page {item.matched_page}</span>
                </>
              )}
            </div>
          )}

          {/* Source Preview */}
          {item.file_type === 'image' ? (
            <div className="border border-[#DFD9CD] bg-[#EFECE4] p-2.5">
              <a
                href={fileHref}
                target="_blank"
                rel="noreferrer"
                className="block"
              >
                <img
                  src={fileHref}
                  alt={item.filename}
                  className="mx-auto max-h-[380px] w-auto max-w-full border border-[#DFD9CD] bg-white object-contain"
                />
              </a>
            </div>
          ) : item.file_type === 'pdf' ? (
            <div className="border border-[#DFD9CD] bg-[#EFECE4]">
              <iframe
                src={pdfHref}
                title={item.filename}
                className="h-[340px] w-full bg-white"
              />
            </div>
          ) : null}

          {/* Context Note */}
          {item.note && (
            <div className="border border-[#DFD9CD] bg-[#EFECE4]/60 p-3.5">
              <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#878176]">
                Context
              </p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#181715]">
                <HighlightText text={item.note} terms={highlightTerms} />
              </p>
            </div>
          )}

          {/* Extracted Text */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#878176]">
                Extracted Text ({fullText.length} chars)
              </span>

              {fullText && (
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="inline-flex h-7 items-center gap-1.5 border border-[#CFC8B9] bg-[#FFFFFF] px-2 text-xs font-medium text-[#57534B] transition-colors hover:border-[#181715] hover:text-[#181715]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#256B4E]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              )}
            </div>

            {fullText ? (
              <pre className="max-h-[360px] overflow-auto whitespace-pre-wrap break-words border border-[#DFD9CD] bg-[#FAF9F5] p-3.5 font-mono text-xs leading-relaxed text-[#181715]">
                <HighlightText text={fullText} terms={highlightTerms} />
              </pre>
            ) : (
              <p className="border border-dashed border-[#DFD9CD] bg-[#FAF9F5] p-3 text-xs italic text-[#878176]">
                Indexed from context note.
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[#DFD9CD] bg-[#FAF9F5] px-5 py-3">
          {deleteError && (
            <div
              role="alert"
              className="mb-2.5 border border-[#E5A999] bg-[#FBF1EE] px-3 py-2 text-xs text-[#8F2D13]"
            >
              {deleteError}
            </div>
          )}

          {!confirmingDelete ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex h-8 items-center gap-1.5 border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#8F2D13] transition-colors hover:border-[#B84323] hover:bg-[#FBF1EE]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#E5A999] bg-[#FBF1EE] px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#8F2D13]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Delete this item permanently?</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={isDeleting}
                  className="h-7 border border-[#CFC8B9] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#57534B] hover:border-[#181715] hover:text-[#181715]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="inline-flex h-7 items-center gap-1.5 border border-[#B84323] bg-[#B84323] px-2.5 text-xs font-medium text-white hover:bg-[#9D361A] disabled:opacity-60"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Deleting
                    </>
                  ) : (
                    'Confirm'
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
