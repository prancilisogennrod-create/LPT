import { GraduationCap } from 'lucide-react';
import { getAvatarMeta } from '../../constants/themes';

interface AvatarBadgeProps {
  avatarId: string;
  size?: 'sm' | 'md' | 'lg';
}

export function AvatarBadge({ avatarId, size = 'md' }: AvatarBadgeProps) {
  const meta = getAvatarMeta(avatarId);
  const dims =
    size === 'sm'
      ? 'h-9 w-9 text-[10px]'
      : size === 'lg'
        ? 'h-16 w-16 text-xs'
        : 'h-12 w-12 text-[11px]';
  const iconSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';

  return (
    <div
      className={`inline-flex shrink-0 flex-col items-center justify-center rounded-2xl border border-black/5 font-bold shadow-xs ${dims}`}
      style={{ backgroundColor: meta.bg, color: meta.fg }}
      aria-label={meta.label}
    >
      <GraduationCap className={iconSize} />
      {size === 'lg' && <span className="mt-0.5 leading-none tracking-wide">{meta.glyph}</span>}
    </div>
  );
}
