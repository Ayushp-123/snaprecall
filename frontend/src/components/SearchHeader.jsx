import { useEffect, useRef } from 'react';
import { FolderOpen, Search, X } from 'lucide-react';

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
  vaultOpen,
  onToggleVault,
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
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:gap-4">
        {/* Wordmark & Health Dot */}
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onClearSearch();
            }}
            className="flex items-center gap-2 group focus:outline-none"
          >
            <span
              className="flex h-7 w-7 items-center justify-center border border-[#181715] bg-[#FFFFFF] text-[#181715] transition-colors group-hover:border-[#B84323]"
              aria-hidden="true"
            >
              <svg
                width="14"
                height="14"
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
            <span className="font-serif text-[21px] font-medium leading-none tracking-[-0.02em] text-[#181715]">
              SnapRecall
            </span>
          </a>

          <span
            className={`h-2 w-2 rounded-full ${
              healthError
                ? 'bg-[#B84323]'
                : isHealthy
                  ? 'bg-[#256B4E]'
                  : 'bg-[#878176]'
            }`}
            title={healthError ? 'Backend offline' : isHealthy ? 'Ready' : 'Connecting'}
            aria-label={healthError ? 'Offline' : isHealthy ? 'Ready' : 'Connecting'}
          />
        </div>

        {/* All Files Trigger (right on mobile row 1, right edge on desktop) */}
        <div className="order-2 ml-auto flex items-center lg:order-3 lg:ml-0 shrink-0">
          <button
            type="button"
            onClick={onToggleVault}
            aria-expanded={vaultOpen}
            className={`inline-flex h-9 items-center gap-1.5 border px-3 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
              vaultOpen
                ? 'border-[#B84323] bg-[#B84323] text-white shadow-[0_1px_2px_rgba(184,67,35,0.2)]'
                : 'border-[#CFC8B9] bg-[#FFFFFF] text-[#181715] hover:border-[#181715] hover:bg-[#FAF9F5]'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All Files</span>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                vaultOpen ? 'text-[#FDECE7]' : 'text-[#878176]'
              }`}
            >
              ({totalCount})
            </span>
          </button>
        </div>

        {/* Search Input */}
        <form
          onSubmit={handleFormSubmit}
          className="order-3 flex w-full items-center gap-2 lg:order-2 lg:flex-1"
          role="search"
          aria-label="Search vault"
        >
          <div className="relative flex flex-1 items-center">
            <Search
              className={`pointer-events-none absolute left-3 h-4 w-4 transition-colors ${
                isSearchActive ? 'text-[#B84323]' : 'text-[#878176]'
              }`}
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              role="searchbox"
              value={queryInput}
              onChange={(e) => onQueryInputChange(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search..."
              aria-label="Search vault"
              className={`h-9 w-full border bg-[#FFFFFF] pl-9 pr-10 text-sm text-[#181715] placeholder:text-[#878176] transition-all focus:border-[#B84323] focus:outline-none focus:ring-2 focus:ring-[#B84323]/15 ${
                isSearchActive ? 'border-[#9B9385]' : 'border-[#CFC8B9]'
              }`}
            />

            <div className="absolute right-2 flex items-center">
              {queryInput ? (
                <button
                  type="button"
                  onClick={onClearSearch}
                  aria-label="Clear search"
                  className="flex h-6 w-6 items-center justify-center text-[#57534B] transition-colors hover:text-[#181715] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center border border-[#DFD9CD] bg-[#F6F4EE] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#878176]">
                  /
                </kbd>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={!queryInput.trim() && !isSearchActive}
            className="h-9 shrink-0 border border-[#181715] bg-[#181715] px-3.5 text-xs font-medium text-[#F6F4EE] transition-all hover:border-[#B84323] hover:bg-[#B84323] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/30 disabled:cursor-not-allowed disabled:border-[#DFD9CD] disabled:bg-[#EFECE4] disabled:text-[#878176]"
          >
            {isSearching ? '...' : 'Search'}
          </button>
        </form>
      </div>
    </header>
  );
}
