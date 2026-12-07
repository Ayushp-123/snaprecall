import { FileText, Image as ImageIcon, StickyNote } from 'lucide-react';
import { resolveFileUrl } from '../api';
import { getExtensionLabel } from '../utils/format';

/**
 * Shared archival thumbnail component supporting row, tile, grid, and compact list variants.
 */
export default function MediaThumb({ item, variant = 'row' }) {
  const extLabel = getExtensionLabel(item);
  const safeImageUrl =
    item?.file_type === 'image' ? resolveFileUrl(item.file_url) : '';

  if (variant === 'compact') {
    if (safeImageUrl) {
      return (
        <img
          src={safeImageUrl}
          alt={item.filename}
          loading="lazy"
          className="h-10 w-12 shrink-0 rounded-lg border border-[#E3DFD5] bg-[#EFECE4] object-cover"
        />
      );
    }
    return (
      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850]">
        {item?.file_type === 'pdf' ? (
          <FileText className="h-4 w-4 text-[#B84323]" aria-hidden="true" />
        ) : item?.file_type === 'image' ? (
          <ImageIcon className="h-4 w-4" aria-hidden="true" />
        ) : (
          <StickyNote className="h-4 w-4" aria-hidden="true" />
        )}
      </div>
    );
  }

  if (variant === 'tile' || variant === 'grid') {
    const heightClass = variant === 'grid' ? 'h-32' : 'h-26';
    const showSnippet = variant === 'grid';

    if (safeImageUrl) {
      return (
        <div
          className={`relative ${heightClass} w-full overflow-hidden border-b border-[#EFECE4] bg-[#EFECE4]`}
        >
          <img
            src={safeImageUrl}
            alt={item.filename}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <span className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-black/5" />
          <span className="absolute right-2 top-2 rounded-full border border-[#E3DFD5] bg-[#FFFFFF]/90 px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#5C5850] backdrop-blur-xs">
            {extLabel}
          </span>
        </div>
      );
    }

    return (
      <div
        className={`flex ${heightClass} w-full flex-col justify-between border-b border-[#EFECE4] bg-[#FAF8F3] p-3`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-lg border ${
              item?.file_type === 'pdf'
                ? 'border-[#E8C4B9] bg-[#FBF1EE] text-[#B84323]'
                : 'border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850]'
            }`}
          >
            {item?.file_type === 'pdf' ? (
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            ) : item?.file_type === 'image' ? (
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
          <span className="rounded-full border border-[#E3DFD5] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[9px] font-medium uppercase text-[#5C5850]">
            {extLabel}
          </span>
        </div>
        <p
          className={`${showSnippet ? 'line-clamp-3 text-xs leading-relaxed' : 'line-clamp-3 text-[11px] leading-[1.45]'} text-[#5C5850]`}
        >
          {item?.preview || item?.note || 'Indexed locally'}
        </p>
      </div>
    );
  }

  // Default row variant ('row' | 'list')
  const boxSize = variant === 'list' ? 'h-14 w-18' : 'h-16 w-20';
  if (safeImageUrl) {
    return (
      <div
        className={`relative ${boxSize} shrink-0 overflow-hidden rounded-xl border border-[#E3DFD5] bg-[#EFECE4]`}
      >
        <img
          src={safeImageUrl}
          alt={item.filename}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex ${boxSize} shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-[#E3DFD5] bg-[#FAF8F3] text-[#5C5850]`}
    >
      {item?.file_type === 'pdf' ? (
        <FileText className="h-4 w-4 text-[#B84323]" aria-hidden="true" />
      ) : item?.file_type === 'image' ? (
        <ImageIcon className="h-4 w-4" aria-hidden="true" />
      ) : (
        <StickyNote className="h-4 w-4 text-[#5C5850]" aria-hidden="true" />
      )}
      <span className="font-mono text-[10px] font-medium tracking-wider text-[#857F74]">
        {extLabel}
      </span>
    </div>
  );
}
