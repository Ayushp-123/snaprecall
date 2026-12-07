import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchHealth,
  fetchItems,
  getConfiguredApiBase,
  searchItems,
} from './api';
import DetailInspector from './components/DetailInspector';
import HomeWorkspace from './components/HomeWorkspace';
import IngestPanel from './components/IngestPanel';
import LibraryView from './components/LibraryView';
import {
  DesktopAndTabletSidebar,
  MobileNavShell,
} from './components/NavSidebar';
import SearchHeader from './components/SearchHeader';
import SearchResultsView from './components/SearchResultsView';
import SettingsView from './components/SettingsView';
import {
  deriveQuickQueries,
  loadLibrarySortOrder,
  loadLibraryViewMode,
  loadRecentAccessedIds,
  pruneRecentAccessedIds,
  recordRecentAccessedId,
  resolveRecentAccessedItems,
  saveLibrarySortOrder,
  saveLibraryViewMode,
  saveRecentAccessedIds,
} from './utils/format';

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
  const [activeNav, setActiveNav] = useState('home'); // 'home' | 'all' | 'image' | 'pdf' | 'note' | 'recent' | 'settings'
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState('');
  const [isRefreshingHealth, setIsRefreshingHealth] = useState(false);

  const [vaultItems, setVaultItems] = useState([]);
  const [isLoadingVault, setIsLoadingVault] = useState(true);
  const [vaultError, setVaultError] = useState('');

  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchFilter, setSearchFilter] = useState('all');

  const [libraryViewMode, setLibraryViewMode] = useState(() =>
    loadLibraryViewMode()
  );
  const [librarySortBy, setLibrarySortBy] = useState(() =>
    loadLibrarySortOrder()
  );
  const [libraryFilterQuery, setLibraryFilterQuery] = useState('');

  const [recentAccessedIds, setRecentAccessedIds] = useState(() =>
    loadRecentAccessedIds()
  );
  const [selectedItem, setSelectedItem] = useState(null);
  const [captureModalOpen, setCaptureModalOpen] = useState(false);

  const searchRequestSeq = useRef(0);
  const debounceTimer = useRef(null);
  const configuredApiBase = getConfiguredApiBase();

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
      const loadedItems = itemsData?.items || [];
      setVaultItems(loadedItems);
      setRecentAccessedIds((prevIds) => {
        const pruned = pruneRecentAccessedIds(prevIds, loadedItems);
        if (pruned.length !== prevIds.length) {
          saveRecentAccessedIds(pruned);
        }
        return pruned;
      });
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

  const handleRefreshHealth = useCallback(async () => {
    if (isRefreshingHealth) return;
    setIsRefreshingHealth(true);
    try {
      const healthData = await fetchHealth();
      setHealth(healthData);
      setHealthError('');
    } catch (err) {
      setHealthError(err?.message || 'Backend unreachable');
    } finally {
      setIsRefreshingHealth(false);
    }
  }, [isRefreshingHealth]);

  useEffect(() => {
    if (!captureModalOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !selectedItem) {
        setCaptureModalOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [captureModalOpen, selectedItem]);

  const openInspectorItem = useCallback((item) => {
    if (!item) return;
    setSelectedItem(item);
    if (item.id) {
      setRecentAccessedIds((prevIds) => {
        const nextIds = recordRecentAccessedId(prevIds, item.id);
        saveRecentAccessedIds(nextIds);
        return nextIds;
      });
    }
  }, []);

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

  const clearPendingSearch = useCallback(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
  }, []);

  function handleQueryInputChange(nextValue) {
    setQueryInput(nextValue);
    clearPendingSearch();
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

  function handleSubmitSearch(rawQuery, { syncInput = false } = {}) {
    clearPendingSearch();
    if (syncInput) {
      setQueryInput(rawQuery);
    }
    executeSearch(rawQuery);
  }

  function handleQuickSearch(queryText) {
    handleSubmitSearch(queryText, { syncInput: true });
  }

  function handleClearSearch() {
    clearPendingSearch();
    searchRequestSeq.current += 1;
    setQueryInput('');
    setActiveQuery('');
    setSearchResults([]);
    setSearchError('');
    setSearchFilter('all');
    setIsSearching(false);
  }

  function handleSelectNav(nextNav) {
    setActiveNav(nextNav);
    setLibraryFilterQuery('');
    if (activeQuery || queryInput) {
      handleClearSearch();
    }
  }

  function handleChangeLibraryViewMode(nextMode) {
    setLibraryViewMode(nextMode);
    saveLibraryViewMode(nextMode);
  }

  function handleChangeLibrarySortBy(nextSort) {
    setLibrarySortBy(nextSort);
    saveLibrarySortOrder(nextSort);
  }

  function handleClearRecentAccessed() {
    setRecentAccessedIds([]);
    saveRecentAccessedIds([]);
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
    setRecentAccessedIds((prevIds) => {
      const nextIds = prevIds.filter((id) => id !== deletedId);
      saveRecentAccessedIds(nextIds);
      return nextIds;
    });
    setHealth((prev) =>
      prev
        ? {
            ...prev,
            collection_count: Math.max(0, (prev.collection_count ?? 1) - 1),
          }
        : prev
    );
    if (selectedItem?.id === deletedId) {
      setSelectedItem(null);
    }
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

  const recentAccessedItems = useMemo(
    () => resolveRecentAccessedItems(recentAccessedIds, vaultItems, 12),
    [recentAccessedIds, vaultItems]
  );

  const quickQueries = useMemo(
    () => deriveQuickQueries(vaultItems, 4),
    [vaultItems]
  );

  const showHomeView = !isSearchActive && activeNav === 'home';

  return (
    <div id="top" className="min-h-screen bg-[#F6F4EE] text-[#1C1B18] md:flex">
      {/* Desktop Sidebar & Tablet Rail */}
      <DesktopAndTabletSidebar
        activeNav={activeNav}
        isSearchActive={isSearchActive}
        typeCounts={vaultTypeCounts}
        health={health}
        healthError={healthError}
        onSelectNav={handleSelectNav}
        onOpenCapture={() => setCaptureModalOpen(true)}
      />

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top & Bottom Navigation */}
        <MobileNavShell
          activeNav={activeNav}
          isSearchActive={isSearchActive}
          typeCounts={vaultTypeCounts}
          health={health}
          healthError={healthError}
          onSelectNav={handleSelectNav}
          onOpenCapture={() => setCaptureModalOpen(true)}
        />

        {/* Compact Top Command Search Bar (Search view & non-Home views) */}
        {!showHomeView && (
          <SearchHeader
            queryInput={queryInput}
            onQueryInputChange={handleQueryInputChange}
            onSubmitSearch={handleSubmitSearch}
            onClearSearch={handleClearSearch}
            isSearchActive={isSearchActive}
            isSearching={isSearching}
            enableShortcut={!captureModalOpen && !selectedItem}
            onBackHome={() => handleSelectNav('home')}
          />
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 sm:py-8 md:pb-10 lg:px-8">
          {isSearchActive ? (
            <div className="mx-auto max-w-4xl">
              <SearchResultsView
                items={displayedSearchResults}
                typeCounts={searchTypeCounts}
                activeTypeFilter={searchFilter}
                onChangeTypeFilter={setSearchFilter}
                onResetTypeFilter={() => setSearchFilter('all')}
                activeQuery={activeQuery}
                isLoading={isSearching && searchResults.length === 0}
                error={searchError}
                onClearSearch={handleClearSearch}
                onSelectItem={openInspectorItem}
                selectedId={selectedItem?.id || null}
                unfilteredSearchCount={searchResults.length}
              />
            </div>
          ) : activeNav === 'home' ? (
            <HomeWorkspace
              queryInput={queryInput}
              onQueryInputChange={handleQueryInputChange}
              onSubmitSearch={handleSubmitSearch}
              onClearSearch={handleClearSearch}
              isSearching={isSearching}
              quickQueries={quickQueries}
              vaultItems={vaultItems}
              recentAccessedItems={recentAccessedItems}
              typeCounts={vaultTypeCounts}
              health={health}
              healthError={healthError}
              isLoadingVault={isLoadingVault}
              enableGlobalPaste={!captureModalOpen && !selectedItem}
              onIngested={handleIngested}
              onSelectItem={openInspectorItem}
              onNavigate={handleSelectNav}
              onQuickSearch={handleQuickSearch}
            />
          ) : activeNav === 'settings' ? (
            <SettingsView
              health={health}
              healthError={healthError}
              configuredApiBase={configuredApiBase}
              totalCount={vaultItems.length}
              libraryViewMode={libraryViewMode}
              onChangeLibraryViewMode={handleChangeLibraryViewMode}
              librarySortBy={librarySortBy}
              onChangeLibrarySortBy={handleChangeLibrarySortBy}
              recentAccessedCount={recentAccessedItems.length}
              onClearRecentAccessed={handleClearRecentAccessed}
              onRefreshStatus={handleRefreshHealth}
              isRefreshing={isRefreshingHealth}
            />
          ) : (
            <LibraryView
              activeView={activeNav}
              items={vaultItems}
              recentlyAccessedItems={recentAccessedItems}
              typeCounts={vaultTypeCounts}
              viewMode={libraryViewMode}
              onChangeViewMode={handleChangeLibraryViewMode}
              sortBy={librarySortBy}
              onChangeSortBy={handleChangeLibrarySortBy}
              filterQuery={libraryFilterQuery}
              onChangeFilterQuery={setLibraryFilterQuery}
              isLoading={isLoadingVault}
              error={vaultError}
              selectedId={selectedItem?.id || null}
              onSelectView={handleSelectNav}
              onSelectItem={openInspectorItem}
              onDeleted={handleDeleted}
              onClearRecentAccessed={handleClearRecentAccessed}
            />
          )}
        </main>
      </div>

      {/* Quick Capture Modal (+ Capture CTA from any screen) */}
      {captureModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#1C1B18]/35 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Capture dialog"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setCaptureModalOpen(false);
            }
          }}
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl shadow-2xl">
            <IngestPanel
              title="Capture"
              enableGlobalPaste={!selectedItem}
              onIngested={handleIngested}
              onInspectItem={openInspectorItem}
              onClose={() => setCaptureModalOpen(false)}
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
