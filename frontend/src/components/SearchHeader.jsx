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
    <header className="sticky top-0 z-30 border-b border-[#E3DDD0] bg-[#F6F4EE]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:gap-4">
        {/* Wordmark & Health Dot */}
        <div className="flex shrink-0 items-center gap-2.5">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onClearSearch();
            }}
            className="group flex items-center gap-2.5 focus:outline-none"
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#DFD9CD] bg-[#FFFFFF] text-[#181715] shadow-[0_1px_2px_rgba(24,23,21,0.06)] transition-all duration-150 group-hover:border-[#B84323] group-hover:shadow-[0_2px_8px_rgba(184,67,35,0.16)]"
              aria-hidden="true"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect
                  x="2"
                  y="2"
                  width="12"
                  height="12"
                  rx="2.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <circle cx="8" cy="8" r="2.3" fill="#B84323" />
              </svg>
            </span>
            <span className="font-serif text-[22px] font-medium leading-none tracking-[-0.025em] text-[#181715]">
              SnapRecall
            </span>
          </a>

          <span
            className={`h-2 w-2 rounded-full ring-2 ring-[#FFFFFF] ${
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

        {/* All Files Trigger */}
        <div className="order-2 ml-auto flex shrink-0 items-center lg:order-3 lg:ml-0">
          <button
            type="button"
            onClick={onToggleVault}
            aria-expanded={vaultOpen}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/30 ${
              vaultOpen
                ? 'border-[#B84323] bg-[#B84323] text-white shadow-[0_2px_8px_rgba(184,67,35,0.28)]'
                : 'border-[#D8D1C3] bg-[#FFFFFF] text-[#181715] shadow-[0_1px_2px_rgba(24,23,21,0.05)] hover:border-[#B84323]/60 hover:bg-[#FAF9F5]'
            }`}
          >
            <FolderOpen
              className={`h-3.5 w-3.5 ${vaultOpen ? 'text-white' : 'text-[#B84323]'}`}
              aria-hidden="true"
            />
            <span>All Files</span>
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                vaultOpen
                  ? 'bg-white/20 text-white'
                  : 'bg-[#EFECE4] text-[#57534B]'
              }`}
            >
              {totalCount}
            </span>
          </button>
        </div>

        {/* Integrated Command Search Bar */}
        <form
          onSubmit={handleFormSubmit}
          className="order-3 w-full lg:order-2 lg:flex-1"
          role="search"
          aria-label="Search vault"
        >
          <div
            className={`flex items-center gap-1.5 rounded-xl border bg-[#FFFFFF] p-1 shadow-[0_1px_3px_rgba(24,23,21,0.05)] transition-all duration-150 focus-within:border-[#B84323] focus-within:ring-4 focus-within:ring-[#B84323]/12 ${
              isSearchActive
                ? 'border-[#B84323]/55'
                : 'border-[#CFC8B9] hover:border-[#B3AC9E]'
            }`}
          >
            <Search
              className={`ml-2 h-4 w-4 shrink-0 transition-colors duration-150 ${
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
              className="h-8 min-w-0 flex-1 bg-transparent px-1.5 text-sm text-[#181715] placeholder:text-[#878176] focus:outline-none"
            />

            {queryInput ? (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="Clear search"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#57534B] transition-colors duration-150 hover:bg-[#EFECE4] hover:text-[#181715] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center rounded-md border border-[#DFD9CD] bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#878176]">
                /
              </kbd>
            )}

            <button
              type="submit"
              disabled={!queryInput.trim() && !isSearchActive}
              className="h-8 shrink-0 rounded-lg bg-[#181715] px-3.5 text-xs font-medium text-[#F6F4EE] transition-all duration-150 hover:bg-[#B84323] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/30 disabled:cursor-not-allowed disabled:bg-[#EFECE4] disabled:text-[#878176]"
            >
              {isSearching ? '...' : 'Search'}
            </button>
          </div>
        </form>
      </div>
    </header>
  );
}
