package report_registry

import (
	"strings"
	"testing"
)

const (
	reportHash = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
	sourceHash = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
	otherHash  = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
)

var (
	alice = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	bob   = address("g1v96hg6r0wgc47h6lta047h6lta047h6lm33tq6")
)

func resetReports() {
	reports = make(map[string]Report)
}

func TestPublishAndGetReport(cur realm, t *testing.T) {
	resetReports()
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetHeight(100)

	got := Publish(cross(cur), reportHash, sourceHash, "0.1.0", "HIGH")
	if got != reportHash {
		t.Fatalf("Publish returned %q, want %q", got, reportHash)
	}

	r := GetReport(reportHash)
	if r.ReportHash != reportHash {
		t.Fatalf("ReportHash = %q, want %q", r.ReportHash, reportHash)
	}
	if r.SourceHash != sourceHash {
		t.Fatalf("SourceHash = %q, want %q", r.SourceHash, sourceHash)
	}
	if r.AnalyzerVersion != "0.1.0" {
		t.Fatalf("AnalyzerVersion = %q, want %q", r.AnalyzerVersion, "0.1.0")
	}
	if r.RiskClassification != "HIGH" {
		t.Fatalf("RiskClassification = %q, want %q", r.RiskClassification, "HIGH")
	}
	if r.Publisher != alice {
		t.Fatalf("Publisher = %q, want immediate caller %q", r.Publisher, alice)
	}
	if r.PublishedAt != 100 {
		t.Fatalf("PublishedAt = %d, want %d", r.PublishedAt, 100)
	}
}

func TestGetUnknownReport(t *testing.T) {
	resetReports()

	r := GetReport("unknown")
	if r.ReportHash != "" {
		t.Fatalf("ReportHash = %q, want empty", r.ReportHash)
	}
	if r.SourceHash != "" {
		t.Fatalf("SourceHash = %q, want empty", r.SourceHash)
	}
	if r.AnalyzerVersion != "" {
		t.Fatalf("AnalyzerVersion = %q, want empty", r.AnalyzerVersion)
	}
	if r.RiskClassification != "" {
		t.Fatalf("RiskClassification = %q, want empty", r.RiskClassification)
	}
	if r.Publisher != address("") {
		t.Fatalf("Publisher = %q, want empty", r.Publisher)
	}
	if r.PublishedAt != 0 {
		t.Fatalf("PublishedAt = %d, want 0", r.PublishedAt)
	}
}

// TestPublishExistingHashOverwrites pins the current map-assignment behavior:
// re-publishing an existing report hash replaces the stored report. Rejecting
// duplicates would be a deliberate registry-policy change, not a migration fix.
func TestPublishExistingHashOverwrites(cur realm, t *testing.T) {
	resetReports()
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetHeight(10)
	Publish(cross(cur), reportHash, sourceHash, "0.1.0", "LOW")

	testing.SetRealm(testing.NewUserRealm(bob))
	testing.SetHeight(20)
	Publish(cross(cur), reportHash, otherHash, "9.9.9", "CRITICAL")

	r := GetReport(reportHash)
	if r.SourceHash != otherHash {
		t.Fatalf("SourceHash = %q, want overwritten value %q", r.SourceHash, otherHash)
	}
	if r.AnalyzerVersion != "9.9.9" {
		t.Fatalf("AnalyzerVersion = %q, want %q", r.AnalyzerVersion, "9.9.9")
	}
	if r.RiskClassification != "CRITICAL" {
		t.Fatalf("RiskClassification = %q, want %q", r.RiskClassification, "CRITICAL")
	}
	if r.Publisher != bob {
		t.Fatalf("Publisher = %q, want second publisher %q", r.Publisher, bob)
	}
	if r.PublishedAt != 20 {
		t.Fatalf("PublishedAt = %d, want %d", r.PublishedAt, 20)
	}
}

func TestRender(cur realm, t *testing.T) {
	resetReports()

	if got := Render(""); got != "# RealmGuard Report Registry\n\n" {
		t.Fatalf("empty Render() = %q", got)
	}

	testing.SetRealm(testing.NewUserRealm(alice))
	Publish(cross(cur), reportHash, sourceHash, "0.1.0", "HIGH")

	out := Render("")
	wants := []string{
		"# RealmGuard Report Registry",
		reportHash,
		"risk=HIGH",
		"publisher=" + alice.String(),
	}
	for _, want := range wants {
		if !strings.Contains(out, want) {
			t.Fatalf("Render() output missing %q:\n%s", want, out)
		}
	}
}
