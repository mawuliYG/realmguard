package analyzer

import (
	"fmt"
	"sort"

	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
)

type ruleFinding struct {
	ruleID  string
	finding models.Finding
}

// Run executes all static security rules against contract and source, sets file metadata,
// sorts findings by severity and line number, and assigns deterministic IDs.
func Run(contract *parser.ParsedContract, source, filename string) []models.Finding {
	if contract == nil {
		return []models.Finding{}
	}

	var collected []ruleFinding
	for _, rule := range allRules() {
		ruleFindings := rule.Run(contract, source)
		for _, f := range ruleFindings {
			f.File = filename
			if f.Source == "" {
				f.Source = findingSourceStatic
			}
			collected = append(collected, ruleFinding{
				ruleID:  rule.ID(),
				finding: f,
			})
		}
	}

	sort.SliceStable(collected, func(i, j int) bool {
		ri := severityRank(collected[i].finding.Severity)
		rj := severityRank(collected[j].finding.Severity)
		if ri != rj {
			return ri < rj
		}
		if collected[i].finding.Line != collected[j].finding.Line {
			return collected[i].finding.Line < collected[j].finding.Line
		}
		if collected[i].ruleID != collected[j].ruleID {
			return collected[i].ruleID < collected[j].ruleID
		}
		return collected[i].finding.Function < collected[j].finding.Function
	})

	counters := make(map[string]int)
	out := make([]models.Finding, len(collected))
	for i, item := range collected {
		counters[item.ruleID]++
		item.finding.ID = fmt.Sprintf("%s-f%d", item.ruleID, counters[item.ruleID])
		out[i] = item.finding
	}

	return out
}

// ComputeRiskLevel maps the highest severity finding to an overall contract risk classification.
func ComputeRiskLevel(findings []models.Finding) string {
	bestRank := severityRank(severityInformational)
	for _, f := range findings {
		if r := severityRank(f.Severity); r < bestRank {
			bestRank = r
		}
	}

	switch bestRank {
	case 0:
		return "CRITICAL"
	case 1:
		return "HIGH"
	case 2:
		return "MEDIUM"
	case 3:
		return "LOW"
	default:
		return "INFO"
	}
}

func severityRank(severity string) int {
	switch severity {
	case severityCritical:
		return 0
	case severityHigh:
		return 1
	case severityMedium:
		return 2
	case severityLow:
		return 3
	case severityInformational:
		return 4
	default:
		return 5
	}
}
