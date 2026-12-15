import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_APP_SETTINGS, MOCK_ANALYSES } from '@/data/mock-data';
import { useLocalStorageState } from '@/hooks/useLocalStorageState';
import type { AnalysisRecord, AppSettings, Network, Publication } from '@/types';

const SETTINGS_KEY = 'realmguard.settings.v1';
const MAX_SESSION_ANALYSES = 20;

interface AppContextValue {
  settings: AppSettings;
  network: Network;
  updateSettings: (patch: Partial<AppSettings>) => void;
  analyses: AnalysisRecord[];
  addAnalysis: (analysis: AnalysisRecord) => void;
  resetAnalyses: () => void;
  report: AnalysisRecord | null;
  openReport: (analysis: AnalysisRecord) => void;
  closeReport: () => void;
  updatePublication: (analysis: AnalysisRecord, publication: Publication | undefined) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function sanitizeSettings(value: AppSettings): AppSettings {
  return {
    apiBaseUrl:
      typeof value?.apiBaseUrl === 'string'
        ? value.apiBaseUrl
        : DEFAULT_APP_SETTINGS.apiBaseUrl,
    network: value?.network === 'mainnet' ? 'mainnet' : 'testnet',
    fallbackToDemo:
      typeof value?.fallbackToDemo === 'boolean'
        ? value.fallbackToDemo
        : DEFAULT_APP_SETTINGS.fallbackToDemo,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [storedSettings, setStoredSettings] = useLocalStorageState<AppSettings>(
    SETTINGS_KEY,
    DEFAULT_APP_SETTINGS,
  );
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>(MOCK_ANALYSES);
  const [report, setReport] = useState<AnalysisRecord | null>(null);

  const settings = useMemo(
    () => sanitizeSettings(storedSettings),
    [storedSettings],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setStoredSettings((previous) => ({
        ...sanitizeSettings(previous),
        ...patch,
      }));
    },
    [setStoredSettings],
  );

  const addAnalysis = useCallback((analysis: AnalysisRecord) => {
    setAnalyses((previous) => [
      analysis,
      ...previous.filter((item) => item.id !== analysis.id),
    ].slice(0, MAX_SESSION_ANALYSES));
  }, []);

  const resetAnalyses = useCallback(() => {
    setAnalyses(MOCK_ANALYSES);
    setReport(null);
  }, []);

  const openReport = useCallback((analysis: AnalysisRecord) => {
    setReport(analysis);
  }, []);

  const closeReport = useCallback(() => setReport(null), []);

  const updatePublication = useCallback((analysis: AnalysisRecord, publication: Publication | undefined) => {
    function update(record: AnalysisRecord): AnalysisRecord {
      if (record.id !== analysis.id || record.backend?.instanceId !== analysis.backend?.instanceId ||
          record.backend?.apiBaseUrl !== analysis.backend?.apiBaseUrl) return record;
      return { ...record, publication };
    }
    setAnalyses((previous) => previous.map(update));
    setReport((previous) => previous ? update(previous) : previous);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      network: settings.network,
      updateSettings,
      analyses,
      addAnalysis,
      resetAnalyses,
      report,
      openReport,
      closeReport,
      updatePublication,
    }),
    [
      settings,
      updateSettings,
      analyses,
      addAnalysis,
      resetAnalyses,
      report,
      openReport,
      closeReport,
      updatePublication,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error('useApp must be used inside <AppProvider>.');
  }

  return context;
}
