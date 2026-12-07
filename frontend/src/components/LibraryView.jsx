import { useState } from 'react';
import {
  ArrowUpDown,
  Clock,
  ExternalLink,
  FileText,
  FolderOpen,
  LayoutGrid,
  LayoutList,
  Loader2,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { deleteItem, resolveFileUrl } from '../api';
import {
  filterAndSortLibraryItems,
  formatTimestamp,
  getExtensionLabel,
  getTypeLabel,
} from '../utils/format';

const CATEGORY_TABS = [
  { id: 'all', label: 'All Files' },
  { id: 'image', label: 'Images' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'note', label: 'Notes' },
];

const VIEW_TITLES = {
  all: 'All Files',
  image: 'Images',
  pdf: 'PDFs',
  note: 'Notes',
  recent: 'Recent',
};

function ListThumb({ item }) {
  const extLabel = getExtensionLabel(item);

  if (item.file_type === 'image') {
    return (
      <div className="relative h-14 w-18 shrink-0 overflow-hidden rounded-xl border border-[#E3DFD5] bg-[#EFECE4]">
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
    <div className="flex h-14 w-18 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] text-[#5C5850]">
      {item.file_type === 'pdf' ? (
        <FileText className="h-4 w-4 text-[#B84323]" aria-hidden="true" />
      ) : (
        <StickyNote className="h-4 w-4 text-[#5C5850]" aria-hidden="true" />
      )}
      <span className="font-mono text-[9px] font-medium tracking-wider text-[#857F74]">
        {extLabel}
      </span>
    </div>
  );
}

function GridThumb({ item }) {
  const extLabel = getExtensionLabel(item);

  if (item.file_type === 'image') {
    return (
      <div className="relative h-32 w-full overflow-hidden border-b border-[#EFECE4] bg-[#EFECE4]">
        <img
          src={resolveFileUrl(item.file_url)}
          alt={item.filename}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
        <span className="absolute right-2 top-2 rounded-full border border-[#E3DFD5] bg-[#FFFFFF]/90 px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#5C5850]">
          {extLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="flex h-32 w-full flex-col justify-between border-b border-[#EFECE4] bg-[#FAF8F3] p-3">
      <div className="flex items-center justify-between gap-2">
        {item.file_type === 'pdf' ? (
          <FileText className="h-4 w-4 shrink-0 text-[#B84323]" aria-hidden="true" />
        ) : (
          <StickyNote className="h-4 w-4 shrink-0 text-[#5C5850]" aria-hidden="true" />
        )}
        <span className="rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#5C5850]">
          {extLabel}
        </span>
      </div>
      <p className="line-clamp-3 text-xs leading-relaxed text-[#5C5850]">
        {item.preview || item.note || 'Indexed locally'}
      </p>
    </div>
  );
}

function QuickActions({
  item,
  isConfirming,
  isDeleting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) {
  const fileHref = resolveFileUrl(item.file_url);

  if (isConfirming) {
    return (
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => onConfirmDelete(item.id)}
          disabled={isDeleting}
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#B84323] bg-[#B84323] px-2 text-[11px] font-medium text-white hover:bg-[#9E371B] disabled:opacity-60"
        >
          {isDeleting ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : (
            'Confirm'
          )}
        </button>
        <button
          type="button"
          onClick={onCancelDelete}
          disabled={isDeleting}
          className="inline-flex h-7 items-center rounded-lg border border-[#CFC8B9] bg-[#FFFFFF] px-2 text-[11px] font-medium text-[#5C5850] hover:border-[#1C1B18] hover:text-[#1C1B18]"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-1">
      <a
        href={fileHref}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open ${item.filename}`}
        title="Open source file"
        className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#FAF8F3] text-[#5C5850] transition-colors hover:border-[#1C1B18] hover:bg-[#FFFFFF] hover:text-[#1C1B18]"
      >
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
      <button
        type="button"
        onClick={() => onRequestDelete(item.id)}
        aria-label={`Delete ${item.filename}`}
        title="Delete"
        className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#FAF8F3] text-[#857F74] transition-colors hover:border-[#B84323] hover:bg-[#FBF1EE] hover:text-[#B84323]"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export default function LibraryView({
  activeView = 'all', // 'all' | 'image' | 'pdf' | 'note' | 'recent'
  items = [],
  recentlyAccessedItems = [],
  typeCounts = { all: 0, image: 0, pdf: 0, note: 0 },
  viewMode = 'list', // 'list' | 'grid'
  onChangeViewMode,
  sortBy = 'newest', // 'newest' | 'oldest' | 'name'
  onChangeSortBy,
  filterQuery = '',
  onChangeFilterQuery,
  isLoading = false,
  error = '',
  selectedId = null,
  onSelectView,
  onSelectItem,
  onDeleted,
  onClearRecentAccessed,
}) {
  const [recentTab, setRecentTab] = useState('accessed'); // 'accessed' | 'added'
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState('');

  const isRecentView = activeView === 'recent';
  const recentSource =
    isRecentView && recentTab === 'accessed' ? recentlyAccessedItems : items;

  const displayedItems = isRecentView
    ? filterAndSortLibraryItems(recentSource, {
        category: 'all',
        filterQuery,
        sortBy: recentTab === 'accessed' && sortBy === 'newest' ? 'preserve' : sortBy,
      })
    : filterAndSortLibraryItems(items, {
        category: activeView,
        filterQuery,
        sortBy,
      });

  // Preserve exact recently-accessed order when sortBy is default 'newest' in Accessed tab
  const visibleItems =
    isRecentView && recentTab === 'accessed' && sortBy === 'newest'
      ? recentSource.filter((item) => {
          if (!filterQuery.trim()) return true;
          const q = filterQuery.trim().toLowerCase();
          return [
            item.filename,
            item.note,
            item.preview,
            getExtensionLabel(item),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q);
        })
      : displayedItems;

  async function handleConfirmDelete(docId) {
    if (deletingId) return;
    setDeletingId(docId);
    setDeleteError('');
    try {
      await deleteItem(docId);
      setConfirmDeleteId(null);
      onDeleted?.(docId);
    } catch (err) {
      setDeleteError(err?.message || 'Could not delete document.');
    } finally {
      setDeletingId(null);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading library">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="flex gap-3.5 rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-3.5 animate-pulse"
          >
            <div className="h-14 w-18 shrink-0 rounded-xl bg-[#EFECE4]" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3.5 w-1/3 rounded bg-[#EFECE4]" />
              <div className="h-3 w-4/6 rounded bg-[#F4F1EA]" />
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

  return (
    <section aria-label={VIEW_TITLES[activeView] || 'Library'}>
      {/* Header Row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E3DFD5] pb-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="font-serif text-2xl font-medium tracking-[-0.015em] text-[#1C1B18]">
            {VIEW_TITLES[activeView] || 'All Files'}
          </h1>
          <span className="rounded-full bg-[#EFECE4] px-2 py-0.5 font-mono text-xs tabular-nums text-[#5C5850]">
            {visibleItems.length}
          </span>
        </div>

        {isRecentView && (
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Recent source"
              className="inline-flex rounded-xl border border-[#E3DFD5] bg-[#EFECE4] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={recentTab === 'accessed'}
                onClick={() => setRecentTab('accessed')}
                className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 text-xs transition-all ${
                  recentTab === 'accessed'
                    ? 'bg-[#FFFFFF] font-medium text-[#1C1B18] shadow-xs'
                    : 'text-[#5C5850] hover:text-[#1C1B18]'
                }`}
              >
                <Clock className="h-3 w-3 text-[#B84323]" aria-hidden="true" />
                Accessed ({recentlyAccessedItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={recentTab === 'added'}
                onClick={() => setRecentTab('added')}
                className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 text-xs transition-all ${
                  recentTab === 'added'
                    ? 'bg-[#FFFFFF] font-medium text-[#1C1B18] shadow-xs'
                    : 'text-[#5C5850] hover:text-[#1C1B18]'
                }`}
              >
                Added ({items.length})
              </button>
            </div>

            {recentTab === 'accessed' && recentlyAccessedItems.length > 0 && (
              <button
                type="button"
                onClick={onClearRecentAccessed}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E3DFD5] bg-[#FFFFFF] px-2.5 font-mono text-[11px] text-[#8F2D13] transition-colors hover:border-[#B84323] hover:bg-[#FBF1EE]"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Clear history
              </button>
            )}
          </div>
        )}
      </div>

      {/* Category Pills + In-Vault Filter + Sort + Grid/List Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        {!isRecentView ? (
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter library by type"
          >
            {CATEGORY_TABS.map((tab) => {
              const active = activeView === tab.id;
              const count = typeCounts[tab.id] ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectView?.(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                    active
                      ? 'border-[#B84323] bg-[#B84323] font-medium text-white shadow-[0_2px_6px_rgba(184,67,35,0.22)]'
                      : 'border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850] hover:border-[#B84323]/55 hover:text-[#1C1B18]'
                  }`}
                >
                  <span>{tab.label}</span>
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
        ) : (
          <button
            type="button"
            onClick={() => onSelectView?.('all')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#5C5850] transition-colors hover:border-[#B84323] hover:text-[#B84323]"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Browse All Files ({items.length})</span>
          </button>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {/* Search within files */}
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#857F74]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => onChangeFilterQuery?.(e.target.value)}
              placeholder="Filter files..."
              aria-label="Filter within files"
              className="h-8.5 w-36 rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] pl-8 pr-7 text-xs text-[#1C1B18] placeholder:text-[#857F74] transition-all focus:w-44 focus:border-[#B84323] focus:outline-none focus:ring-2 focus:ring-[#B84323]/12 sm:w-44"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => onChangeFilterQuery?.('')}
                aria-label="Clear file filter"
                className="absolute right-2 flex h-4 w-4 items-center justify-center rounded-full text-[#857F74] hover:text-[#1C1B18]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Sort Select */}
          <label className="relative inline-flex items-center">
            <ArrowUpDown
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#857F74]"
              aria-hidden="true"
            />
            <select
              aria-label="Sort files"
              value={sortBy}
              onChange={(e) => onChangeSortBy?.(e.target.value)}
              className="h-8.5 cursor-pointer appearance-none rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] pl-8 pr-6 text-xs font-medium text-[#1C1B18] transition-colors hover:border-[#1C1B18] focus:border-[#B84323] focus:outline-none"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="name">Name</option>
            </select>
          </label>

          {/* Grid / List View Switcher */}
          <div
            role="group"
            aria-label="Library layout"
            className="inline-flex shrink-0 items-center rounded-xl border border-[#E3DFD5] bg-[#EFECE4] p-0.5"
          >
            <button
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              onClick={() => onChangeViewMode?.('list')}
              className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 text-[11px] transition-all duration-150 ${
                viewMode === 'list'
                  ? 'bg-[#FFFFFF] font-medium text-[#1C1B18] shadow-xs'
                  : 'text-[#5C5850] hover:text-[#1C1B18]'
              }`}
            >
              <LayoutList
                className={`h-3.5 w-3.5 ${
                  viewMode === 'list' ? 'text-[#B84323]' : ''
                }`}
                aria-hidden="true"
              />
              <span>List</span>
            </button>
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => onChangeViewMode?.('grid')}
              className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 text-[11px] transition-all duration-150 ${
                viewMode === 'grid'
                  ? 'bg-[#FFFFFF] font-medium text-[#1C1B18] shadow-xs'
                  : 'text-[#5C5850] hover:text-[#1C1B18]'
              }`}
            >
              <LayoutGrid
                className={`h-3.5 w-3.5 ${
                  viewMode === 'grid' ? 'text-[#B84323]' : ''
                }`}
                aria-hidden="true"
              />
              <span>Grid</span>
            </button>
          </div>
        </div>
      </div>

      {deleteError && (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-[#E5A999] bg-[#FBF1EE] px-3 py-2 text-xs text-[#8F2D13]"
        >
          {deleteError}
        </div>
      )}

      {/* Items Display */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] px-5 py-12 text-center shadow-[0_1px_2px_rgba(28,27,24,0.04)]">
          <p className="font-serif text-lg text-[#1C1B18]">
            {filterQuery
              ? `No files matching “${filterQuery}”.`
              : isRecentView && recentTab === 'accessed'
                ? 'No opened files yet.'
                : 'No files in this view.'}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {filterQuery && (
              <button
                type="button"
                onClick={() => onChangeFilterQuery?.('')}
                className="inline-flex h-8.5 items-center rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1C1B18] hover:border-[#1C1B18]"
              >
                Clear filter
              </button>
            )}
            {isRecentView && recentTab === 'accessed' && items.length > 0 && (
              <button
                type="button"
                onClick={() => setRecentTab('added')}
                className="inline-flex h-8.5 items-center rounded-xl border border-[#B84323] bg-[#B84323] px-3 text-xs font-medium text-white hover:bg-[#9E371B]"
              >
                View recently added ({items.length})
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {visibleItems.map((item) => {
            const isSelected = selectedId === item.id;
            const bodyText = item.preview || item.note;
            return (
              <li
                key={item.id}
                className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl border transition-all duration-150 ${
                  isSelected
                    ? 'border-[#B84323] bg-[#FBF8F4] shadow-[0_2px_10px_rgba(184,67,35,0.12)]'
                    : 'border-[#E3DFD5] bg-[#FFFFFF] hover:-translate-y-[1px] hover:border-[#B84323]/55 hover:shadow-[0_6px_16px_-8px_rgba(28,27,24,0.12)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="flex min-w-0 flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B84323]/30"
                >
                  <GridThumb item={item} />

                  <div className="min-w-0 w-full flex-1 p-3">
                    <p
                      className="truncate text-xs font-semibold text-[#1C1B18] group-hover:text-[#B84323]"
                      title={item.filename}
                    >
                      {item.filename}
                    </p>
                    {item.file_type === 'image' && bodyText && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#5C5850]">
                        {bodyText}
                      </p>
                    )}
                    {item.note && (
                      <p className="mt-1 line-clamp-1 border-l-2 border-[#B84323]/60 pl-1.5 text-[11px] text-[#5C5850]">
                        {item.note}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center justify-between gap-2 border-t border-[#EFECE4] bg-[#FAF8F3]/70 px-3 py-2">
                  <span className="truncate font-mono text-[10px] tabular-nums text-[#857F74]">
                    {formatTimestamp(item.created_at)}
                  </span>

                  <QuickActions
                    item={item}
                    isConfirming={confirmDeleteId === item.id}
                    isDeleting={deletingId === item.id}
                    onRequestDelete={(id) => {
                      setDeleteError('');
                      setConfirmDeleteId(id);
                    }}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                    onConfirmDelete={handleConfirmDelete}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="space-y-2.5">
          {visibleItems.map((item) => {
            const isSelected = selectedId === item.id;
            const bodyText = item.preview || item.note;
            return (
              <li
                key={item.id}
                className={`group flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition-all duration-150 ${
                  isSelected
                    ? 'border-[#B84323] bg-[#FBF8F4] shadow-[0_2px_10px_rgba(184,67,35,0.12)]'
                    : 'border-[#E3DFD5] bg-[#FFFFFF] hover:-translate-y-[1px] hover:border-[#B84323]/50 hover:shadow-[0_6px_16px_-10px_rgba(28,27,24,0.1)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
                >
                  <ListThumb item={item} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="truncate text-sm font-semibold text-[#1C1B18] group-hover:text-[#B84323]"
                        title={item.filename}
                      >
                        {item.filename}
                      </span>
                      <span className="shrink-0 rounded-full border border-[#E3DFD5] bg-[#FAF8F3] px-2 py-0.5 font-mono text-[10px] uppercase text-[#5C5850]">
                        {getExtensionLabel(item)} · {getTypeLabel(item.file_type)}
                      </span>
                    </div>

                    {bodyText && (
                      <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-[#5C5850]">
                        {bodyText}
                      </p>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] tabular-nums text-[#857F74]">
                      <span>{formatTimestamp(item.created_at)}</span>
                      {item.note && (
                        <span className="truncate text-[#B84323]">
                          · {item.note}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <QuickActions
                  item={item}
                  isConfirming={confirmDeleteId === item.id}
                  isDeleting={deletingId === item.id}
                  onRequestDelete={(id) => {
                    setDeleteError('');
                    setConfirmDeleteId(id);
                  }}
                  onCancelDelete={() => setConfirmDeleteId(null)}
                  onConfirmDelete={handleConfirmDelete}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
