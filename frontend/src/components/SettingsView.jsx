import { ArrowUpDown, LayoutGrid, LayoutList, RefreshCw, Trash2 } from 'lucide-react';

const VIEW_MODES = [
  { id: 'list', label: 'List', Icon: LayoutList },
  { id: 'grid', label: 'Grid', Icon: LayoutGrid },
];

export default function SettingsView({
  health,
  healthError,
  totalCount,
  libraryViewMode,
  onChangeLibraryViewMode,
  librarySortBy = 'newest',
  onChangeLibrarySortBy,
  recentAccessedCount,
  onClearRecentAccessed,
  onRefreshStatus,
  isRefreshing,
}) {
  const isHealthy = Boolean(health && health.status === 'ok');
  const statusDot = healthError ? 'bg-[#B84323]' : isHealthy ? 'bg-[#256B4E]' : 'bg-[#857F74]';
  const statusLabel = healthError ? 'Offline' : isHealthy ? 'Connected' : 'Connecting';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[#E3DFD5] pb-3">
        <h1 className="font-serif text-2xl font-medium tracking-[-0.015em] text-[#1C1B18]">
          Settings
        </h1>
      </div>

      {/* Vault Status */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(28,27,24,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-medium text-[#1C1B18]">
              Vault Status
            </h2>
            <p className="text-xs text-[#5C5850]">
              {totalCount} {totalCount === 1 ? 'item' : 'items'} saved
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-[#FAF8F3] px-2.5 py-1 text-xs font-medium text-[#5C5850]">
              <span className={`h-2 w-2 rounded-full ${statusDot}`} aria-hidden="true" />
              {statusLabel}
            </span>

            <button
              type="button"
              onClick={onRefreshStatus}
              disabled={isRefreshing}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1C1B18] transition-all duration-150 hover:border-[#B84323] hover:text-[#B84323] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </section>

      {/* Preferences */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(28,27,24,0.04)]">
        <h2 className="mb-4 font-serif text-lg font-medium text-[#1C1B18]">
          Preferences
        </h2>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-4">
            <div>
              <p className="text-sm font-medium text-[#1C1B18]">Default library view</p>
              <p className="text-xs text-[#5C5850]">
                Saved layout across All Files, Images, PDFs, Notes, and Recent
              </p>
            </div>

            <div
              role="group"
              aria-label="Default library view"
              className="inline-flex items-center rounded-xl border border-[#E3DFD5] bg-[#EFECE4] p-0.5"
            >
              {VIEW_MODES.map(({ id, label, Icon }) => {
                const active = libraryViewMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeLibraryViewMode(id)}
                    className={`inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs transition-all ${
                      active
                        ? 'bg-[#FFFFFF] font-medium text-[#1C1B18] shadow-xs'
                        : 'text-[#5C5850] hover:text-[#1C1B18]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-4">
            <div>
              <p className="text-sm font-medium text-[#1C1B18]">Default sort order</p>
              <p className="text-xs text-[#5C5850]">Initial sort applied in library lists</p>
            </div>

            <div className="relative inline-flex items-center">
              <ArrowUpDown
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#857F74]"
                aria-hidden="true"
              />
              <select
                aria-label="Default sort order"
                value={librarySortBy}
                onChange={(e) => onChangeLibrarySortBy?.(e.target.value)}
                className="h-9 cursor-pointer appearance-none rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] pl-8 pr-7 text-xs font-medium text-[#1C1B18] transition-colors hover:border-[#1C1B18] focus:border-[#B84323] focus:outline-none"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="name">Name</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[#1C1B18]">Recently accessed history</p>
              <p className="text-xs text-[#5C5850]">
                {recentAccessedCount > 0
                  ? `Clear recently opened items (${recentAccessedCount})`
                  : 'Clear recently opened items'}
              </p>
            </div>

            <button
              type="button"
              disabled={recentAccessedCount === 0}
              onClick={onClearRecentAccessed}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#CFC8B9] bg-[#FFFFFF] px-3 text-xs font-medium text-[#8F2D13] transition-colors hover:border-[#B84323] hover:bg-[#FBF1EE] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear history
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
