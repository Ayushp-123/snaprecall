import {
  ArrowUpRight,
  FileText,
  Hash,
  Layers,
  RotateCcw,
  SearchX,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { resolveFileUrl } from '../api';
import {
  classifySearchMatch,
  deriveHighlightTerms,
  formatTimestamp,
  getExtensionLabel,
  summarizeMatchBreakdown,
} from '../utils/format';
import HighlightText from './HighlightText';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'note', label: 'Notes' },
];

function ResultThumb({ item }) {
  const extLabel = getExtensionLabel(item);

  if (item.file_type === 'image') {
    return (
      <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E3DFD5] bg-[#EFECE4]">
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
    <div className="flex h-16 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] text-[#5C5850]">
      {item.file_type === 'pdf' ? (
        <FileText className="h-4 w-4 text-[#B84323]" aria-hidden="true" />
      ) : (
        <StickyNote className="h-4 w-4 text-[#5C5850]" aria-hidden="true" />
      )}
      <span className="font-mono text-[10px] font-medium tracking-wider text-[#857F74]">
        {extLabel}
      </span>
    </div>
  );
}

function MatchTypeBadge({ match }) {
  if (match.kind === 'exact') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#D8B98B] bg-[#FDF7EC] px-2 py-0.5 font-mono text-[10px] font-medium text-[#7A5218]">
        <Hash className="h-2.5 w-2.5" aria-hidden="true" />
        {match.label}
      </span>
    );
  }

  if (match.kind === 'hybrid') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2 py-0.5 font-mono text-[10px] font-medium text-[#B84323]">
        <Layers className="h-2.5 w-2.5" aria-hidden="true" />
        {match.label}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#C7D8D0] bg-[#EFF7F2] px-2 py-0.5 font-mono text-[10px] font-medium text-[#256B4E]">
      <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
      {match.label}
    </span>
  );
}

export default function SearchResultsView({
  items = [],
  typeCounts = { all: 0, image: 0, pdf: 0, note: 0 },
  activeTypeFilter = 'all',
  onChangeTypeFilter,
  onResetTypeFilter,
  activeQuery = '',
  isLoading = false,
  error = '',
  onClearSearch,
  onSelectItem,
  selectedId = null,
  unfilteredSearchCount = 0,
}) {
  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Searching workspace">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="flex gap-3.5 rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-4 animate-pulse"
          >
            <div className="h-16 w-20 shrink-0 rounded-xl bg-[#EFECE4]" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-4 w-1/3 rounded bg-[#EFECE4]" />
              <div className="h-3 w-5/6 rounded bg-[#F4F1EA]" />
              <div className="h-3 w-1/2 rounded bg-[#F4F1EA]" />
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

  const { lexicalHits, semanticOnlyHits } = summarizeMatchBreakdown(items);

  return (
    <section aria-label="Search results">
      {/* Focused Results Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E3DFD5] pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-serif text-2xl font-medium tracking-[-0.015em] text-[#1C1B18]">
            Results
          </h1>
          <span className="rounded-full bg-[#EFECE4] px-2 py-0.5 font-mono text-xs tabular-nums text-[#5C5850]">
            {items.length}
          </span>
          <span className="rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-xs text-[#1C1B18] shadow-[0_1px_1px_rgba(28,27,24,0.03)]">
            “{activeQuery}”
          </span>

          {items.length > 0 && (
            <span className="font-mono text-[11px] tabular-nums text-[#857F74]">
              {lexicalHits > 0 && `${lexicalHits} lexical`}
              {lexicalHits > 0 && semanticOnlyHits > 0 && ' · '}
              {semanticOnlyHits > 0 && `${semanticOnlyHits} semantic`}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClearSearch}
          className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1C1B18] shadow-[0_1px_2px_rgba(28,27,24,0.04)] transition-all duration-150 hover:border-[#1C1B18] hover:bg-[#1C1B18] hover:text-[#F6F4EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Clear
        </button>
      </div>

      {/* Quick File-Type Filters */}
      {unfilteredSearchCount > 0 && (
        <div
          className="mb-4 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter search results by type"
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
                    : 'border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850] hover:border-[#B84323]/55 hover:text-[#1C1B18]'
                }`}
              >
                <span>{filter.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-[#FDECE7]' : 'text-[#857F74]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Results List or Empty State */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] px-5 py-12 text-center shadow-[0_1px_2px_rgba(28,27,24,0.04)]">
          <SearchX className="mx-auto mb-2.5 h-6 w-6 text-[#857F74]" aria-hidden="true" />
          <p className="font-serif text-lg font-medium text-[#1C1B18]">
            No matches for “{activeQuery}”
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {unfilteredSearchCount > 0 && activeTypeFilter !== 'all' && (
              <button
                type="button"
                onClick={onResetTypeFilter}
                className="inline-flex h-8.5 items-center rounded-xl border border-[#B84323] bg-[#B84323] px-3 text-xs font-medium text-white shadow-[0_2px_6px_rgba(184,67,35,0.2)] transition-all duration-150 hover:bg-[#9E371B]"
              >
                Show all ({unfilteredSearchCount})
              </button>
            )}
            <button
              type="button"
              onClick={onClearSearch}
              className="inline-flex h-8.5 items-center rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1C1B18] transition-all duration-150 hover:border-[#1C1B18] hover:bg-[#1C1B18] hover:text-white"
            >
              Clear
            </button>
          </div>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const isSelected = selectedId === item.id;
            const itemTerms = deriveHighlightTerms(item.matched_terms, activeQuery);
            const bodyText = item.snippet || item.preview || item.note;
            const matchInfo = classifySearchMatch(item);
            const scorePercent =
              typeof item.score === 'number'
                ? Math.round(item.score * 100)
                : null;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`group flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                    isSelected
                      ? 'border-[#B84323] bg-[#FBF8F4] ring-1 ring-[#B84323]/25 shadow-[0_4px_14px_-4px_rgba(184,67,35,0.16)]'
                      : 'border-[#E3DFD5] bg-[#FFFFFF] hover:-translate-y-[1px] hover:border-[#B84323]/55 hover:shadow-[0_8px_20px_-10px_rgba(28,27,24,0.12)]'
                  }`}
                >
                  <ResultThumb item={item} />

                  <div className="min-w-0 flex-1">
                    {/* Filename + Ext + PDF Page + Date */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-[#1C1B18] group-hover:text-[#B84323]">
                          <HighlightText text={item.filename} terms={itemTerms} />
                        </span>
                        <span className="shrink-0 rounded-full border border-[#E3DFD5] bg-[#FAF8F3] px-2 py-0.5 font-mono text-[10px] uppercase text-[#5C5850]">
                          {getExtensionLabel(item)}
                        </span>
                        {item.matched_page > 0 && (
                          <span className="shrink-0 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2 py-0.5 font-mono text-[10px] font-medium text-[#B84323]">
                            Page {item.matched_page}
                          </span>
                        )}
                      </div>

                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#857F74]">
                        {formatTimestamp(item.created_at)}
                      </span>
                    </div>

                    {/* Matching Snippet */}
                    {bodyText && (
                      <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-[#2D2B27]">
                        <HighlightText text={bodyText} terms={itemTerms} />
                      </p>
                    )}

                    {/* Optional Context Note */}
                    {item.note && (
                      <p className="mt-1.5 line-clamp-1 border-l-2 border-[#B84323]/60 pl-2 text-xs text-[#5C5850]">
                        <HighlightText text={item.note} terms={itemTerms} />
                      </p>
                    )}

                    {/* Match Type Badge + Retrieval Signal Telemetry */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE4] pt-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <MatchTypeBadge match={matchInfo} />

                        {scorePercent !== null && (
                          <span className="rounded-full border border-[#E3DFD5] bg-[#FAF8F3] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#1C1B18]">
                            {scorePercent}%
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tabular-nums text-[#857F74]">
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
                        <span
                          className={
                            Number(item.semantic_score || 0) > 0
                              ? 'text-[#256B4E]'
                              : ''
                          }
                        >
                          Dense {Number(item.semantic_score || 0).toFixed(2)}
                        </span>
                        {typeof item.rrf_score === 'number' && (
                          <span className="text-[#5C5850]">
                            RRF {Number(item.rrf_score).toFixed(3)}
                          </span>
                        )}
                        {typeof item.rerank_score === 'number' && (
                          <span className="font-medium text-[#B84323]">
                            Rerank {Number(item.rerank_score).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <ArrowUpRight
                    className="mt-0.5 hidden h-4 w-4 shrink-0 text-[#857F74] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#B84323] sm:block"
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
