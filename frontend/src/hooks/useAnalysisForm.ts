import { useCallback, useState } from 'react';
import {
  ANALYZING_STATUS,
  MAX_SOURCE_BYTES,
  MAX_SOURCE_LIMIT_SUMMARY,
  MAX_SOURCE_LINES,
  READY_STATUS,
} from '@/constants/analysis';
import {
  AnalysisInputError,
  completionMessage,
  runAnalysis,
  validateSourceInput,
} from '@/lib/analysis-engine';
import { countSourceLines, sourceByteLength } from '@/lib/format';
import type { AnalysisOutcome, AppSettings, InputMode } from '@/types';

type AnalysisStatus = 'idle' | 'running' | 'success' | 'error';

interface UploadedFile {
  name: string;
  size: number;
  lines: number;
}

interface UseAnalysisFormOptions {
  initialSource?: string;
  initialFilename?: string;
  initialRealmPath?: string;
  settings: AppSettings;
  onComplete?: (outcome: AnalysisOutcome) => void;
}

const EMPTY_SOURCE = '';

export function useAnalysisForm({
  initialSource = EMPTY_SOURCE,
  initialFilename = 'contract.gno',
  initialRealmPath = '',
  settings,
  onComplete,
}: UseAnalysisFormOptions) {
  const [mode, setModeState] = useState<InputMode>('paste');
  const [source, setSourceState] = useState(initialSource);
  const [filename, setFilename] = useState(initialFilename);
  const [realmPath, setRealmPath] = useState(initialRealmPath);
  const [uploadedFile, setUploadedFile] = useState<UploadedFile | null>(null);
  const [status, setStatus] = useState<AnalysisStatus>('idle');
  const [statusMessage, setStatusMessage] = useState(READY_STATUS);
  const [inputError, setInputError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const resetFeedback = useCallback(() => {
    setStatus('idle');
    setStatusMessage(READY_STATUS);
    setInputError(null);
    setNotice(null);
  }, []);

  const setMode = useCallback(
    (nextMode: InputMode) => {
      setModeState(nextMode);
      setInputError(null);

      if (status !== 'running') {
        setStatus('idle');
        setStatusMessage(READY_STATUS);
      }
    },
    [status],
  );

  const setSource = useCallback(
    (value: string) => {
      setSourceState(value);

      if (status !== 'running') {
        setStatus('idle');
        setStatusMessage(READY_STATUS);
        setInputError(null);
        setNotice(null);
      }
    },
    [status],
  );

  const handleFile = useCallback(
    async (file: File | null) => {
      if (!file) {
        return;
      }

      setModeState('upload');
      setInputError(null);
      setNotice(null);

      if (!file.name.toLowerCase().endsWith('.gno')) {
        setUploadedFile(null);
        setInputError('Select a Gno source file with a .gno extension.');
        setStatus('error');
        setStatusMessage('File rejected: invalid extension.');
        return;
      }

      try {
        const content = await file.text();
        try {
          validateSourceInput(content);
        } catch (error) {
          const message =
            error instanceof AnalysisInputError
              ? error.message
              : 'The selected source exceeds backend limits.';
          setUploadedFile(null);
          setInputError(message);
          setStatus('error');
          setStatusMessage(
            sourceByteLength(content) > MAX_SOURCE_BYTES || countSourceLines(content) > MAX_SOURCE_LINES
              ? `File rejected: exceeds backend limit (${MAX_SOURCE_LIMIT_SUMMARY}).`
              : 'File rejected: invalid source.',
          );
          return;
        }

        setSourceState(content);
        setFilename(file.name);
        setUploadedFile({
          name: file.name,
          size: sourceByteLength(content),
          lines: countSourceLines(content),
        });
        setStatus('idle');
        setStatusMessage(READY_STATUS);
      } catch {
        setUploadedFile(null);
        setInputError('The file could not be read. Try selecting it again.');
        setStatus('error');
        setStatusMessage('File rejected: read failed.');
      }
    },
    [],
  );

  const clearFile = useCallback(() => {
    setUploadedFile(null);
    setSourceState('');
    setFilename(initialFilename);
    resetFeedback();
  }, [initialFilename, resetFeedback]);

  const startAnalysis = useCallback(async () => {
    if (status === 'running') {
      return;
    }

    if (mode === 'upload' && !uploadedFile) {
      setInputError('Upload a .gno file before starting the analysis.');
      setStatus('error');
      setStatusMessage('No file selected.');
      return;
    }

    try {
      validateSourceInput(source);
    } catch (error) {
      const message =
        error instanceof AnalysisInputError
          ? error.message
          : 'Source validation failed.';
      setInputError(message);
      setStatus('error');
      setStatusMessage(message);
      return;
    }

    setStatus('running');
    setStatusMessage(ANALYZING_STATUS);
    setInputError(null);
    setNotice(null);

    try {
      const outcome = await runAnalysis(
        {
          filename: filename.trim() || 'contract.gno',
          sourceCode: source,
          realmPath,
        },
        settings,
      );

      setStatus('success');
      setStatusMessage(completionMessage(outcome.analysis));
      setNotice(outcome.notice ?? null);
      onComplete?.(outcome);
    } catch (error) {
      const message =
        error instanceof AnalysisInputError || error instanceof Error
          ? error.message
          : 'The analysis could not be completed. Try again.';
      setStatus('error');
      setStatusMessage(message);
      setInputError(message);
    }
  }, [
    filename,
    mode,
    onComplete,
    realmPath,
    settings,
    source,
    status,
    uploadedFile,
  ]);

  return {
    mode,
    setMode,
    source,
    setSource,
    filename,
    realmPath,
    setRealmPath,
    uploadedFile,
    status,
    statusMessage,
    inputError,
    notice,
    isRunning: status === 'running',
    sourceLines: countSourceLines(source),
    canAnalyze:
      mode === 'upload' ? Boolean(uploadedFile && source.trim()) : Boolean(source.trim()),
    handleFile,
    clearFile,
    startAnalysis,
    resetFeedback,
  };
}

export type AnalysisFormController = ReturnType<typeof useAnalysisForm>;
