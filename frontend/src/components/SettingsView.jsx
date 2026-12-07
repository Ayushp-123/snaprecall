import {
  ArrowUpDown,
  LayoutGrid,
  LayoutList,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { formatModelShortName } from '../utils/format';

export default function SettingsView({
  health,
  healthError,
  configuredApiBase = '',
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
  const apiBaseDisplay = configuredApiBase || 'Same origin (/api proxy)';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DFD5] pb-3">
        <h1 className="font-serif text-2xl font-medium tracking-[-0.015em] text-[#1C1B18]">
          Settings
        </h1>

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

      {/* Live Indexing & Backend Status */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(28,27,24,0.04)]">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-medium text-[#1C1B18]">
            Engine & Connection
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD5] bg-[#FAF8F3] px-2.5 py-1 font-mono text-[11px] font-medium text-[#5C5850]">
            <span
              className={`h-2 w-2 rounded-full ${
                healthError
                  ? 'bg-[#B84323]'
                  : isHealthy
                    ? 'bg-[#256B4E]'
                    : 'bg-[#857F74]'
              }`}
              aria-hidden="true"
            />
            {healthError ? 'Offline' : isHealthy ? 'Ready' : 'Connecting'}
          </span>
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] p-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#857F74]">
              Backend (VITE_API_BASE_URL)
            </dt>
            <dd
              className="mt-1 truncate font-mono text-xs font-medium text-[#1C1B18]"
              title={apiBaseDisplay}
            >
              {apiBaseDisplay}
            </dd>
          </div>

          <div className="rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] p-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#857F74]">
              Indexed Vault
            </dt>
            <dd className="mt-1 font-mono text-xs font-medium tabular-nums text-[#1C1B18]">
              {totalCount} files · {health?.collection_count ?? 0} chunks
            </dd>
          </div>

          <div className="rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] p-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#857F74]">
              Embedding & OCR
            </dt>
            <dd className="mt-1 truncate font-mono text-xs font-medium text-[#1C1B18]">
              {health?.embedding_model
                ? formatModelShortName(health.embedding_model)
                : '—'}{' '}
              · {health ? (health.ocr_ready ? 'OCR Ready' : 'OCR Pending') : '—'}
            </dd>
          </div>

          <div className="rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] p-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#857F74]">
              Cross-Encoder Reranker
            </dt>
            <dd className="mt-1 font-mono text-xs font-medium text-[#1C1B18]">
              {health
                ? health.reranker_enabled
                  ? health.reranker_ready
                    ? 'Enabled · Ready'
                    : 'Enabled · Lazy load'
                  : 'Disabled'
                : '—'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Workspace Preferences */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(28,27,24,0.04)]">
        <h2 className="mb-4 font-serif text-lg font-medium text-[#1C1B18]">
          Workspace Preferences
        </h2>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-4">
            <div>
              <p className="text-sm font-medium text-[#1C1B18]">
                Default library view
              </p>
              <p className="text-xs text-[#5C5850]">
                Saved layout across All Files, Images, PDFs, Notes, and Recent
              </p>
            </div>

            <div
              role="group"
              aria-label="Default library view"
              className="inline-flex items-center rounded-xl border border-[#E3DFD5] bg-[#EFECE4] p-0.5"
            >
              <button
                type="button"
                aria-pressed={libraryViewMode === 'list'}
                onClick={() => onChangeLibraryViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs transition-all ${
                  libraryViewMode === 'list'
                    ? 'bg-[#FFFFFF] font-medium text-[#1C1B18] shadow-xs'
                    : 'text-[#5C5850] hover:text-[#1C1B18]'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                List
              </button>
              <button
                type="button"
                aria-pressed={libraryViewMode === 'grid'}
                onClick={() => onChangeLibraryViewMode('grid')}
                className={`inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs transition-all ${
                  libraryViewMode === 'grid'
                    ? 'bg-[#FFFFFF] font-medium text-[#1C1B18] shadow-xs'
                    : 'text-[#5C5850] hover:text-[#1C1B18]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Grid
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-4">
            <div>
              <p className="text-sm font-medium text-[#1C1B18]">
                Default sort order
              </p>
              <p className="text-xs text-[#5C5850]">
                Initial sort applied in library lists
              </p>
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
              <p className="text-sm font-medium text-[#1C1B18]">
                Recently accessed history
              </p>
              <p className="font-mono text-xs text-[#5C5850]">
                {recentAccessedCount} items tracked in localStorage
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
