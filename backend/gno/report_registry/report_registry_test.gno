package report_registry

import (
	"chain/runtime"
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
	authorizedPublisher = alice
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

func expectRejection(t *testing.T, want string, publish func()) {
	t.Helper()
	if got := revive(publish); got != want {
		t.Errorf("Publish panic = %v, want %q", got, want)
	}
}

func TestPublishRequiresDirectAuthorizedCaller(cur realm, t *testing.T) {
	resetReports()
	testing.SetOriginCaller(alice)
	relayPath := "gno.land/r/dev/relay"
	// Simulate the immediate user, uploaded realm, and user-run frames.
	callers := []struct {
		name      string
		caller    runtime.Realm
		publisher address
	}{
		{"unconfigured", testing.NewUserRealm(alice), address("")},
		{"different user", testing.NewUserRealm(bob), alice},
		{"uploaded realm", testing.NewCodeRealm(relayPath), alice},
		{"user-run code with publisher address", runtime.NewRealm(alice, "gno.land/e/"+alice.String()+"/run"), alice},
	}
	for _, tc := range callers {
		authorizedPublisher = tc.publisher
		testing.SetRealm(tc.caller)
		expectRejection(t, "unauthorized publisher", func() {
			Publish(cross(cur), reportHash, sourceHash, "0.1.0", "HIGH")
		})
		if len(reports) != 0 {
			t.Fatalf("%s created a report", tc.name)
		}
	}
}

func TestPublishRejectsDuplicateAndPreservesRecord(cur realm, t *testing.T) {
	resetReports()
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetHeight(10)
	Publish(cross(cur), reportHash, sourceHash, "0.1.0", "LOW")
	original := GetReport(reportHash)
	testing.SetHeight(20)
	expectRejection(t, "report already published", func() {
		Publish(cross(cur), reportHash, otherHash, "9.9.9", "CRITICAL")
	})
	if got := GetReport(reportHash); got != original || len(reports) != 1 {
		t.Fatalf("duplicate changed record: got %v, want %v", got, original)
	}
}

func TestPublishRejectsInvalidMetadata(cur realm, t *testing.T) {
	resetReports()
	testing.SetRealm(testing.NewUserRealm(alice))
	for _, invalid := range []string{"", reportHash[:63], reportHash + "a", "A" + reportHash[1:], "g" + reportHash[1:]} {
		expectRejection(t, "invalid canonical hash", func() {
			Publish(cross(cur), invalid, sourceHash, "0.1.0", "HIGH")
		})
		expectRejection(t, "invalid canonical hash", func() {
			Publish(cross(cur), reportHash, invalid, "0.1.0", "HIGH")
		})
	}
	for _, invalid := range []string{"", "0.1", "1.2.3.4", "1..3", "01.2.3", "v1.2.3", "1.2.3-rc", strings.Repeat("1", 29) + ".2.3"} {
		expectRejection(t, "invalid analyzer version", func() {
			Publish(cross(cur), reportHash, sourceHash, invalid, "HIGH")
		})
	}
	for _, invalid := range []string{"", "high", "HIGH\n", "INFORMATIONAL"} {
		expectRejection(t, "invalid risk classification", func() {
			Publish(cross(cur), reportHash, sourceHash, "0.1.0", invalid)
		})
	}
	if len(reports) != 0 {
		t.Fatal("invalid metadata created a report")
	}
	// INFO is the backend's risk classification when no higher findings exist.
	Publish(cross(cur), reportHash, sourceHash, "0.1.0", "INFO")
	if GetReport(reportHash).RiskClassification != "INFO" {
		t.Fatal("INFO record missing")
	}
}

func TestRender(cur realm, t *testing.T) {
	resetReports()
	home := Render("")
	if !strings.Contains(home, "canonical report hash") {
		t.Fatalf("missing lookup instructions: %q", home)
	}
	testing.SetRealm(testing.NewUserRealm(alice))
	Publish(cross(cur), reportHash, sourceHash, "0.1.0", "HIGH")
	out := Render(reportHash)
	Publish(cross(cur), otherHash, sourceHash, "0.1.0", "LOW")
	if Render("") != home || Render(reportHash) != out {
		t.Fatal("unrelated records changed the home page or single-report output")
	}
	for _, want := range []string{reportHash, "risk=HIGH", "publisher=" + alice.String()} {
		if !strings.Contains(out, want) {
			t.Fatalf("Render output missing %q: %q", want, out)
		}
	}
	if len(out) > 256 || !strings.Contains(Render(sourceHash), "Report not found.") {
		t.Fatal("unexpected bounded lookup result")
	}
	oversized := strings.Repeat("a", 4096)
	if got := Render(oversized); len(got) > 256 || !strings.Contains(got, "Invalid report hash.") {
		t.Fatal("invalid input was echoed or accepted")
	}
}
