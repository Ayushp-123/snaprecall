import { ArrowRight, Clock, FileText, Image as ImageIcon, StickyNote, Trash2 } from 'lucide-react';
import { resolveFileUrl } from '../api';
import { formatTimestamp, getExtensionLabel } from '../utils/format';

function RecentDocRow({ item, onSelectItem }) {
  const ext = getExtensionLabel(item);

  return (
    <button
      type="button"
      onClick={() => onSelectItem(item)}
      className="group flex w-full items-center gap-3 rounded-xl border border-[#E3DFD5] bg-[#FFFFFF] p-2.5 text-left transition-all duration-150 hover:border-[#B84323]/55 hover:shadow-[0_4px_12px_-6px_rgba(28,27,24,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25"
    >
      {item.file_type === 'image' ? (
        <img
          src={resolveFileUrl(item.file_url)}
          alt={item.filename}
          loading="lazy"
          className="h-11 w-14 shrink-0 rounded-lg border border-[#E3DFD5] bg-[#EFECE4] object-cover"
        />
      ) : (
        <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#FAF8F3] text-[#5C5850]">
          {item.file_type === 'pdf' ? (
            <FileText className="h-4 w-4 text-[#B84323]" aria-hidden="true" />
          ) : item.file_type === 'image' ? (
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <StickyNote className="h-4 w-4" aria-hidden="true" />
          )}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p
            className="truncate text-xs font-semibold text-[#1C1B18] group-hover:text-[#B84323]"
            title={item.filename}
          >
            {item.filename}
          </p>
          <span className="shrink-0 rounded-full border border-[#E3DFD5] bg-[#FAF8F3] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#5C5850]">
            {ext}
          </span>
        </div>
        <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-[#857F74]">
          {item.note || formatTimestamp(item.created_at)}
        </p>
      </div>
    </button>
  );
}

export default function RecentView({
  recentlyAddedItems = [],
  recentlyAccessedItems = [],
  totalCount = 0,
  onSelectItem,
  onClearAccessed,
  onOpenAllFiles,
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E3DFD5] pb-3">
        <h1 className="font-serif text-2xl font-medium tracking-[-0.015em] text-[#1C1B18]">
          Recent
        </h1>

        <button
          type="button"
          onClick={onOpenAllFiles}
          className="inline-flex items-center gap-1 rounded-full border border-[#E8C4B9] bg-[#FBF1EE] px-2.5 py-1 font-mono text-[11px] font-medium text-[#B84323] transition-colors hover:bg-[#B84323] hover:text-white"
        >
          <span>All Files ({totalCount})</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recently Accessed */}
        <section className="rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(28,27,24,0.04)]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#B84323]" aria-hidden="true" />
              <h2 className="font-serif text-lg font-medium text-[#1C1B18]">
                Recently accessed
              </h2>
            </div>

            {recentlyAccessedItems.length > 0 && (
              <button
                type="button"
                onClick={onClearAccessed}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E3DFD5] bg-[#FAF8F3] px-2 py-1 font-mono text-[10px] text-[#5C5850] transition-colors hover:border-[#B84323] hover:text-[#B84323]"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>

          {recentlyAccessedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E3DFD5] bg-[#FAF8F3] px-4 py-8 text-center">
              <p className="font-serif text-base text-[#5C5850]">
                No opened files yet.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentlyAccessedItems.map((item) => (
                <RecentDocRow
                  key={item.id}
                  item={item}
                  onSelectItem={onSelectItem}
                />
              ))}
            </div>
          )}
        </section>

        {/* Recently Added */}
        <section className="rounded-2xl border border-[#E3DFD5] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(28,27,24,0.04)]">
          <h2 className="mb-3 font-serif text-lg font-medium text-[#1C1B18]">
            Recently added
          </h2>

          {recentlyAddedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E3DFD5] bg-[#FAF8F3] px-4 py-8 text-center">
              <p className="font-serif text-base text-[#5C5850]">
                No files indexed yet.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentlyAddedItems.slice(0, 8).map((item) => (
                <RecentDocRow
                  key={item.id}
                  item={item}
                  onSelectItem={onSelectItem}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
