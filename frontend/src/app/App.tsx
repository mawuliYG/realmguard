import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from '@/app/AppProvider';
import { ToastProvider } from '@/app/ToastProvider';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { AppShell } from '@/components/layout/AppShell';
import { DocumentationView } from '@/components/views/DocumentationView';
import { HistoryView } from '@/components/views/HistoryView';
import { NewAnalysisView } from '@/components/views/NewAnalysisView';
import { NotFoundView } from '@/components/views/NotFoundView';
import { OverviewView } from '@/components/views/OverviewView';
import { SettingsView } from '@/components/views/SettingsView';

export function App() {
  return (
    <ErrorBoundary>
      <HashRouter>
        <ToastProvider>
          <AppProvider>
            <Routes>
              <Route path="/" element={<AppShell />}>
                <Route index element={<Navigate to="/overview" replace />} />
                <Route path="overview" element={<OverviewView />} />
                <Route path="new-analysis" element={<NewAnalysisView />} />
                <Route path="analysis-history" element={<HistoryView />} />
                <Route path="documentation" element={<DocumentationView />} />
                <Route path="settings" element={<SettingsView />} />
                <Route path="*" element={<NotFoundView />} />
              </Route>
            </Routes>
          </AppProvider>
        </ToastProvider>
      </HashRouter>
    </ErrorBoundary>
  );
}
