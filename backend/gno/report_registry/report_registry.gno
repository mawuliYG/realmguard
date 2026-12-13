package report_registry

import "chain/runtime"

var reports map[string]Report

type Report struct {
	ReportHash         string
	SourceHash         string
	AnalyzerVersion    string
	RiskClassification string
	Publisher          address
	PublishedAt        int64
}

func init() {
	reports = make(map[string]Report)
}

// Publish records a report keyed by reportHash. As a crossing function, cur is
// injected by the runtime and cur.Previous() identifies the immediate caller.
func Publish(cur realm, reportHash, sourceHash, analyzerVersion, risk string) string {
	caller := cur.Previous().Address()
	reports[reportHash] = Report{
		ReportHash:         reportHash,
		SourceHash:         sourceHash,
		AnalyzerVersion:    analyzerVersion,
		RiskClassification: risk,
		Publisher:          caller,
		PublishedAt:        runtime.ChainHeight(),
	}
	return reportHash
}

func GetReport(hash string) Report {
	return reports[hash]
}

func Render(path string) string {
	out := "# RealmGuard Report Registry\n\n"
	for h, r := range reports {
		out += "- " + h + " | risk=" + r.RiskClassification + " | publisher=" + r.Publisher.String() + "\n"
	}
	return out
}
