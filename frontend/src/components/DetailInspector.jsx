import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Hash,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { deleteItem, resolveFileUrl } from '../api';
import {
  classifySearchMatch,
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
  const matchInfo = hasSearchScores ? classifySearchMatch(item) : null;
  const highlightTerms = activeQuery
    ? deriveHighlightTerms(item.matched_terms, activeQuery)
    : [];
  const fullText = item.full_text || '';
  const matchedTerms = Array.isArray(item.matched_terms)
    ? item.matched_terms.filter(Boolean).slice(0, 6)
    : [];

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
      className="fixed inset-0 z-50 flex justify-end bg-[#1C1B18]/20 backdrop-blur-[1px] md:bg-[#1C1B18]/15 md:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${item.filename}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <aside className="flex h-full w-full flex-col overflow-hidden bg-[#FFFFFF] shadow-2xl md:max-w-lg lg:max-w-[560px] md:rounded-l-2xl md:border-l md:border-[#E3DFD5]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#EFECE4] bg-[#FAF8F3] px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] uppercase text-[#5C5850]">
                {getExtensionLabel(item)} · {getTypeLabel(item.file_type)}
              </span>
              {item.matched_page > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2 py-0.5 font-mono text-[10px] font-medium text-[#B84323]">
                  <Bookmark className="h-2.5 w-2.5" aria-hidden="true" />
                  Page {item.matched_page}
                </span>
              )}
              <span className="font-mono text-[11px] tabular-nums text-[#857F74]">
                {formatTimestamp(item.created_at)}
              </span>
            </div>
            <h2
              className="mt-1.5 break-words font-serif text-xl font-medium leading-snug text-[#1C1B18] sm:text-[22px]"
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
              className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1C1B18] shadow-[0_1px_2px_rgba(28,27,24,0.04)] transition-all duration-150 hover:border-[#B84323]/60 hover:text-[#B84323]"
            >
              <span>
                {item.file_type === 'pdf' && item.matched_page > 0
                  ? `Page ${item.matched_page}`
                  : 'Open'}
              </span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] text-[#5C5850] transition-all duration-150 hover:border-[#1C1B18] hover:bg-[#EFECE4]/60 hover:text-[#1C1B18]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Chunk / Page Citation & Retrieval Signal Metadata */}
          {hasSearchScores ? (
            <div className="space-y-2 rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {matchInfo?.kind === 'exact' ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#D8B98B] bg-[#FDF7EC] px-2 py-0.5 font-mono text-[10px] font-medium text-[#7A5218]">
                      <Hash className="h-2.5 w-2.5" aria-hidden="true" />
                      {matchInfo.label}
                    </span>
                  ) : matchInfo?.kind === 'hybrid' ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2 py-0.5 font-mono text-[10px] font-medium text-[#B84323]">
                      <Layers className="h-2.5 w-2.5" aria-hidden="true" />
                      {matchInfo.label}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#C7D8D0] bg-[#EFF7F2] px-2 py-0.5 font-mono text-[10px] font-medium text-[#256B4E]">
                      <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                      {matchInfo?.label || 'Semantic match'}
                    </span>
                  )}

                  <span className="rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#1C1B18]">
                    {Math.round((item.score || 0) * 100)}% relevance
                  </span>
                </div>

                {item.matched_page > 0 && (
                  <a
                    href={pdfHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2 py-0.5 font-mono text-[10px] font-medium text-[#B84323] hover:bg-[#B84323] hover:text-white"
                  >
                    <span>Cited Page {item.matched_page}</span>
                    <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[#EFECE4] pt-2 font-mono text-[10px] tabular-nums text-[#857F74]">
                <span
                  className={
                    Number(item.lexical_score || 0) > 0
                      ? 'font-medium text-[#7A5218]'
                      : ''
                  }
                >
                  BM25{' '}
                  {Number(item.lexical_score || 0) > 0
                    ? Number(item.lexical_score).toFixed(2)
                    : '—'}
                </span>
                <span className="text-[#E3DFD5]">|</span>
                <span className="text-[#256B4E]">
                  Dense {Number(item.semantic_score || 0).toFixed(2)}
                </span>
                <span className="text-[#E3DFD5]">|</span>
                <span className="text-[#5C5850]">
                  RRF {Number(item.rrf_score || 0).toFixed(3)}
                </span>
                {typeof item.rerank_score === 'number' && (
                  <>
                    <span className="text-[#E3DFD5]">|</span>
                    <span className="font-medium text-[#B84323]">
                      Rerank {Number(item.rerank_score).toFixed(2)}
                    </span>
                  </>
                )}
                {matchedTerms.length > 0 && (
                  <>
                    <span className="text-[#E3DFD5]">|</span>
                    <span className="truncate text-[#5C5850]">
                      Terms: {matchedTerms.join(', ')}
                    </span>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] px-3 py-2 font-mono text-[10px] tabular-nums text-[#5C5850]">
              <span>
                {getTypeLabel(item.file_type)} · {fullText.length} chars extracted
              </span>
              {item.sha256 && (
                <span className="text-[#857F74]" title={item.sha256}>
                  SHA {item.sha256.slice(0, 12)}
                </span>
              )}
            </div>
          )}

          {/* Source Preview */}
          {item.file_type === 'image' ? (
            <div className="rounded-2xl border border-[#E3DFD5] bg-[#EFECE4]/70 p-2.5">
              <a
                href={fileHref}
                target="_blank"
                rel="noreferrer"
                className="block overflow-hidden rounded-xl"
              >
                <img
                  src={fileHref}
                  alt={item.filename}
                  className="mx-auto max-h-[380px] w-auto max-w-full rounded-xl border border-[#E3DFD5] bg-white object-contain"
                />
              </a>
            </div>
          ) : item.file_type === 'pdf' ? (
            <div className="overflow-hidden rounded-2xl border border-[#E3DFD5] bg-[#EFECE4]">
              <div className="flex items-center justify-between gap-2 border-b border-[#E3DFD5] bg-[#FAF8F3] px-3 py-2 font-mono text-[10px] text-[#5C5850]">
                <span>
                  {item.matched_page > 0
                    ? `PDF · Page ${item.matched_page}`
                    : 'PDF Document'}
                </span>
                <a
                  href={pdfHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#B84323] hover:underline"
                >
                  <span>
                    {item.matched_page > 0
                      ? `Jump to Page ${item.matched_page}`
                      : 'Open PDF'}
                  </span>
                  <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                </a>
              </div>
              <iframe
                key={pdfHref}
                src={pdfHref}
                title={item.filename}
                className="h-[340px] w-full bg-white sm:h-[380px]"
              />
            </div>
          ) : null}

          {/* Context Note */}
          {item.note && (
            <div className="rounded-xl border border-[#DFD9CD] bg-[#FAF8F3] p-3.5">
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
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#D8D1C3] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#57534B] transition-all duration-150 hover:border-[#181715] hover:text-[#181715]"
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
              <pre className="max-h-[360px] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#DFD9CD] bg-[#FAF9F5] p-3.5 font-mono text-xs leading-relaxed text-[#181715]">
                <HighlightText text={fullText} terms={highlightTerms} />
              </pre>
            ) : (
              <p className="rounded-xl border border-dashed border-[#DFD9CD] bg-[#FAF9F5] p-3 text-xs italic text-[#878176]">
                Indexed from context note.
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[#EFECE4] bg-[#FAF8F3] px-5 py-3">
          {deleteError && (
            <div
              role="alert"
              className="mb-2.5 rounded-xl border border-[#E5A999] bg-[#FBF1EE] px-3 py-2 text-xs text-[#8F2D13]"
            >
              {deleteError}
            </div>
          )}

          {!confirmingDelete ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#D8D1C3] bg-[#FFFFFF] px-3 text-xs font-medium text-[#8F2D13] transition-all duration-150 hover:border-[#B84323] hover:bg-[#FBF1EE]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5A999] bg-[#FBF1EE] px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#8F2D13]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Delete this item permanently?</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={isDeleting}
                  className="h-7 rounded-lg border border-[#CFC8B9] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#57534B] transition-colors duration-150 hover:border-[#181715] hover:text-[#181715]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#B84323] bg-[#B84323] px-2.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#9D361A] disabled:opacity-60"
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
