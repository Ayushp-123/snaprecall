import {
  ArrowUpRight,
  FileText,
  RotateCcw,
  SearchX,
  StickyNote,
  Sparkles,
} from 'lucide-react';
import { resolveFileUrl } from '../api';
import {
  deriveHighlightTerms,
  formatTimestamp,
  getExtensionLabel,
} from '../utils/format';
import HighlightText from './HighlightText';

function MediaThumb({ item }) {
  const extLabel = getExtensionLabel(item);

  if (item.file_type === 'image') {
    return (
      <div className="relative h-20 w-24 shrink-0 overflow-hidden border border-[#DFD9CD] bg-[#EFECE4]">
        <img
          src={resolveFileUrl(item.file_url)}
          alt={item.filename}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div className="flex h-20 w-24 shrink-0 flex-col items-center justify-center gap-1 border border-[#DFD9CD] bg-[#FAF9F5] text-[#57534B] transition-colors group-hover:bg-[#EFECE4]">
      {item.file_type === 'pdf' ? (
        <FileText className="h-5 w-5 text-[#B84323]" />
      ) : (
        <StickyNote className="h-5 w-5 text-[#57534B]" />
      )}
      <span className="font-mono text-[10px] font-medium tracking-wider text-[#878176]">
        {extLabel}
      </span>
    </div>
  );
}

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'note', label: 'Notes' },
];

export default function VaultList({
  items,
  totalVaultCount,
  typeCounts = { all: 0, image: 0, pdf: 0, note: 0 },
  activeTypeFilter,
  onChangeTypeFilter,
  onResetTypeFilter,
  isSearchActive,
  activeQuery,
  isLoading,
  error,
  onClearSearch,
  onSelectItem,
  selectedId,
  unfilteredSearchCount = 0,
}) {
  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading vault items">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="flex gap-4 border border-[#DFD9CD] bg-[#FFFFFF] p-4 animate-pulse"
          >
            <div className="h-20 w-24 shrink-0 bg-[#EFECE4]" />
            <div className="flex-1 space-y-2.5 py-1">
              <div className="h-4 w-1/3 bg-[#EFECE4]" />
              <div className="h-3 w-5/6 bg-[#F4F1EA]" />
              <div className="h-3 w-2/3 bg-[#F4F1EA]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="border border-[#E5A999] bg-[#FBF1EE] p-5 text-sm text-[#8F2D13]"
      >
        <p className="font-medium">Unable to reach local SnapRecall backend</p>
        <p className="mt-1 text-xs leading-relaxed text-[#57534B]">{error}</p>
      </div>
    );
  }

  const highlightTerms = isSearchActive
    ? deriveHighlightTerms([], activeQuery)
    : [];

  return (
    <div>
      {/* Section Header Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#DFD9CD] pb-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="font-serif text-2xl font-medium tracking-tight text-[#181715]">
              {isSearchActive ? 'Recall Results' : 'Vault Archive'}
            </h1>
            {isSearchActive && (
              <span className="border border-[#DFD9CD] bg-[#EFECE4] px-2 py-0.5 font-mono text-xs text-[#181715]">
                “{activeQuery}”
              </span>
            )}
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-[#878176]">
            {isSearchActive
              ? `${items.length} ${items.length === 1 ? 'match' : 'matches'} ranked by semantic meaning + keyword boost`
              : `${items.length} ${items.length === 1 ? 'entry' : 'entries'} shown · ${totalVaultCount} indexed locally`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isSearchActive && (
            <button
              type="button"
              onClick={onClearSearch}
              className="inline-flex h-8 items-center gap-1.5 border border-[#181715] bg-[#FFFFFF] px-3 text-xs font-medium text-[#181715] transition-colors hover:bg-[#181715] hover:text-[#F6F4EE]"
            >
              <RotateCcw className="h-3 w-3" />
              Clear search / Show all
            </button>
          )}
        </div>
      </div>

      {/* Compact Type Filter Pills */}
      <div
        className="mb-4 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Filter items by format"
      >
        {FILTER_OPTIONS.map((filter) => {
          const active = activeTypeFilter === filter.id;
          const count = typeCounts[filter.id] ?? 0;
          return (
            <button
              key={filter.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChangeTypeFilter?.(filter.id)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs transition-colors ${
                active
                  ? 'border-[#B84323] bg-[#B84323] font-medium text-white'
                  : 'border-[#DFD9CD] bg-[#FFFFFF] text-[#57534B] hover:border-[#181715] hover:text-[#181715]'
              }`}
            >
              <span>{filter.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? 'text-[#FDECE7]' : 'text-[#878176]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Empty States */}
      {items.length === 0 ? (
        isSearchActive ? (
          <div className="border border-[#DFD9CD] bg-[#FFFFFF] px-6 py-12 text-center">
            <SearchX className="mx-auto mb-3 h-7 w-7 text-[#878176]" />
            <h2 className="font-serif text-xl font-medium text-[#181715]">
              {unfilteredSearchCount > 0 && activeTypeFilter !== 'all'
                ? `No ${activeTypeFilter} matches for “${activeQuery}”`
                : `No matching records for “${activeQuery}”`}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#57534B]">
              {unfilteredSearchCount > 0 && activeTypeFilter !== 'all'
                ? `${unfilteredSearchCount} matches exist in other file types.`
                : totalVaultCount === 0
                  ? 'Your local vault has no indexed documents yet. Capture a screenshot, PDF, or note first.'
                  : 'Try broader conceptual wording, a phrase from your note, or clear the search to browse the full vault.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {unfilteredSearchCount > 0 && activeTypeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={onResetTypeFilter}
                  className="inline-flex h-9 items-center border border-[#B84323] bg-[#B84323] px-4 text-xs font-medium text-white hover:bg-[#9D361A]"
                >
                  Show all file types ({unfilteredSearchCount})
                </button>
              )}
              <button
                type="button"
                onClick={onClearSearch}
                className="inline-flex h-9 items-center border border-[#181715] bg-[#FFFFFF] px-4 text-xs font-medium text-[#181715] hover:bg-[#181715] hover:text-white"
              >
                Clear search / Show all
              </button>
            </div>
          </div>
        ) : totalVaultCount === 0 ? (
          <div className="border border-[#DFD9CD] bg-[#FFFFFF] px-6 py-14 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center border border-[#DFD9CD] bg-[#FAF9F5] text-[#B84323]">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="font-serif text-xl font-medium text-[#181715]">
              Your archival desk is empty
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#57534B]">
              Drop a screenshot, PDF document, or Markdown note in the Capture panel to extract its text locally and make it searchable by meaning and keyword.
            </p>
          </div>
        ) : (
          <div className="border border-[#DFD9CD] bg-[#FFFFFF] px-6 py-10 text-center">
            <p className="font-serif text-lg text-[#181715]">
              No items match the current type filter.
            </p>
            <button
              type="button"
              onClick={onResetTypeFilter}
              className="mt-3 inline-flex h-8 items-center border border-[#181715] px-3 text-xs font-medium text-[#181715] hover:bg-[#181715] hover:text-white"
            >
              Show all items ({totalVaultCount})
            </button>
          </div>
        )
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => {
            const isSelected = selectedId === item.id;
            const itemTerms = isSearchActive
              ? deriveHighlightTerms(item.matched_terms, activeQuery)
              : highlightTerms;
            const bodyText = isSearchActive
              ? item.snippet || item.preview || item.note
              : item.preview || item.note;
            const scorePercent =
              typeof item.score === 'number'
                ? Math.round(item.score * 100)
                : null;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className={`group flex w-full flex-col gap-3 border p-3.5 text-left transition-colors sm:flex-row sm:items-start sm:gap-4 ${
                    isSelected
                      ? 'border-[#B84323] bg-[#FBF8F4]'
                      : 'border-[#DFD9CD] bg-[#FFFFFF] hover:border-[#9B9385]'
                  }`}
                >
                  <MediaThumb item={item} />

                  <div className="min-w-0 flex-1">
                    {/* Top Metadata Line */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-[15px] font-semibold text-[#181715] group-hover:text-[#B84323]">
                          <HighlightText text={item.filename} terms={itemTerms} />
                        </span>
                        <span className="shrink-0 border border-[#DFD9CD] bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#57534B]">
                          {getExtensionLabel(item)}
                        </span>
                        {isSearchActive && item.matched_page > 0 && (
                          <span className="shrink-0 border border-[#E8C4B9] bg-[#FBF1EE] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#B84323]">
                            Page {item.matched_page}
                          </span>
                        )}
                      </div>

                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#878176]">
                        {formatTimestamp(item.created_at)}
                      </span>
                    </div>

                    {/* Extracted Preview or Ranked Snippet */}
                    {bodyText && (
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[#434039]">
                        <HighlightText text={bodyText} terms={itemTerms} />
                      </p>
                    )}

                    {/* Context Note Strip */}
                    {item.note && (
                      <div className="mt-2 flex items-baseline gap-1.5 border-l-2 border-[#B84323]/60 pl-2 text-xs text-[#57534B]">
                        <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#878176]">
                          Note
                        </span>
                        <span className="line-clamp-1">
                          <HighlightText text={item.note} terms={itemTerms} />
                        </span>
                      </div>
                    )}

                    {/* Search Match Metadata */}
                    {isSearchActive && scorePercent !== null && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#EFECE4] pt-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-medium tabular-nums text-[#B84323]">
                            {scorePercent}% match
                          </span>
                          <div
                            className="h-1.5 w-16 overflow-hidden bg-[#EFECE4]"
                            aria-hidden="true"
                          >
                            <div
                              className="h-full bg-[#B84323]"
                              style={{ width: `${Math.max(4, scorePercent)}%` }}
                            />
                          </div>
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-2 font-mono text-[10px] tabular-nums text-[#878176]"
                          title={
                            typeof item.rrf_score === 'number'
                              ? `Reciprocal Rank Fusion: ${item.rrf_score.toFixed(4)}`
                              : undefined
                          }
                        >
                          <span className="border border-[#DFD9CD] bg-[#FAF9F5] px-1.5 py-0.5 text-[#57534B]">
                            Semantic {Number(item.semantic_score || 0).toFixed(2)}
                          </span>
                          <span
                            className={`border px-1.5 py-0.5 ${
                              Number(item.lexical_score || 0) > 0
                                ? 'border-[#E8C4B9] bg-[#FBF1EE] text-[#B84323]'
                                : 'border-[#DFD9CD] bg-[#FAF9F5] text-[#878176]'
                            }`}
                          >
                            BM25{' '}
                            {Number(item.lexical_score || 0) > 0
                              ? Number(item.lexical_score).toFixed(2)
                              : '—'}
                          </span>
                          {typeof item.rrf_score === 'number' && (
                            <span className="border border-[#DFD9CD] bg-[#FAF9F5] px-1.5 py-0.5 text-[#57534B]">
                              RRF {Number(item.rrf_score).toFixed(3)}
                            </span>
                          )}
                          {typeof item.rerank_score === 'number' && (
                            <span className="border border-[#B84323]/40 bg-[#FBF1EE] px-1.5 py-0.5 font-medium text-[#B84323]">
                              Rerank {Number(item.rerank_score).toFixed(2)}
                            </span>
                          )}
                        </div>

                        {item.matched_terms?.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            {item.matched_terms.slice(0, 4).map((term) => (
                              <span
                                key={term}
                                className="bg-[#F7E3A1]/70 px-1.5 py-0.5 font-mono text-[10px] text-[#181715]"
                              >
                                {term}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <span
                    className="hidden sm:flex h-7 w-7 shrink-0 items-center justify-center text-[#878176] transition-transform group-hover:translate-x-0.5 group-hover:text-[#B84323]"
                    aria-hidden="true"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
