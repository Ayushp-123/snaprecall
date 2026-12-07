import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { fetchHealth, fetchItems, searchItems } from './api';
import DetailInspector from './components/DetailInspector';
import IngestPanel from './components/IngestPanel';
import RecentStrip from './components/RecentStrip';
import SearchHeader from './components/SearchHeader';
import VaultList from './components/VaultList';
import { deriveQuickQueries } from './utils/format';

function computeTypeCounts(items) {
  const counts = { all: items.length, image: 0, pdf: 0, note: 0 };
  for (const item of items) {
    if (item.file_type === 'image') counts.image += 1;
    else if (item.file_type === 'pdf') counts.pdf += 1;
    else counts.note += 1;
  }
  return counts;
}

export default function App() {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState('');

  const [vaultItems, setVaultItems] = useState([]);
  const [isLoadingVault, setIsLoadingVault] = useState(true);
  const [vaultError, setVaultError] = useState('');

  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [vaultOpen, setVaultOpen] = useState(false);
  const [vaultViewMode, setVaultViewMode] = useState('list');
  const [searchFilter, setSearchFilter] = useState('all');
  const [vaultFilter, setVaultFilter] = useState('all');
  const [selectedItem, setSelectedItem] = useState(null);

  const searchRequestSeq = useRef(0);
  const debounceTimer = useRef(null);

  const loadHealthAndVault = useCallback(async () => {
    setIsLoadingVault(true);
    setVaultError('');
    try {
      const [healthData, itemsData] = await Promise.all([
        fetchHealth().catch((err) => {
          setHealthError(err?.message || 'Backend unreachable');
          return null;
        }),
        fetchItems(),
      ]);
      if (healthData) {
        setHealth(healthData);
        setHealthError('');
      }
      setVaultItems(itemsData?.items || []);
    } catch (err) {
      setVaultError(
        err?.message || 'Backend unreachable at http://127.0.0.1:8000.'
      );
    } finally {
      setIsLoadingVault(false);
    }
  }, []);

  useEffect(() => {
    loadHealthAndVault();
  }, [loadHealthAndVault]);

  useEffect(() => {
    if (!vaultOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !selectedItem) {
        setVaultOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [vaultOpen, selectedItem]);

  const executeSearch = useCallback(async (rawQuery) => {
    const trimmed = (rawQuery || '').trim();
    if (!trimmed) {
      searchRequestSeq.current += 1;
      setActiveQuery('');
      setSearchResults([]);
      setSearchError('');
      setIsSearching(false);
      return;
    }

    const requestId = ++searchRequestSeq.current;
    setActiveQuery(trimmed);
    setVaultOpen(false);
    setIsSearching(true);
    setSearchError('');

    try {
      const data = await searchItems(trimmed, 6);
      if (searchRequestSeq.current !== requestId) return;
      setSearchResults(data?.results || []);
    } catch (err) {
      if (searchRequestSeq.current !== requestId) return;
      setSearchError(err?.message || 'Search failed.');
    } finally {
      if (searchRequestSeq.current === requestId) {
        setIsSearching(false);
      }
    }
  }, []);

  function handleQueryInputChange(nextValue) {
    setQueryInput(nextValue);
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }
    const trimmed = nextValue.trim();
    if (!trimmed) {
      executeSearch('');
      return;
    }
    if (trimmed.length >= 2) {
      debounceTimer.current = setTimeout(() => {
        executeSearch(trimmed);
      }, 280);
    }
  }

  function handleSubmitSearch(rawQuery) {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }
    executeSearch(rawQuery);
  }

  function handleQuickSearch(queryText) {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }
    setQueryInput(queryText);
    executeSearch(queryText);
  }

  function handleClearSearch() {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }
    searchRequestSeq.current += 1;
    setQueryInput('');
    setActiveQuery('');
    setSearchResults([]);
    setSearchError('');
    setSearchFilter('all');
    setIsSearching(false);
  }

  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  async function handleIngested(createdRecord) {
    setVaultItems((prev) => [
      createdRecord,
      ...prev.filter((item) => item.id !== createdRecord.id),
    ]);
    setHealth((prev) =>
      prev
        ? { ...prev, collection_count: (prev.collection_count ?? 0) + 1 }
        : prev
    );
    if (activeQuery) {
      executeSearch(activeQuery);
    }
  }

  function handleDeleted(deletedId) {
    setVaultItems((prev) => prev.filter((item) => item.id !== deletedId));
    setSearchResults((prev) => prev.filter((item) => item.id !== deletedId));
    setHealth((prev) =>
      prev
        ? {
            ...prev,
            collection_count: Math.max(0, (prev.collection_count ?? 1) - 1),
          }
        : prev
    );
    setSelectedItem(null);
  }

  const isSearchActive = activeQuery.length > 0;

  const searchTypeCounts = useMemo(
    () => computeTypeCounts(searchResults),
    [searchResults]
  );
  const vaultTypeCounts = useMemo(
    () => computeTypeCounts(vaultItems),
    [vaultItems]
  );

  const displayedSearchResults = useMemo(() => {
    if (searchFilter === 'all') return searchResults;
    return searchResults.filter((item) => item.file_type === searchFilter);
  }, [searchResults, searchFilter]);

  const displayedVaultItems = useMemo(() => {
    if (vaultFilter === 'all') return vaultItems;
    return vaultItems.filter((item) => item.file_type === vaultFilter);
  }, [vaultItems, vaultFilter]);

  const quickQueries = useMemo(
    () => deriveQuickQueries(vaultItems, 4),
    [vaultItems]
  );

  return (
    <div id="top" className="min-h-screen bg-[#F6F4EE] text-[#181715]">
      <SearchHeader
        queryInput={queryInput}
        onQueryInputChange={handleQueryInputChange}
        onSubmitSearch={handleSubmitSearch}
        onClearSearch={handleClearSearch}
        isSearchActive={isSearchActive}
        isSearching={isSearching}
        totalCount={vaultItems.length}
        health={health}
        healthError={healthError}
        vaultOpen={vaultOpen}
        onToggleVault={() => setVaultOpen((open) => !open)}
      />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {isSearchActive ? (
          <div className="mx-auto max-w-3xl">
            <VaultList
              mode="search"
              items={displayedSearchResults}
              totalVaultCount={vaultItems.length}
              typeCounts={searchTypeCounts}
              activeTypeFilter={searchFilter}
              onChangeTypeFilter={setSearchFilter}
              onResetTypeFilter={() => setSearchFilter('all')}
              isSearchActive
              activeQuery={activeQuery}
              isLoading={isSearching && searchResults.length === 0}
              error={searchError}
              onClearSearch={handleClearSearch}
              onSelectItem={setSelectedItem}
              selectedId={selectedItem?.id || null}
              unfilteredSearchCount={searchResults.length}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-7">
              <IngestPanel
                onIngested={handleIngested}
                onInspectItem={setSelectedItem}
              />
            </div>

            <div className="min-w-0 lg:col-span-5">
              <RecentStrip
                items={vaultItems}
                totalCount={vaultItems.length}
                typeCounts={vaultTypeCounts}
                quickQueries={quickQueries}
                health={health}
                healthError={healthError}
                isLoading={isLoadingVault}
                onSelectItem={setSelectedItem}
                onOpenVault={() => setVaultOpen(true)}
                onQuickSearch={handleQuickSearch}
              />
            </div>
          </div>
        )}
      </main>

      {/* On-Demand All Files Drawer / Sheet */}
      {vaultOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-[#181715]/30 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="All files"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setVaultOpen(false);
            }
          }}
        >
          <aside className="flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-[#DFD9CD] bg-[#F6F4EE] shadow-2xl md:rounded-l-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[#E3DDD0] bg-[#FAF8F3] px-5 py-3.5">
              <div className="flex items-baseline gap-2">
                <h2 className="font-serif text-xl font-medium text-[#181715]">
                  All Files
                </h2>
                <span className="rounded-full bg-[#EFECE4] px-2 py-0.5 font-mono text-xs tabular-nums text-[#57534B]">
                  {vaultItems.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setVaultOpen(false)}
                aria-label="Close all files"
                className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#D8D1C3] bg-[#FFFFFF] px-3 text-xs font-medium text-[#57534B] shadow-[0_1px_2px_rgba(24,23,21,0.04)] transition-all duration-150 hover:border-[#181715] hover:text-[#181715]"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              <VaultList
                mode="vault"
                viewMode={vaultViewMode}
                onChangeViewMode={setVaultViewMode}
                items={displayedVaultItems}
                totalVaultCount={vaultItems.length}
                typeCounts={vaultTypeCounts}
                activeTypeFilter={vaultFilter}
                onChangeTypeFilter={setVaultFilter}
                onResetTypeFilter={() => setVaultFilter('all')}
                isSearchActive={false}
                activeQuery=""
                isLoading={isLoadingVault}
                error={vaultError}
                onClearSearch={handleClearSearch}
                onSelectItem={setSelectedItem}
                selectedId={selectedItem?.id || null}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Detail Inspector Drawer */}
      <DetailInspector
        item={selectedItem}
        activeQuery={activeQuery}
        onClose={() => setSelectedItem(null)}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
