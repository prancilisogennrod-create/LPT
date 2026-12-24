import { useEffect } from 'react';
import { GraduationCap } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { AppShell } from './components/layout/AppShell';
import { ExamRunner } from './components/exam/ExamRunner';
import { HomePage } from './pages/HomePage';
import { PracticePage } from './pages/PracticePage';
import { CreateReviewPage } from './pages/CreateReviewPage';
import { StudyHubPage } from './pages/StudyHubPage';
import { AboutMePage } from './pages/AboutMePage';

export default function App() {
  const hydrated = useAppStore((s) => s.hydrated);
  const hydrate = useAppStore((s) => s.hydrate);
  const activeTab = useAppStore((s) => s.activeTab);
  const runningExam = useAppStore((s) => s.runningExam);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF8F3] px-6 text-center text-[#252B26]">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#5B8266] text-white shadow-sm">
          <GraduationCap className="h-7 w-7" />
        </div>
        <h1 className="font-display-serif text-xl font-bold">LET Mastery AI</h1>
        <p className="mt-1 text-xs text-[#566058]">Opening your offline reviewer...</p>
      </div>
    );
  }

  if (runningExam) {
    return (
      <AppShell hideBottomNav>
        <ExamRunner />
      </AppShell>
    );
  }

  return (
    <AppShell>
      {activeTab === 'home' && <HomePage />}
      {activeTab === 'practice' && <PracticePage />}
      {activeTab === 'create' && <CreateReviewPage />}
      {activeTab === 'hub' && <StudyHubPage />}
      {activeTab === 'about' && <AboutMePage />}
    </AppShell>
  );
}
