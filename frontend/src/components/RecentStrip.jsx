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
        <span className="absolute right-1.5 top-1.5 border border-[#DFD9CD] bg-[#FFFFFF]/90 px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase text-[#57534B]">
          {extLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="flex h-24 w-full flex-col justify-between border-b border-[#EFECE4] bg-[#FAF9F5] p-2.5">
      <div className="flex items-center justify-between gap-1">
        {item.file_type === 'pdf' ? (
          <FileText className="h-4 w-4 shrink-0 text-[#B84323]" aria-hidden="true" />
        ) : (
          <StickyNote className="h-4 w-4 shrink-0 text-[#57534B]" aria-hidden="true" />
        )}
        <span className="border border-[#DFD9CD] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase text-[#57534B]">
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
  quickQueries = [],
  isLoading,
  onSelectItem,
  onOpenVault,
  onQuickSearch,
}) {
  const recentItems = items.slice(0, 4);

  return (
    <aside aria-label="Workspace companion" className="space-y-4">
      {/* Recent Items Card */}
      <section className="border border-[#DFD9CD] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(24,23,21,0.04)]">
        <div className="flex items-center justify-between gap-2 border-b border-[#EFECE4] bg-[#FAF9F5] px-4 py-3">
          <h2 className="font-serif text-[19px] font-medium leading-none tracking-[-0.01em] text-[#181715]">
            Recent
          </h2>

          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#B84323] transition-colors hover:text-[#9D361A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
          >
            <span>All Files ({totalCount})</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3 sm:p-4">
          {isLoading ? (
            <div className="grid grid-cols-2 gap-2.5" aria-busy="true">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="overflow-hidden border border-[#DFD9CD] bg-[#FAF9F5] animate-pulse"
                >
                  <div className="h-24 w-full bg-[#EFECE4]" />
                  <div className="space-y-1.5 bg-[#FFFFFF] p-2.5">
                    <div className="h-3 w-3/4 bg-[#EFECE4]" />
                    <div className="h-2.5 w-1/2 bg-[#F4F1EA]" />
                  </div>
                </div>
              ))}
            </div>
          ) : recentItems.length === 0 ? (
            <div className="border border-dashed border-[#DFD9CD] bg-[#FAF9F5] px-4 py-8 text-center">
              <p className="font-serif text-base text-[#57534B]">No files yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {recentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="group flex min-w-0 w-full flex-col overflow-hidden border border-[#DFD9CD] bg-[#FFFFFF] text-left transition-all hover:border-[#9B9385] hover:shadow-[0_2px_6px_rgba(24,23,21,0.05)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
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

      {/* Subtle Quick Search Strip */}
      {quickQueries.length > 0 && (
        <section
          aria-label="Quick searches"
          className="border border-[#DFD9CD] bg-[#FFFFFF] px-4 py-3 shadow-[0_1px_2px_rgba(24,23,21,0.04)]"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#878176]">
            Try searching
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {quickQueries.map((query) => (
              <button
                key={query}
                type="button"
                onClick={() => onQuickSearch(query)}
                className="inline-flex items-center gap-1.5 border border-[#DFD9CD] bg-[#FAF9F5] px-2.5 py-1 font-mono text-[11px] text-[#57534B] transition-colors hover:border-[#B84323] hover:bg-[#FBF1EE] hover:text-[#B84323] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
              >
                <Search className="h-3 w-3 opacity-60" aria-hidden="true" />
                <span>{query}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}
