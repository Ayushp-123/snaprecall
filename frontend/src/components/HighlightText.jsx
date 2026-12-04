import { splitHighlightedSegments } from '../utils/format';

export default function HighlightText({ text, terms = [], className = '' }) {
  if (!text) return null;
  const segments = splitHighlightedSegments(text, terms);

  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark
            key={index}
            className="rounded-[2px] bg-[#F7E3A1] px-0.5 text-[#181715] font-medium"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        )
      )}
    </span>
  );
}
