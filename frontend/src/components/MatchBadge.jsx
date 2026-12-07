import { Hash, Layers, Sparkles } from 'lucide-react';

const MATCH_STYLES = {
  exact: {
    Icon: Hash,
    badgeClass: 'border-[#D8B98B] bg-[#FDF7EC] text-[#7A5218]',
  },
  hybrid: {
    Icon: Layers,
    badgeClass: 'border-[#E8C4B9] bg-[#FBF1EE] text-[#B84323]',
  },
  semantic: {
    Icon: Sparkles,
    badgeClass: 'border-[#C7D8D0] bg-[#EFF7F2] text-[#256B4E]',
  },
};

export default function MatchBadge({ match }) {
  if (!match) return null;
  const style = MATCH_STYLES[match.kind] || MATCH_STYLES.semantic;
  const Icon = style.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${style.badgeClass}`}
    >
      <Icon className="h-2.5 w-2.5" aria-hidden="true" />
      <span>{match.label}</span>
    </span>
  );
}
