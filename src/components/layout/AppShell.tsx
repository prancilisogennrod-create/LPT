import type { ReactNode } from 'react';
import { WifiOff } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { BottomNav } from './BottomNav';
import { ErrorBanner } from '../common/ErrorBanner';

interface AppShellProps {
  children: ReactNode;
  hideBottomNav?: boolean;
}

export function AppShell({ children, hideBottomNav = false }: AppShellProps) {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const banner = useAppStore((s) => s.banner);
  const clearBanner = useAppStore((s) => s.clearBanner);
  const isOnline = useOnlineStatus();

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)] transition-colors duration-200">
      {!isOnline && (
        <div className="sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-100">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Offline Mode — Built-in practice banks and saved reviewers remain available.</span>
        </div>
      )}

      <main
        className={`mx-auto w-full max-w-4xl px-4 pt-5 sm:px-6 ${
          hideBottomNav ? 'pb-10' : 'safe-scroll-bottom'
        }`}
      >
        {banner && (
          <div className="mb-4">
            <ErrorBanner message={banner.text} tone={banner.tone} onDismiss={clearBanner} />
          </div>
        )}
        {children}
      </main>

      {!hideBottomNav && <BottomNav activeTab={activeTab} onSelect={setActiveTab} />}
    </div>
  );
}
