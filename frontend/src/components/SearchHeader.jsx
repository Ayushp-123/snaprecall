import { useEffect, useRef } from 'react';
import { Plus, Search, X } from 'lucide-react';

export default function SearchHeader({
  queryInput,
  onQueryInputChange,
  onSubmitSearch,
  onClearSearch,
  isSearchActive,
  isSearching,
  totalCount,
  health,
  healthError,
  onOpenMobileIngest,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(event) {
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  function handleFormSubmit(event) {
    event.preventDefault();
    onSubmitSearch(queryInput);
  }

  function handleInputKeyDown(event) {
    if (event.key === 'Escape') {
      if (queryInput || isSearchActive) {
        event.preventDefault();
        onClearSearch();
      } else {
        inputRef.current?.blur();
      }
    }
  }

  const isHealthy = Boolean(health && health.status === 'ok');

  return (
    <header className="sticky top-0 z-30 border-b border-[#DFD9CD] bg-[#F6F4EE]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:gap-6 lg:px-8">
        {/* Wordmark & Local Vault Status */}
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onClearSearch();
            }}
            className="flex items-center gap-2.5 group focus:outline-none"
          >
            <span
              className="flex h-8 w-8 items-center justify-center border border-[#181715] bg-[#FFFFFF] text-[#181715] transition-colors group-hover:border-[#B84323]"
              aria-hidden="true"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect
                  x="2"
                  y="2"
                  width="12"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <circle cx="8" cy="8" r="2.2" fill="#B84323" />
              </svg>
            </span>
            <span className="font-serif text-[23px] font-medium leading-none tracking-[-0.02em] text-[#181715]">
              SnapRecall
            </span>
          </a>

          <div
            className="hidden sm:flex items-center gap-1.5 border border-[#DFD9CD] bg-[#EFECE4] px-2.5 py-1 font-mono text-[11px] text-[#57534B]"
            title={
              healthError
                ? healthError
                : isHealthy
                  ? `Model: ${health.embedding_model} · OCR ${health.ocr_ready ? 'ready' : 'lazy'}`
                  : 'Checking local index...'
            }
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                healthError
                  ? 'bg-[#B84323]'
                  : isHealthy
                    ? 'bg-[#256B4E]'
                    : 'bg-[#878176]'
              }`}
            />
            <span className="tabular-nums">
              {healthError
                ? 'offline'
                : `${totalCount} ${totalCount === 1 ? 'item' : 'items'}`}
            </span>
          </div>
        </div>

        {/* Command Search Bar */}
        <form
          onSubmit={handleFormSubmit}
          className="order-3 flex w-full items-center gap-2 lg:order-2 lg:flex-1"
          role="search"
          aria-label="Search SnapRecall vault"
        >
          <div className="relative flex flex-1 items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#878176]"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              role="searchbox"
              value={queryInput}
              onChange={(e) => onQueryInputChange(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search by meaning, error code, concept, or note..."
              aria-label="Search screenshots, PDFs, and notes"
              className="h-10 w-full border border-[#CFC8B9] bg-[#FFFFFF] pl-10 pr-20 text-sm text-[#181715] placeholder:text-[#878176] transition-colors focus:border-[#B84323] focus:outline-none"
            />

            <div className="absolute right-2.5 flex items-center gap-1.5">
              {queryInput ? (
                <button
                  type="button"
                  onClick={onClearSearch}
                  aria-label="Clear search"
                  className="flex h-6 w-6 items-center justify-center text-[#57534B] hover:text-[#181715] focus:outline-none"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-block border border-[#DFD9CD] bg-[#F6F4EE] px-1.5 py-0.5 font-mono text-[10px] text-[#878176]">
                  /
                </kbd>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={!queryInput.trim() && !isSearchActive}
            className="h-10 shrink-0 border border-[#181715] bg-[#181715] px-4 text-xs font-medium tracking-wide text-[#F6F4EE] transition-colors hover:border-[#B84323] hover:bg-[#B84323] disabled:cursor-not-allowed disabled:border-[#DFD9CD] disabled:bg-[#EFECE4] disabled:text-[#878176]"
          >
            {isSearching ? 'Searching...' : 'Search'}
          </button>

          {(isSearchActive || queryInput.trim().length > 0) && (
            <button
              type="button"
              onClick={onClearSearch}
              className="hidden sm:inline-flex h-10 shrink-0 items-center border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#57534B] transition-colors hover:border-[#181715] hover:text-[#181715]"
            >
              Show all
            </button>
          )}
        </form>

        {/* Mobile / Tablet Capture Modal Trigger */}
        <div className="order-2 ml-auto flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={onOpenMobileIngest}
            className="inline-flex h-9 items-center gap-1.5 border border-[#B84323] bg-[#B84323] px-3 text-xs font-medium text-white transition-colors hover:bg-[#9D361A]"
          >
            <Plus className="h-3.5 w-3.5" />
            Capture
          </button>
        </div>
      </div>
    </header>
  );
}
