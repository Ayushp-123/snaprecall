import {
  ArrowUpRight,
  FileText,
  RotateCcw,
  SearchX,
  StickyNote,
} from 'lucide-react';
import { resolveFileUrl } from '../api';
import {
  deriveHighlightTerms,
  formatTimestamp,
  getExtensionLabel,
} from '../utils/format';
import HighlightText from './HighlightText';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'note', label: 'Notes' },
];

function MediaThumb({ item }) {
  const extLabel = getExtensionLabel(item);

  if (item.file_type === 'image') {
    return (
      <div className="relative h-16 w-20 shrink-0 overflow-hidden border border-[#DFD9CD] bg-[#EFECE4]">
        <img
          src={resolveFileUrl(item.file_url)}
          alt={item.filename}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="flex h-16 w-20 shrink-0 flex-col items-center justify-center gap-1 border border-[#DFD9CD] bg-[#FAF9F5] text-[#57534B]">
      {item.file_type === 'pdf' ? (
        <FileText className="h-4 w-4 text-[#B84323]" />
      ) : (
        <StickyNote className="h-4 w-4 text-[#57534B]" />
      )}
      <span className="font-mono text-[10px] font-medium tracking-wider text-[#878176]">
        {extLabel}
      </span>
    </div>
  );
}

export default function VaultList({
  mode = 'search', // 'search' | 'vault'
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
      <div className="space-y-2.5" aria-busy="true" aria-label="Loading items">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="flex gap-3 border border-[#DFD9CD] bg-[#FFFFFF] p-3 animate-pulse"
          >
            <div className="h-16 w-20 shrink-0 bg-[#EFECE4]" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3.5 w-1/3 bg-[#EFECE4]" />
              <div className="h-3 w-5/6 bg-[#F4F1EA]" />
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
        className="border border-[#E5A999] bg-[#FBF1EE] p-4 text-xs text-[#8F2D13]"
      >
        {error}
      </div>
    );
  }

  const highlightTerms = isSearchActive
    ? deriveHighlightTerms([], activeQuery)
    : [];

  return (
    <div>
      {/* Search Results Header (shown in search mode; drawer supplies header in vault mode) */}
      {mode === 'search' && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD9CD] pb-2.5">
          <div className="flex flex-wrap items-baseline gap-2">
            <h1 className="font-serif text-xl font-medium text-[#181715]">
              Results ({items.length})
            </h1>
            <span className="border border-[#DFD9CD] bg-[#EFECE4] px-2 py-0.5 font-mono text-xs text-[#181715]">
              “{activeQuery}”
            </span>
          </div>

          <button
            type="button"
            onClick={onClearSearch}
            className="inline-flex h-8 items-center gap-1.5 border border-[#181715] bg-[#FFFFFF] px-3 text-xs font-medium text-[#181715] transition-colors hover:bg-[#181715] hover:text-[#F6F4EE]"
          >
            <RotateCcw className="h-3 w-3" />
            Clear
          </button>
        </div>
      )}

      {/* Compact Type Filter Pills */}
      {(mode === 'vault' || unfilteredSearchCount > 0) && (
        <div
          className="mb-3 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter by type"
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
      )}

      {/* Empty States */}
      {items.length === 0 ? (
        isSearchActive ? (
          <div className="border border-[#DFD9CD] bg-[#FFFFFF] px-5 py-10 text-center">
            <SearchX className="mx-auto mb-2.5 h-6 w-6 text-[#878176]" />
            <p className="font-serif text-lg font-medium text-[#181715]">
              No matches for “{activeQuery}”
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {unfilteredSearchCount > 0 && activeTypeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={onResetTypeFilter}
                  className="inline-flex h-8 items-center border border-[#B84323] bg-[#B84323] px-3 text-xs font-medium text-white hover:bg-[#9D361A]"
                >
                  Show all ({unfilteredSearchCount})
                </button>
              )}
              <button
                type="button"
                onClick={onClearSearch}
                className="inline-flex h-8 items-center border border-[#181715] bg-[#FFFFFF] px-3 text-xs font-medium text-[#181715] hover:bg-[#181715] hover:text-white"
              >
                Clear
              </button>
            </div>
          </div>
        ) : totalVaultCount === 0 ? (
          <div className="border border-[#DFD9CD] bg-[#FFFFFF] px-5 py-10 text-center">
            <p className="font-serif text-lg text-[#181715]">No files yet.</p>
          </div>
        ) : (
          <div className="border border-[#DFD9CD] bg-[#FFFFFF] px-5 py-8 text-center">
            <p className="text-sm text-[#57534B]">No items in this category.</p>
            <button
              type="button"
              onClick={onResetTypeFilter}
              className="mt-3 inline-flex h-8 items-center border border-[#181715] px-3 text-xs font-medium text-[#181715] hover:bg-[#181715] hover:text-white"
            >
              Show all ({totalVaultCount})
            </button>
          </div>
        )
      ) : (
        <ul className="space-y-2">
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
                  className={`group flex w-full items-start gap-3 border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#B84323] bg-[#FBF8F4]'
                      : 'border-[#DFD9CD] bg-[#FFFFFF] hover:border-[#9B9385]'
                  }`}
                >
                  <MediaThumb item={item} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-[#181715] group-hover:text-[#B84323]">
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

                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#878176]">
                        {formatTimestamp(item.created_at)}
                      </span>
                    </div>

                    {bodyText && (
                      <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[#434039]">
                        <HighlightText text={bodyText} terms={itemTerms} />
                      </p>
                    )}

                    {item.note && (
                      <p className="mt-1.5 line-clamp-1 border-l-2 border-[#B84323]/60 pl-2 text-xs text-[#57534B]">
                        <HighlightText text={item.note} terms={itemTerms} />
                      </p>
                    )}

                    {isSearchActive && scorePercent !== null && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#EFECE4] pt-1.5 font-mono text-[10px] tabular-nums text-[#878176]">
                        <span className="font-medium text-[#B84323]">
                          {scorePercent}%
                        </span>
                        <span className="text-[#57534B]">
                          Semantic {Number(item.semantic_score || 0).toFixed(2)}
                        </span>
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
                        {typeof item.rrf_score === 'number' && (
                          <span className="text-[#57534B]">
                            RRF {Number(item.rrf_score).toFixed(3)}
                          </span>
                        )}
                        {typeof item.rerank_score === 'number' && (
                          <span className="font-medium text-[#B84323]">
                            Rerank {Number(item.rerank_score).toFixed(2)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <ArrowUpRight
                    className="mt-0.5 hidden h-4 w-4 shrink-0 text-[#878176] group-hover:text-[#B84323] sm:block"
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
