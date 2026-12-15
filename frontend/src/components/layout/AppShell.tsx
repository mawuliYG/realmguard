import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useApp } from '@/app/AppProvider';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { ReportModal } from '@/components/analysis/ReportModal';
import { MobileDrawer } from '@/components/layout/MobileDrawer';
import { MobileHeader } from '@/components/layout/MobileHeader';
import { Sidebar } from '@/components/layout/Sidebar';
import type { AnalysisRecord } from '@/types';

export function AppShell() {
  const location = useLocation();
  const { report, closeReport, settings, updatePublication } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lastReport, setLastReport] = useState<AnalysisRecord | null>(report);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  useEffect(() => {
    setDrawerOpen(false);
    window.scrollTo({ top: 0, left: 0 });
  }, [location.pathname]);

  useEffect(() => {
    if (isDesktop) {
      setDrawerOpen(false);
    }
  }, [isDesktop]);

  useEffect(() => {
    if (report) {
      setLastReport(report);
    }
  }, [report]);

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-on-surface lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-[8px] focus:border focus:border-primary focus:bg-surface-container-high focus:px-gutter-md focus:py-gutter-sm focus:font-label focus:text-label-lg focus:text-on-surface"
      >
        Skip to content
      </a>

      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader onOpenMenu={() => setDrawerOpen(true)} />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-gutter-lg py-gutter-lg focus:outline-none lg:p-gutter-xl"
        >
          <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-gutter-xl">
            <Outlet />
          </div>
        </main>
      </div>

      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <ReportModal
        analysis={report ?? lastReport}
        apiBaseUrl={settings.apiBaseUrl}
        onPublication={updatePublication}
        open={Boolean(report)}
        onClose={closeReport}
      />
    </div>
  );
}
