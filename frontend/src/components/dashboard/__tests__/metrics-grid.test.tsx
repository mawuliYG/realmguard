import { fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppProvider, useApp } from '@/app/AppProvider';
import { OverviewView } from '@/components/views/OverviewView';
import { MOCK_ANALYSES } from '@/data/mock-data';
import type { AnalysisRecord, Severity } from '@/types';

function liveReport(id: string, ...severities: Severity[]): AnalysisRecord {
  return {
    ...MOCK_ANALYSES[0],
    id,
    mode: 'api',
    sample: undefined,
    riskLevel: 'INFO',
    findings: severities.map((severity, index) => ({
      ...MOCK_ANALYSES[0].findings[0], id: `${id}-${index}`, severity,
    })),
  };
}

const actions: { label: string; record: AnalysisRecord }[] = [
  { label: 'Add first report', record: liveReport('first', 'Critical', 'High', 'High', 'Medium', 'Low') },
  { label: 'Add second report', record: liveReport('second', 'Critical', 'Medium', 'Low', 'Low') },
  { label: 'Replace first report', record: liveReport('first', 'Low') },
  { label: 'Add demo report', record: { ...liveReport('demo', 'Critical'), mode: 'demo' } },
  { label: 'Add sample report', record: { ...liveReport('sample', 'Critical'), sample: true } },
  { label: 'Add informational report', record: liveReport('info', 'Informational', 'Informational') },
];

function HistoryControls() {
  const { addAnalysis, resetAnalyses } = useApp();
  return (
    <>
      {actions.map(({ label, record }) => (
        <button key={label} type="button" onClick={() => addAnalysis(record)}>{label}</button>
      ))}
      <button type="button" onClick={resetAnalyses}>Reset analysis history</button>
    </>
  );
}

function renderOverview() {
  render(
    <AppProvider>
      <MemoryRouter>
        <HistoryControls />
        <Routes>
          <Route path="/" element={<OverviewView />} />
          <Route path="/analysis-history" element={<Link to="/">Back to overview</Link>} />
        </Routes>
      </MemoryRouter>
    </AppProvider>,
  );
}

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

const labels = [
  'Critical vulnerabilities', 'High-risk findings', 'Medium-risk findings', 'Low-risk findings',
];

function expectCounts(counts: [number, number, number, number]) {
  const scope = within(screen.getByRole('region', { name: 'Live API findings' }));
  expect(scope.getAllByRole('article')).toHaveLength(4);
  labels.forEach((label, index) => {
    const card = scope.getByRole('heading', { name: label }).closest('article')!;
    expect(within(card).getByText(String(counts[index]))).toBeVisible();
  });
}

describe('Security Overview Live API metrics', () => {
  it('starts at zero despite seeded history and excludes subsequent demo and sample reports', () => {
    renderOverview();
    expectCounts([0, 0, 0, 0]);
    expect(screen.getByText('No completed Live API analyses in this session.')).toBeVisible();

    click('Add demo report');
    click('Add sample report');
    expectCounts([0, 0, 0, 0]);
    expect(screen.getByText('No completed Live API analyses in this session.')).toBeVisible();
  });

  it('updates and aggregates based on individual findings as analyses are added', () => {
    renderOverview();
    click('Add first report');
    expectCounts([1, 2, 1, 1]);
    expect(screen.queryByText('No completed Live API analyses in this session.')).not.toBeInTheDocument();

    click('Add second report');
    expectCounts([2, 2, 2, 3]);
  });

  it('replaces the same report ID without double counting and resets to zero', () => {
    renderOverview();
    click('Add first report');
    click('Add second report');
    click('Replace first report');
    expectCounts([1, 0, 1, 3]);

    click('Reset analysis history');
    expectCounts([0, 0, 0, 0]);
    expect(screen.getByText('No completed Live API analyses in this session.')).toBeVisible();
  });

  it('shows informational findings separately from the four cards', () => {
    renderOverview();
    click('Add informational report');
    expectCounts([0, 0, 0, 0]);
    expect(screen.getByText('Informational findings (excluded from the cards): 2')).toBeVisible();
  });

  it('keeps counts when the dashboard unmounts and remounts on navigation', () => {
    renderOverview();
    click('Add first report');
    fireEvent.click(screen.getByRole('link', { name: 'View all history' }));
    expect(screen.queryByRole('region', { name: 'Live API findings' })).not.toBeInTheDocument();

    click('Add second report');
    fireEvent.click(screen.getByRole('link', { name: 'Back to overview' }));
    expectCounts([2, 2, 2, 3]);
  });
});
