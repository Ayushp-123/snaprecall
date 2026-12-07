import { useEffect, useRef } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';

export default function SearchHeader({
  queryInput,
  onQueryInputChange,
  onSubmitSearch,
  onClearSearch,
  isSearchActive,
  isSearching,
  enableShortcut = true,
  onBackHome,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (!enableShortcut) return undefined;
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
  }, [enableShortcut]);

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

  return (
    <div className="border-b border-[#E3DFD5] bg-[#F6F4EE]/90 backdrop-blur-md md:sticky md:top-0 md:z-20">
      <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-4 py-3 sm:px-6 lg:px-8">
        {isSearchActive && onBackHome && (
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Back to workspace"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#E3DFD5] bg-[#FFFFFF] px-3 text-xs font-medium text-[#5C5850] transition-colors hover:border-[#1C1B18] hover:text-[#1C1B18]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Back</span>
          </button>
        )}

        <form
          onSubmit={handleFormSubmit}
          className="min-w-0 flex-1"
          role="search"
          aria-label="Search workspace"
        >
          <div
            className={`flex items-center gap-1.5 rounded-xl border bg-[#FFFFFF] p-1 shadow-[0_1px_3px_rgba(28,27,24,0.05)] transition-all duration-150 focus-within:border-[#B84323] focus-within:ring-4 focus-within:ring-[#B84323]/12 ${
              isSearchActive
                ? 'border-[#B84323]/55'
                : 'border-[#CFC8B9] hover:border-[#B3AC9E]'
            }`}
          >
            <Search
              className={`ml-2 h-4 w-4 shrink-0 transition-colors duration-150 ${
                isSearchActive ? 'text-[#B84323]' : 'text-[#857F74]'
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
              placeholder="Search screenshots, PDFs, notes..."
              aria-label="Search vault"
              className="h-8 min-w-0 flex-1 bg-transparent px-1.5 text-sm text-[#1C1B18] placeholder:text-[#857F74] focus:outline-none"
            />

            {queryInput ? (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="Clear search"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#5C5850] transition-colors duration-150 hover:bg-[#EFECE4] hover:text-[#1C1B18]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center rounded-md border border-[#E3DFD5] bg-[#FAF8F3] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#857F74]">
                /
              </kbd>
            )}

            <button
              type="submit"
              disabled={!queryInput.trim() && !isSearchActive}
              className="h-8 shrink-0 rounded-lg bg-[#1C1B18] px-3.5 text-xs font-medium text-[#F6F4EE] transition-all duration-150 hover:bg-[#B84323] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#EFECE4] disabled:text-[#857F74]"
            >
              {isSearching ? '...' : 'Search'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
