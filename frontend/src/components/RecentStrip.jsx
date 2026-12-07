import { ArrowRight, FileText, Search, StickyNote } from 'lucide-react';
import { resolveFileUrl } from '../api';
import { formatTimestamp, getExtensionLabel } from '../utils/format';

function RecentTileThumb({ item }) {
  const extLabel = getExtensionLabel(item);

  if (item.file_type === 'image') {
    return (
      <div className="relative h-24 w-full overflow-hidden border-b border-[#EFECE4] bg-[#EFECE4]">
        <img
          src={resolveFileUrl(item.file_url)}
          alt={item.filename}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
        <span className="absolute right-2 top-2 rounded-full border border-[#DFD9CD] bg-[#FFFFFF]/90 px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#57534B] backdrop-blur-xs">
          {extLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="flex h-24 w-full flex-col justify-between border-b border-[#EFECE4] bg-[#FAF8F3] p-2.5">
      <div className="flex items-center justify-between gap-1">
        {item.file_type === 'pdf' ? (
          <FileText className="h-4 w-4 shrink-0 text-[#B84323]" aria-hidden="true" />
        ) : (
          <StickyNote className="h-4 w-4 shrink-0 text-[#57534B]" aria-hidden="true" />
        )}
        <span className="rounded-full border border-[#DFD9CD] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#57534B]">
          {extLabel}
        </span>
      </div>

      <p className="line-clamp-2 text-[11px] leading-snug text-[#57534B]">
        {item.preview || item.note || 'Indexed locally'}
      </p>
    </div>
  );
}

export default function RecentStrip({
  items,
  totalCount,
  typeCounts = { all: 0, image: 0, pdf: 0, note: 0 },
  quickQueries = [],
  health,
  healthError,
  isLoading,
  onSelectItem,
  onOpenVault,
  onQuickSearch,
}) {
  const recentItems = items.slice(0, 4);
  const isHealthy = Boolean(health && health.status === 'ok');
  const statusLabel = healthError
    ? 'Offline'
    : isHealthy
      ? 'Ready'
      : 'Connecting';

  return (
    <aside aria-label="Workspace companion" className="space-y-4">
      {/* Recent Items Card */}
      <section className="overflow-hidden rounded-2xl border border-[#DFD9CD] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(24,23,21,0.04),0_12px_32px_-16px_rgba(24,23,21,0.09)]">
        <div className="flex items-center justify-between gap-2 border-b border-[#EFECE4] bg-[#FAF8F3] px-4 py-3.5">
          <h2 className="font-serif text-[20px] font-medium leading-none tracking-[-0.015em] text-[#181715]">
            Recent
          </h2>

          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-1 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2.5 py-1 font-mono text-[11px] font-medium text-[#B84323] transition-all duration-150 hover:border-[#B84323] hover:bg-[#B84323] hover:text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
          >
            <span>All Files ({totalCount})</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3.5 sm:p-4">
          {isLoading ? (
            <div className="grid grid-cols-2 gap-3" aria-busy="true">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="overflow-hidden rounded-xl border border-[#DFD9CD] bg-[#FAF8F3] animate-pulse"
                >
                  <div className="h-24 w-full bg-[#EFECE4]" />
                  <div className="space-y-1.5 bg-[#FFFFFF] p-2.5">
                    <div className="h-3 w-3/4 rounded bg-[#EFECE4]" />
                    <div className="h-2.5 w-1/2 rounded bg-[#F4F1EA]" />
                  </div>
                </div>
              ))}
            </div>
          ) : recentItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DFD9CD] bg-[#FAF8F3] px-4 py-8 text-center">
              <p className="font-serif text-base text-[#57534B]">No files yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {recentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="group flex min-w-0 w-full flex-col overflow-hidden rounded-xl border border-[#E2DCCE] bg-[#FFFFFF] text-left transition-all duration-150 hover:-translate-y-[1px] hover:border-[#B84323]/55 hover:shadow-[0_6px_16px_-8px_rgba(24,23,21,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
                >
                  <RecentTileThumb item={item} />

                  <div className="flex min-w-0 flex-1 flex-col justify-between p-2.5">
                    <p
                      className="truncate text-xs font-semibold text-[#181715] group-hover:text-[#B84323]"
                      title={item.filename}
                    >
                      {item.filename}
                    </p>
                    <p className="mt-1 truncate font-mono text-[10px] tabular-nums text-[#878176]">
                      {item.note || formatTimestamp(item.created_at)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Try Searching + Compact Vault Status Card */}
      <section
        aria-label="Quick searches and vault status"
        className="rounded-2xl border border-[#DFD9CD] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(24,23,21,0.04),0_12px_32px_-16px_rgba(24,23,21,0.09)]"
      >
        {quickQueries.length > 0 && (
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#878176]">
              Try searching
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {quickQueries.map((query) => (
                <button
                  key={query}
                  type="button"
                  onClick={() => onQuickSearch(query)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E2DCCE] bg-[#FAF8F3] px-3 py-1 font-mono text-[11px] text-[#57534B] transition-all duration-150 hover:border-[#B84323] hover:bg-[#FBF1EE] hover:text-[#B84323] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
                >
                  <Search className="h-3 w-3 opacity-65" aria-hidden="true" />
                  <span>{query}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          className={`flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums ${
            quickQueries.length > 0 ? 'mt-3.5 border-t border-[#EFECE4] pt-3' : ''
          }`}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD9CD] bg-[#FAF8F3] px-2.5 py-1 font-medium text-[#57534B]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                healthError
                  ? 'bg-[#B84323]'
                  : isHealthy
                    ? 'bg-[#256B4E]'
                    : 'bg-[#878176]'
              }`}
              aria-hidden="true"
            />
            <span>
              {statusLabel} · {totalCount} indexed
            </span>
          </span>

          <span className="text-[#878176]">
            {typeCounts.image} img · {typeCounts.pdf} pdf · {typeCounts.note} note
          </span>
        </div>
      </section>
    </aside>
  );
}
