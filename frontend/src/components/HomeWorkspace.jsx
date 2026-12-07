import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Clock,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Search,
  StickyNote,
  X,
} from 'lucide-react';
import { resolveFileUrl } from '../api';
import {
  formatModelShortName,
  formatTimestamp,
  getExtensionLabel,
} from '../utils/format';
import IngestPanel from './IngestPanel';

function RecentAddedThumb({ item }) {
  const extLabel = getExtensionLabel(item);

  if (item.file_type === 'image') {
    return (
      <div className="relative h-26 w-full overflow-hidden border-b border-[#EFECE4] bg-[#EFECE4]">
        <img
          src={resolveFileUrl(item.file_url)}
          alt={item.filename}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <span className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-black/5" />
        <span className="absolute right-2 top-2 rounded-full border border-[#E3DFD5] bg-[#FFFFFF]/90 px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#5C5850] backdrop-blur-xs">
          {extLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="flex h-26 w-full flex-col justify-between border-b border-[#EFECE4] bg-[#FAF8F3] p-3">
      <div className="flex items-center justify-between gap-1.5">
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-lg border ${
            item.file_type === 'pdf'
              ? 'border-[#E8C4B9] bg-[#FBF1EE] text-[#B84323]'
              : 'border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850]'
          }`}
        >
          {item.file_type === 'pdf' ? (
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </span>
        <span className="rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#5C5850]">
          {extLabel}
        </span>
      </div>
      <p className="line-clamp-3 text-[11px] leading-[1.45] text-[#5C5850]">
        {item.preview || item.note || 'Indexed locally'}
      </p>
    </div>
  );
}

export default function HomeWorkspace({
  queryInput,
  onQueryInputChange,
  onSubmitSearch,
  onClearSearch,
  isSearching,
  quickQueries = [],
  vaultItems = [],
  recentAccessedItems = [],
  typeCounts = { all: 0, image: 0, pdf: 0, note: 0 },
  health,
  healthError,
  isLoadingVault,
  enableGlobalPaste = true,
  onIngested,
  onSelectItem,
  onNavigate,
  onQuickSearch,
}) {
  const heroInputRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(event) {
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        enableGlobalPaste &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        event.preventDefault();
        heroInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enableGlobalPaste]);

  function handleFormSubmit(event) {
    event.preventDefault();
    onSubmitSearch(queryInput);
  }

  function handleInputKeyDown(event) {
    if (event.key === 'Escape') {
      if (queryInput) {
        event.preventDefault();
        onClearSearch();
      } else {
        heroInputRef.current?.blur();
      }
    }
  }

  const recentAdded = vaultItems.slice(0, 4);
  const recentAccessed = recentAccessedItems.slice(0, 4);

  const isHealthy = Boolean(health && health.status === 'ok');
  const isEngineReady = Boolean(
    isHealthy && health.model_ready && health.ocr_ready
  );
  const statusLabel = healthError
    ? 'Offline'
    : isEngineReady
      ? 'Ready'
      : isHealthy
        ? 'Warming up'
        : 'Connecting';

  const librarySegments = [
    { id: 'all', label: 'All Files', count: typeCounts.all, icon: FolderOpen },
    { id: 'image', label: 'Images', count: typeCounts.image, icon: ImageIcon },
    { id: 'pdf', label: 'PDFs', count: typeCounts.pdf, icon: FileText },
    { id: 'note', label: 'Notes', count: typeCounts.note, icon: StickyNote },
  ];

  return (
    <div className="space-y-6">
      {/* Editorial Hero, Status Strip & Command Search */}
      <section
        aria-label="Workspace search"
        className="space-y-4 border-b border-[#E3DFD5] pb-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-3 py-1 font-mono text-[10px] tracking-wide text-[#5C5850] shadow-[0_1px_2px_rgba(28,27,24,0.03)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                healthError
                  ? 'bg-[#B84323]'
                  : isEngineReady
                    ? 'bg-[#256B4E]'
                    : 'bg-[#857F74]'
              }`}
              aria-hidden="true"
            />
            <span className="font-medium text-[#1C1B18]">{statusLabel}</span>
            <span className="text-[#CFC8B9]">·</span>
            <span className="tabular-nums">{typeCounts.all} files</span>
            {health?.status === 'ok' && (
              <>
                <span className="text-[#CFC8B9]">·</span>
                <span className="tabular-nums">
                  {health.collection_count ?? 0} chunks
                </span>
                <span className="hidden text-[#CFC8B9] sm:inline">·</span>
                <span className="hidden text-[#857F74] sm:inline">
                  {formatModelShortName(health.embedding_model)}
                </span>
              </>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-3 font-mono text-[10px] text-[#857F74]">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-md border border-[#E3DFD5] bg-[#FFFFFF] px-1.5 py-0.5 text-[#1C1B18] shadow-[0_1px_0_#E3DFD5]">
                /
              </kbd>
              Search
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-md border border-[#E3DFD5] bg-[#FFFFFF] px-1.5 py-0.5 text-[#1C1B18] shadow-[0_1px_0_#E3DFD5]">
                Ctrl+V
              </kbd>
              Paste
            </span>
          </div>
        </div>

        <h1 className="font-serif text-[34px] font-medium leading-[1.06] tracking-[-0.03em] text-[#1C1B18] sm:text-[42px] lg:text-[46px]">
          Your knowledge, within reach.
        </h1>

        <form
          onSubmit={handleFormSubmit}
          role="search"
          aria-label="Global workspace search"
          className="max-w-3xl"
        >
          <div className="flex items-center gap-1.5 rounded-2xl border border-[#CFC8B9] bg-[#FFFFFF] p-1.5 shadow-[0_2px_4px_rgba(28,27,24,0.04),0_16px_36px_-18px_rgba(28,27,24,0.16)] transition-all duration-150 focus-within:border-[#B84323] focus-within:ring-4 focus-within:ring-[#B84323]/14 hover:border-[#B3AC9E]">
            <Search
              className="ml-2.5 h-4.5 w-4.5 shrink-0 text-[#857F74]"
              aria-hidden="true"
            />
            <input
              ref={heroInputRef}
              type="text"
              role="searchbox"
              value={queryInput}
              onChange={(e) => onQueryInputChange(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search screenshots, PDFs, notes..."
              aria-label="Search workspace"
              className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-[#1C1B18] placeholder:text-[#857F74] focus:outline-none sm:text-[15px]"
            />

            {queryInput ? (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="Clear search"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#5C5850] transition-colors hover:bg-[#EFECE4] hover:text-[#1C1B18]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center rounded-lg border border-[#E3DFD5] bg-[#FAF8F3] px-2 py-1 font-mono text-[11px] leading-none text-[#857F74]">
                /
              </kbd>
            )}

            <button
              type="submit"
              disabled={!queryInput.trim()}
              className="h-10 shrink-0 rounded-xl bg-[#1C1B18] px-5 text-xs font-semibold tracking-wide text-[#F6F4EE] transition-all duration-150 hover:bg-[#B84323] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/30 disabled:cursor-not-allowed disabled:bg-[#EFECE4] disabled:text-[#857F74]"
            >
              {isSearching ? '...' : 'Search'}
            </button>
          </div>

          {quickQueries.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-[#EFECE4] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#5C5850]">
                Try
              </span>
              {quickQueries.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => onQuickSearch(term)}
                  className="inline-flex items-center rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-3 py-1 font-mono text-[11px] text-[#1C1B18] shadow-[0_1px_2px_rgba(28,27,24,0.03)] transition-all duration-150 hover:border-[#B84323] hover:bg-[#FBF1EE] hover:text-[#B84323] active:scale-[0.98]"
                >
                  {term}
                </button>
              ))}
            </div>
          )}
        </form>
      </section>

      {/* Cohesive Segmented Library Bar */}
      <nav
        aria-label="Library overview"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-2 shadow-[0_1px_2px_rgba(28,27,24,0.04)]"
      >
        <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-[#EFECE4]/70 p-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          {librarySegments.map((seg) => {
            const Icon = seg.icon;
            return (
              <button
                key={seg.id}
                type="button"
                onClick={() => onNavigate(seg.id)}
                className="group flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-[#5C5850] transition-all duration-150 hover:bg-[#FFFFFF] hover:text-[#1C1B18] hover:shadow-[0_1px_2px_rgba(28,27,24,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 sm:justify-start"
              >
                <span className="flex items-center gap-1.5">
                  <Icon
                    className="h-3.5 w-3.5 text-[#857F74] transition-colors group-hover:text-[#B84323]"
                    aria-hidden="true"
                  />
                  <span>{seg.label}</span>
                </span>
                <span className="rounded-full bg-[#FFFFFF]/80 px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums text-[#5C5850] group-hover:bg-[#FBF1EE] group-hover:text-[#B84323]">
                  {seg.count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('all')}
          className="hidden items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] font-medium text-[#5C5850] transition-colors hover:text-[#B84323] md:inline-flex"
        >
          <span>Open library</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </nav>

      {/* Main Workspace Grid: Quick Capture + Curated Recent Cards */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Tactile Quick Capture Studio */}
        <div className="min-w-0 xl:col-span-7">
          <IngestPanel
            title="Quick Capture"
            enableGlobalPaste={enableGlobalPaste}
            onIngested={onIngested}
            onInspectItem={onSelectItem}
          />
        </div>

        {/* Curated Recent Rail */}
        <div className="min-w-0 space-y-5 xl:col-span-5">
          {/* Recently Added */}
          <section
            aria-label="Recently added documents"
            className="sr-card overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EFECE4] bg-[#FAF8F3] px-4 py-3.5">
              <h2 className="font-serif text-[19px] font-medium leading-none tracking-[-0.01em] text-[#1C1B18]">
                Recently added
              </h2>

              <button
                type="button"
                onClick={() => onNavigate('all')}
                className="inline-flex items-center gap-1 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#B84323] transition-colors hover:border-[#B84323] hover:bg-[#B84323] hover:text-white"
              >
                <span>All Files</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5">
              {isLoadingVault ? (
                <div className="grid grid-cols-2 gap-3" aria-busy="true">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="overflow-hidden rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] animate-pulse"
                    >
                      <div className="h-26 w-full bg-[#EFECE4]" />
                      <div className="space-y-1.5 bg-[#FFFFFF] p-2.5">
                        <div className="h-3 w-3/4 rounded bg-[#EFECE4]" />
                        <div className="h-2.5 w-1/2 rounded bg-[#F4F1EA]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : recentAdded.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E3DFD5] bg-[#FAF8F3] px-4 py-8 text-center">
                  <p className="font-serif text-base text-[#5C5850]">
                    No files yet.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {recentAdded.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="sr-card-interactive group flex min-w-0 w-full flex-col overflow-hidden rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] text-left shadow-[0_1px_2px_rgba(28,27,24,0.03)] hover:-translate-y-0.5 hover:border-[#B84323]/60 hover:shadow-[0_10px_24px_-10px_rgba(28,27,24,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
                    >
                      <RecentAddedThumb item={item} />
                      <div className="min-w-0 p-3">
                        <p
                          className="truncate text-xs font-semibold text-[#1C1B18] group-hover:text-[#B84323]"
                          title={item.filename}
                        >
                          {item.filename}
                        </p>
                        <p className="mt-1 truncate font-mono text-[10px] tabular-nums text-[#857F74]">
                          {item.note || formatTimestamp(item.created_at)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Recently Accessed (rendered cleanly when accessed items exist) */}
          {recentAccessed.length > 0 && (
            <section
              aria-label="Recently accessed documents"
              className="sr-card overflow-hidden rounded-2xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#EFECE4] bg-[#FAF8F3] px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#B84323]" aria-hidden="true" />
                  <h2 className="font-serif text-[19px] font-medium leading-none tracking-[-0.01em] text-[#1C1B18]">
                    Recently accessed
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('recent')}
                  className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-[#5C5850] transition-colors hover:text-[#B84323]"
                >
                  <span>View all</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2 p-3.5">
                {recentAccessed.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="sr-card-interactive group flex w-full items-center gap-3 rounded-xl border border-[#E3DFD5] bg-[#FAF8F3]/60 p-2 text-left hover:-translate-y-[1px] hover:border-[#B84323]/55 hover:bg-[#FFFFFF] hover:shadow-[0_6px_16px_-8px_rgba(28,27,24,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
                  >
                    {item.file_type === 'image' ? (
                      <img
                        src={resolveFileUrl(item.file_url)}
                        alt={item.filename}
                        loading="lazy"
                        className="h-10 w-12 shrink-0 rounded-lg border border-[#E3DFD5] bg-[#EFECE4] object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850]">
                        {item.file_type === 'pdf' ? (
                          <FileText
                            className="h-4 w-4 text-[#B84323]"
                            aria-hidden="true"
                          />
                        ) : (
                          <StickyNote className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className="truncate text-xs font-semibold text-[#1C1B18] group-hover:text-[#B84323]"
                          title={item.filename}
                        >
                          {item.filename}
                        </p>
                        <span className="shrink-0 rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#5C5850]">
                          {getExtensionLabel(item)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-[#857F74]">
                        {item.note || formatTimestamp(item.created_at)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
