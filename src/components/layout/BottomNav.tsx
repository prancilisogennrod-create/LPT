import { BookOpen, Home, Plus, User, Users } from 'lucide-react';
import type { TabId } from '../../types/models';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
}

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof Home; isCenter?: boolean }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'practice', label: 'Practice', icon: BookOpen },
  { id: 'create', label: 'Create Review', icon: Plus, isCenter: true },
  { id: 'hub', label: 'Study Hub', icon: Users },
  { id: 'about', label: 'About Me', icon: User },
];

export function BottomNav({ activeTab, onSelect }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 safe-nav-bottom border-t border-[var(--border-hairline)] bg-[var(--surface)]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex h-[72px] max-w-4xl items-end justify-around px-2 pb-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          if (item.isCenter) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="group relative flex min-w-[76px] flex-col items-center justify-end pb-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-2xl"
              >
                <span
                  className={`-mt-7 mb-1 flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform duration-150 group-active:scale-95 ${
                    isActive
                      ? 'bg-[var(--accent-hover)] text-[var(--accent-on)] ring-4 ring-[var(--accent-soft)]'
                      : 'bg-[var(--accent)] text-[var(--accent-on)] ring-4 ring-[var(--canvas)]'
                  }`}
                >
                  <Icon className="h-6 w-6 stroke-[2.4]" />
                </span>
                <span
                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] leading-none transition-colors ${
                    isActive
                      ? 'bg-[var(--accent-soft)] font-bold text-[var(--accent-text)]'
                      : 'font-medium text-[var(--text-secondary)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex min-h-[48px] min-w-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span
                className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[1.9]'}`}
                  fill={isActive && item.id === 'home' ? 'currentColor' : 'none'}
                  fillOpacity={isActive && item.id === 'home' ? 0.16 : 0}
                />
              </span>
              <span
                className={`whitespace-nowrap text-[11px] leading-none ${
                  isActive ? 'font-bold text-[var(--accent-text)]' : 'font-medium text-[var(--text-muted)]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
