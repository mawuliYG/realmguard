package report_registry

import "std"

var reports map[string]Report

type Report struct {
	ReportHash         string
	SourceHash         string
	AnalyzerVersion    string
	RiskClassification string
	Publisher          std.Address
	PublishedAt        int64
}

func init() {
	reports = make(map[string]Report)
}

func Publish(reportHash, sourceHash, analyzerVersion, risk string) string {
	caller := std.PrevRealm().Addr()
	reports[reportHash] = Report{
		ReportHash:         reportHash,
		SourceHash:         sourceHash,
		AnalyzerVersion:    analyzerVersion,
		RiskClassification: risk,
		Publisher:          caller,
		PublishedAt:        std.GetHeight(),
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
