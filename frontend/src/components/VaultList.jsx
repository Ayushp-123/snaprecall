import {
  ArrowUpRight,
  FileText,
  LayoutGrid,
  LayoutList,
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
      <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-[#DFD9CD] bg-[#EFECE4]">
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
    <div className="flex h-16 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-[#DFD9CD] bg-[#FAF8F3] text-[#57534B]">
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

function GridThumb({ item }) {
  const extLabel = getExtensionLabel(item);

  if (item.file_type === 'image') {
    return (
      <div className="relative h-28 w-full overflow-hidden border-b border-[#EFECE4] bg-[#EFECE4]">
        <img
          src={resolveFileUrl(item.file_url)}
          alt={item.filename}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
        <span className="absolute right-2 top-2 rounded-full border border-[#DFD9CD] bg-[#FFFFFF]/90 px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#57534B]">
          {extLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="flex h-28 w-full flex-col justify-between border-b border-[#EFECE4] bg-[#FAF8F3] p-3">
      <div className="flex items-center justify-between gap-2">
        {item.file_type === 'pdf' ? (
          <FileText className="h-4 w-4 shrink-0 text-[#B84323]" />
        ) : (
          <StickyNote className="h-4 w-4 shrink-0 text-[#57534B]" />
        )}
        <span className="rounded-full border border-[#DFD9CD] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#57534B]">
          {extLabel}
        </span>
      </div>
      <p className="line-clamp-3 text-xs leading-relaxed text-[#57534B]">
        {item.preview || item.note || 'Indexed locally'}
      </p>
    </div>
  );
}

export default function VaultList({
  mode = 'search', // 'search' | 'vault'
  libraryTitle = '',
  viewMode = 'list', // 'list' | 'grid' (vault mode)
  onChangeViewMode,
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
            className="flex gap-3.5 rounded-2xl border border-[#DFD9CD] bg-[#FFFFFF] p-3.5 animate-pulse"
          >
            <div className="h-16 w-20 shrink-0 rounded-xl bg-[#EFECE4]" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3.5 w-1/3 rounded bg-[#EFECE4]" />
              <div className="h-3 w-5/6 rounded bg-[#F4F1EA]" />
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
        className="rounded-2xl border border-[#E5A999] bg-[#FBF1EE] p-4 text-xs text-[#8F2D13]"
      >
        {error}
      </div>
    );
  }

  const highlightTerms = isSearchActive
    ? deriveHighlightTerms([], activeQuery)
    : [];
  const effectiveViewMode = mode === 'vault' ? viewMode : 'list';

  return (
    <div>
      {/* Library Page Header (vault mode) */}
      {mode === 'vault' && libraryTitle && (
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E3DFD5] pb-3">
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-serif text-2xl font-medium tracking-[-0.015em] text-[#1C1B18]">
              {libraryTitle}
            </h1>
            <span className="rounded-full bg-[#EFECE4] px-2 py-0.5 font-mono text-xs tabular-nums text-[#5C5850]">
              {items.length}
            </span>
          </div>
        </div>
      )}

      {/* Search Results Header */}
      {mode === 'search' && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DDD0] pb-3">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="font-serif text-2xl font-medium tracking-[-0.015em] text-[#181715]">
              Results ({items.length})
            </h1>
            <span className="rounded-full border border-[#DFD9CD] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-xs text-[#181715] shadow-[0_1px_1px_rgba(24,23,21,0.03)]">
              “{activeQuery}”
            </span>
          </div>

          <button
            type="button"
            onClick={onClearSearch}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#D8D1C3] bg-[#FFFFFF] px-3 text-xs font-medium text-[#181715] shadow-[0_1px_2px_rgba(24,23,21,0.04)] transition-all duration-150 hover:border-[#181715] hover:bg-[#181715] hover:text-[#F6F4EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
          >
            <RotateCcw className="h-3 w-3" />
            Clear
          </button>
        </div>
      )}

      {/* Filter Pills + Vault Grid/List View Switcher */}
      {(mode === 'vault' || unfilteredSearchCount > 0) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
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
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                    active
                      ? 'border-[#B84323] bg-[#B84323] font-medium text-white shadow-[0_2px_6px_rgba(184,67,35,0.22)]'
                      : 'border-[#DFD9CD] bg-[#FFFFFF] text-[#57534B] hover:border-[#B84323]/55 hover:text-[#181715]'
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

          {mode === 'vault' && (
            <div
              role="group"
              aria-label="Vault layout"
              className="inline-flex shrink-0 items-center rounded-xl border border-[#DFD9CD] bg-[#EFECE4] p-0.5"
            >
              <button
                type="button"
                aria-label="List view"
                aria-pressed={effectiveViewMode === 'list'}
                onClick={() => onChangeViewMode?.('list')}
                className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 text-[11px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                  effectiveViewMode === 'list'
                    ? 'bg-[#FFFFFF] font-medium text-[#181715] shadow-[0_1px_2px_rgba(24,23,21,0.06)]'
                    : 'text-[#57534B] hover:text-[#181715]'
                }`}
              >
                <LayoutList
                  className={`h-3.5 w-3.5 ${
                    effectiveViewMode === 'list' ? 'text-[#B84323]' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>List</span>
              </button>
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={effectiveViewMode === 'grid'}
                onClick={() => onChangeViewMode?.('grid')}
                className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 text-[11px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                  effectiveViewMode === 'grid'
                    ? 'bg-[#FFFFFF] font-medium text-[#181715] shadow-[0_1px_2px_rgba(24,23,21,0.06)]'
                    : 'text-[#57534B] hover:text-[#181715]'
                }`}
              >
                <LayoutGrid
                  className={`h-3.5 w-3.5 ${
                    effectiveViewMode === 'grid' ? 'text-[#B84323]' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>Grid</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Empty States */}
      {items.length === 0 ? (
        isSearchActive ? (
          <div className="rounded-2xl border border-[#DFD9CD] bg-[#FFFFFF] px-5 py-10 text-center shadow-[0_1px_2px_rgba(24,23,21,0.04)]">
            <SearchX className="mx-auto mb-2.5 h-6 w-6 text-[#878176]" />
            <p className="font-serif text-lg font-medium text-[#181715]">
              No matches for “{activeQuery}”
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {unfilteredSearchCount > 0 && activeTypeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={onResetTypeFilter}
                  className="inline-flex h-8.5 items-center rounded-xl border border-[#B84323] bg-[#B84323] px-3 text-xs font-medium text-white shadow-[0_2px_6px_rgba(184,67,35,0.2)] transition-all duration-150 hover:bg-[#9D361A]"
                >
                  Show all ({unfilteredSearchCount})
                </button>
              )}
              <button
                type="button"
                onClick={onClearSearch}
                className="inline-flex h-8.5 items-center rounded-xl border border-[#D8D1C3] bg-[#FFFFFF] px-3 text-xs font-medium text-[#181715] transition-all duration-150 hover:border-[#181715] hover:bg-[#181715] hover:text-white"
              >
                Clear
              </button>
            </div>
          </div>
        ) : totalVaultCount === 0 ? (
          <div className="rounded-2xl border border-[#DFD9CD] bg-[#FFFFFF] px-5 py-10 text-center">
            <p className="font-serif text-lg text-[#181715]">No files yet.</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DFD9CD] bg-[#FFFFFF] px-5 py-8 text-center">
            <p className="text-sm text-[#57534B]">No items in this category.</p>
            <button
              type="button"
              onClick={onResetTypeFilter}
              className="mt-3 inline-flex h-8.5 items-center rounded-xl border border-[#D8D1C3] bg-[#FFFFFF] px-3 text-xs font-medium text-[#181715] transition-all duration-150 hover:border-[#181715] hover:bg-[#181715] hover:text-white"
            >
              Show all ({totalVaultCount})
            </button>
          </div>
        )
      ) : effectiveViewMode === 'grid' ? (
        <ul className="grid grid-cols-2 gap-3">
          {items.map((item) => {
            const isSelected = selectedId === item.id;
            const bodyText = item.preview || item.note;
            return (
              <li key={item.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className={`group flex h-full min-w-0 w-full flex-col overflow-hidden rounded-xl border text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                    isSelected
                      ? 'border-[#B84323] bg-[#FBF8F4] shadow-[0_2px_10px_rgba(184,67,35,0.12)]'
                      : 'border-[#E0D9CA] bg-[#FFFFFF] hover:-translate-y-[1px] hover:border-[#B84323]/55 hover:shadow-[0_6px_16px_-8px_rgba(24,23,21,0.12)]'
                  }`}
                >
                  <GridThumb item={item} />

                  <div className="flex min-w-0 flex-1 flex-col justify-between p-3">
                    <div className="min-w-0">
                      <p
                        className="truncate text-xs font-semibold text-[#181715] group-hover:text-[#B84323]"
                        title={item.filename}
                      >
                        {item.filename}
                      </p>
                      {item.file_type === 'image' && bodyText && (
                        <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#57534B]">
                          {bodyText}
                        </p>
                      )}
                      {item.note && (
                        <p className="mt-1 line-clamp-1 border-l-2 border-[#B84323]/60 pl-1.5 text-[11px] text-[#57534B]">
                          {item.note}
                        </p>
                      )}
                    </div>

                    <p className="mt-2 truncate font-mono text-[10px] tabular-nums text-[#878176]">
                      {formatTimestamp(item.created_at)}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="space-y-3">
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
                  className={`group flex w-full items-start gap-3.5 rounded-2xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                    isSelected
                      ? 'border-[#B84323] bg-[#FBF8F4] shadow-[0_2px_10px_rgba(184,67,35,0.12)]'
                      : 'border-[#E0D9CA] bg-[#FFFFFF] hover:-translate-y-[1px] hover:border-[#B84323]/50 hover:shadow-[0_8px_20px_-10px_rgba(24,23,21,0.12)]'
                  }`}
                >
                  <MediaThumb item={item} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-[#181715] group-hover:text-[#B84323]">
                          <HighlightText text={item.filename} terms={itemTerms} />
                        </span>
                        <span className="shrink-0 rounded-full border border-[#DFD9CD] bg-[#FAF8F3] px-2 py-0.5 font-mono text-[10px] uppercase text-[#57534B]">
                          {getExtensionLabel(item)}
                        </span>
                        {isSearchActive && item.matched_page > 0 && (
                          <span className="shrink-0 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2 py-0.5 font-mono text-[10px] font-medium text-[#B84323]">
                            Page {item.matched_page}
                          </span>
                        )}
                      </div>

                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#878176]">
                        {formatTimestamp(item.created_at)}
                      </span>
                    </div>

                    {bodyText && (
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug text-[#434039]">
                        <HighlightText text={bodyText} terms={itemTerms} />
                      </p>
                    )}

                    {item.note && (
                      <p className="mt-1.5 line-clamp-1 border-l-2 border-[#B84323]/60 pl-2 text-xs text-[#57534B]">
                        <HighlightText text={item.note} terms={itemTerms} />
                      </p>
                    )}

                    {isSearchActive && scorePercent !== null && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#EFECE4] pt-2 font-mono text-[10px] tabular-nums text-[#878176]">
                        <span className="rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2 py-0.5 font-semibold text-[#B84323]">
                          {scorePercent}%
                        </span>
                        <span className="rounded-full border border-[#DFD9CD] bg-[#FAF8F3] px-2 py-0.5 text-[#57534B]">
                          Semantic {Number(item.semantic_score || 0).toFixed(2)}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 ${
                            Number(item.lexical_score || 0) > 0
                              ? 'border-[#E8C4B9] bg-[#FBF1EE] text-[#B84323]'
                              : 'border-[#DFD9CD] bg-[#FAF8F3] text-[#878176]'
                          }`}
                        >
                          BM25{' '}
                          {Number(item.lexical_score || 0) > 0
                            ? Number(item.lexical_score).toFixed(2)
                            : '—'}
                        </span>
                        {typeof item.rrf_score === 'number' && (
                          <span className="px-1 text-[#57534B]">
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
                    className="mt-0.5 hidden h-4 w-4 shrink-0 text-[#878176] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#B84323] sm:block"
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
