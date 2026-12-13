import { useDeferredValue, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/app/AppProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/cn';
import { pluralize } from '@/lib/format';
import { AnalysisTable } from '@/components/dashboard/AnalysisTable';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import type { RiskLevel } from '@/types';

type RiskFilter = 'ALL' | RiskLevel;

const RISK_FILTERS: RiskFilter[] = ['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

const filterLabels: Record<RiskFilter, string> = {
  ALL: 'All',
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
  INFO: 'Informational',
};

export function HistoryView() {
  useDocumentTitle('Analysis history');
  const navigate = useNavigate();
  const { analyses, openReport } = useApp();
  const [query, setQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('ALL');
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const normalizedQuery = deferredQuery.trim().toLowerCase();

    return analyses.filter((analysis) => {
      const matchesRisk =
        riskFilter === 'ALL' || analysis.riskLevel === riskFilter;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        analysis.filename.toLowerCase().includes(normalizedQuery) ||
        analysis.realmPath.toLowerCase().includes(normalizedQuery) ||
        analysis.summary.toLowerCase().includes(normalizedQuery);

      return matchesRisk && matchesQuery;
    });
  }, [analyses, deferredQuery, riskFilter]);

  const filtersActive = query.trim().length > 0 || riskFilter !== 'ALL';
  const clearFilters = () => {
    setQuery('');
    setRiskFilter('ALL');
  };

  return (
    <>
      <PageHeader
        title="Analysis history"
        description="Review every report generated in this session and reopen its severity, evidence, and remediation details."
        action={
          <Button
            size="sm"
            leadingIcon="add"
            onClick={() => navigate('/new-analysis')}
          >
            New analysis
          </Button>
        }
      />

      <Card className="flex flex-col gap-gutter-md p-gutter-lg">
        <div className="flex flex-col gap-gutter-md lg:flex-row lg:items-end lg:justify-between">
          <Input
            label="Search analyses"
            leadingIcon="search"
            mono={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by filename, realm path, or summary"
            containerClassName="lg:max-w-md"
            autoComplete="off"
          />
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Risk level
            </span>
            <div
              className="flex flex-wrap gap-gutter-xs"
              role="group"
              aria-label="Filter by risk level"
            >
              {RISK_FILTERS.map((filter) => {
                const active = filter === riskFilter;

                return (
                  <button
                    key={filter}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRiskFilter(filter)}
                    className={cn(
                      'rounded-full border px-gutter-md py-gutter-xs font-label text-label-sm transition-colors duration-state-change focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
                      active
                        ? 'border-primary-container bg-primary-container text-on-primary-container'
                        : 'border-outline-variant bg-surface-container-high text-on-surface-variant hover:bg-surface-bright hover:text-on-surface',
                    )}
                  >
                    {filterLabels[filter]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-t border-outline-variant pt-gutter-md">
          <span className="font-body text-body-sm text-on-surface-variant">
            Showing {filtered.length} of {analyses.length}{' '}
            {pluralize(analyses.length, 'analysis', 'analyses')}
          </span>
          {filtersActive ? (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-sm font-label text-label-sm text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </Card>

      {filtered.length > 0 ? (
        <AnalysisTable analyses={filtered} onViewReport={openReport} />
      ) : (
        <EmptyState
          icon="search"
          title="No analyses found"
          description="No reports match this search and risk level. Clear the filters to see the full history."
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      )}
    </>
  );
}
