import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HardDrive, Layers } from 'lucide-react';
import { fetchHealth, fetchItems, searchItems } from './api';
import DetailInspector from './components/DetailInspector';
import IngestPanel from './components/IngestPanel';
import SearchHeader from './components/SearchHeader';
import VaultList from './components/VaultList';

const TYPE_FILTERS = [
  { id: 'all', label: 'All items' },
  { id: 'image', label: 'Screenshots' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'note', label: 'Notes' },
];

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

  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedItem, setSelectedItem] = useState(null);
  const [mobileIngestOpen, setMobileIngestOpen] = useState(false);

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
        err?.message ||
          'Ensure the FastAPI server is running on http://127.0.0.1:8000.'
      );
    } finally {
      setIsLoadingVault(false);
    }
  }, []);

  useEffect(() => {
    loadHealthAndVault();
  }, [loadHealthAndVault]);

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

  function handleClearSearch() {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }
    searchRequestSeq.current += 1;
    setQueryInput('');
    setActiveQuery('');
    setSearchResults([]);
    setSearchError('');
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

  const typeCounts = useMemo(() => {
    const source = isSearchActive ? searchResults : vaultItems;
    const counts = { all: source.length, image: 0, pdf: 0, note: 0 };
    for (const item of source) {
      if (item.file_type === 'image') counts.image += 1;
      else if (item.file_type === 'pdf') counts.pdf += 1;
      else counts.note += 1;
    }
    return counts;
  }, [isSearchActive, searchResults, vaultItems]);

  const displayedItems = useMemo(() => {
    const source = isSearchActive ? searchResults : vaultItems;
    if (typeFilter === 'all') return source;
    return source.filter((item) => item.file_type === typeFilter);
  }, [isSearchActive, searchResults, vaultItems, typeFilter]);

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
        onOpenMobileIngest={() => setMobileIngestOpen(true)}
      />

      <main className="mx-auto grid max-w-[1400px] grid-cols-1 items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[350px_1fr] lg:px-8">
        {/* Left Rail: Capture Desk & Local Index Controls */}
        <aside className="hidden lg:sticky lg:top-20 lg:block space-y-4">
          <IngestPanel onIngested={handleIngested} />

          {/* Type Filter Card */}
          <div className="border border-[#DFD9CD] bg-[#FFFFFF] p-4">
            <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#878176]">
              <Layers className="h-3.5 w-3.5" />
              <span>Filter by format</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {TYPE_FILTERS.map((filter) => {
                const active = typeFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setTypeFilter(filter.id)}
                    className={`flex items-center justify-between border px-2.5 py-2 text-xs transition-colors ${
                      active
                        ? 'border-[#181715] bg-[#181715] font-medium text-[#F6F4EE]'
                        : 'border-[#DFD9CD] bg-[#FAF9F5] text-[#57534B] hover:border-[#9B9385] hover:text-[#181715]'
                    }`}
                  >
                    <span>{filter.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? 'text-[#DFD9CD]' : 'text-[#878176]'
                      }`}
                    >
                      {typeCounts[filter.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Local-First Privacy Ledger */}
          <div className="border border-[#DFD9CD] bg-[#EFECE4]/70 px-4 py-3 text-xs text-[#57534B]">
            <div className="flex items-center gap-2 font-medium text-[#181715]">
              <HardDrive className="h-3.5 w-3.5 text-[#B84323]" />
              <span>100% Local Retrieval</span>
            </div>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#6E695F]">
              RapidOCR · pypdf · all-MiniLM-L6-v2 · ChromaDB cosine index
            </p>
          </div>
        </aside>

        {/* Main Workspace Stream */}
        <section className="min-w-0">
          {/* Compact Format Filter Strip on Mobile/Tablet */}
          <div className="mb-4 flex flex-wrap gap-1.5 lg:hidden">
            {TYPE_FILTERS.map((filter) => {
              const active = typeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setTypeFilter(filter.id)}
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs ${
                    active
                      ? 'border-[#181715] bg-[#181715] font-medium text-[#F6F4EE]'
                      : 'border-[#DFD9CD] bg-[#FFFFFF] text-[#57534B]'
                  }`}
                >
                  <span>{filter.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    {typeCounts[filter.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <VaultList
            items={displayedItems}
            totalVaultCount={vaultItems.length}
            activeTypeFilter={typeFilter}
            onResetTypeFilter={() => setTypeFilter('all')}
            isSearchActive={isSearchActive}
            activeQuery={activeQuery}
            isLoading={isSearchActive ? isSearching && searchResults.length === 0 : isLoadingVault}
            error={isSearchActive ? searchError : vaultError}
            onClearSearch={handleClearSearch}
            onSelectItem={setSelectedItem}
            selectedId={selectedItem?.id || null}
            unfilteredSearchCount={searchResults.length}
          />
        </section>
      </main>

      {/* Mobile Capture Modal */}
      {mobileIngestOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#181715]/40 p-4 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Capture to SnapRecall vault"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobileIngestOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md">
            <IngestPanel
              isModal
              onIngested={handleIngested}
              onCloseModal={() => setMobileIngestOpen(false)}
            />
          </div>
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
