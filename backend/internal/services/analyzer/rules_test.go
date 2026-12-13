package analyzer

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
)

func loadSample(t *testing.T, name string) string {
	t.Helper()
	p := filepath.Join("..", "..", "..", "samples", name)
	data, err := os.ReadFile(p)
	require.NoError(t, err, "failed to read sample %s", name)
	return string(data)
}

func analyzeSource(t *testing.T, filename, source string) []models.Finding {
	t.Helper()
	contract, err := parser.Parse(source)
	require.NoError(t, err, "failed to parse %s", filename)
	findings := Run(contract, source, filename)
	assertValidFindings(t, source, filename, findings)
	return findings
}

func assertValidFindings(t *testing.T, source, filename string, findings []models.Finding) {
	t.Helper()
	for _, f := range findings {
		assert.NotEmpty(t, f.ID)
		assert.NotEmpty(t, f.Title)
		assert.Equal(t, "static", f.Source)
		assert.Equal(t, filename, f.File)
		assert.Positive(t, f.Line)
		assert.NotEmpty(t, f.Evidence)
		assert.True(t, strings.Contains(source, f.Evidence), "evidence %q must be an exact substring of source", f.Evidence)
		assert.NotEmpty(t, f.Explanation)
		assert.NotEmpty(t, f.Recommendation)
		assert.Contains(t, []string{"Critical", "High", "Medium", "Low", "Informational"}, f.Severity)
		assert.Contains(t, []string{"High", "Medium", "Low"}, f.Confidence)
	}
}

func findByRulePrefix(findings []models.Finding, ruleID string) []models.Finding {
	var matched []models.Finding
	for _, f := range findings {
		if strings.HasPrefix(f.ID, ruleID+"-") {
			matched = append(matched, f)
		}
	}
	return matched
}

func TestSamples_SafeCounter(t *testing.T) {
	src := loadSample(t, "safe_counter.gno")
	findings := analyzeSource(t, "safe_counter.gno", src)

	for _, f := range findings {
		assert.NotContains(t, []string{"Critical", "High"}, f.Severity, "safe_counter.gno should have zero High/Critical findings, got %+v", f)
	}
	assert.Empty(t, findings)
	assert.Equal(t, "INFO", ComputeRiskLevel(findings))
}

func TestSamples_Vault(t *testing.T) {
	src := loadSample(t, "vault.gno")
	findings := analyzeSource(t, "vault.gno", src)

	rg001 := findByRulePrefix(findings, "RG-001")
	require.Len(t, rg001, 2)

	assert.Equal(t, "RG-001-f1", rg001[0].ID)
	assert.Equal(t, "High", rg001[0].Severity)
	assert.Contains(t, rg001[0].Title, "Missing Caller Check")
	assert.Equal(t, "SetOwner", rg001[0].Function)
	assert.Equal(t, 14, rg001[0].Line)

	assert.Equal(t, "RG-001-f2", rg001[1].ID)
	assert.Equal(t, "High", rg001[1].Severity)
	assert.Equal(t, "Deposit", rg001[1].Function)
	assert.Equal(t, 18, rg001[1].Line)

	assert.Equal(t, "HIGH", ComputeRiskLevel(findings))
}

func TestSamples_PointerLeak(t *testing.T) {
	src := loadSample(t, "pointer_leak.gno")
	findings := analyzeSource(t, "pointer_leak.gno", src)

	rg002 := findByRulePrefix(findings, "RG-002")
	require.Len(t, rg002, 1)

	assert.Equal(t, "RG-002-f1", rg002[0].ID)
	assert.Equal(t, "Medium", rg002[0].Severity)
	assert.Contains(t, rg002[0].Title, "Mutable State Exposure")
	assert.Equal(t, "GetConfig", rg002[0].Function)
	assert.Equal(t, 15, rg002[0].Line)
	assert.Equal(t, "MEDIUM", ComputeRiskLevel(findings))
}

func TestRG001_MissingCallerCheck(t *testing.T) {
	t.Run("positive_exported_mutator_without_caller_check", func(t *testing.T) {
		src := `package counter

var total int64

func Add(v int64) {
	total += v
}
`
		findings := analyzeSource(t, "counter.gno", src)
		rg := findByRulePrefix(findings, "RG-001")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "Missing Caller Check")
		assert.Equal(t, 5, rg[0].Line)
		assert.Equal(t, "Add", rg[0].Function)
		assert.Equal(t, "High", rg[0].Severity)
		assert.Equal(t, "Medium", rg[0].Confidence)
	})

	t.Run("negative_with_prev_realm_check", func(t *testing.T) {
		src := `package counter

import "std"

var (
	owner std.Address
	total int64
)

func Add(v int64) {
	if std.PrevRealm().Addr() != owner {
		panic("unauthorized")
	}
	total += v
}
`
		findings := analyzeSource(t, "counter.gno", src)
		assert.Empty(t, findByRulePrefix(findings, "RG-001"))
	})
}

func TestRG002_MutableStateExposure(t *testing.T) {
	t.Run("positive_returns_pointer_to_global", func(t *testing.T) {
		src := `package state

type Settings struct {
	Paused bool
}

var settings Settings

func GetSettings() *Settings {
	return &settings
}
`
		findings := analyzeSource(t, "state.gno", src)
		rg := findByRulePrefix(findings, "RG-002")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "Mutable State Exposure")
		assert.Equal(t, 10, rg[0].Line)
		assert.Equal(t, "GetSettings", rg[0].Function)
		assert.Equal(t, "Medium", rg[0].Severity)
	})

	t.Run("negative_returns_pointer_to_local_copy", func(t *testing.T) {
		src := `package state

type Settings struct {
	Paused bool
}

var settings Settings

func GetSettingsCopy() *Settings {
	copyVal := settings
	return &copyVal
}
`
		findings := analyzeSource(t, "state.gno", src)
		assert.Empty(t, findByRulePrefix(findings, "RG-002"))
	})
}

func TestRG003_UnsafeImport(t *testing.T) {
	t.Run("positive_unsafe_call", func(t *testing.T) {
		src := `package bad

import "unsafe"

func ReadPtr(x *int) unsafe.Pointer {
	return unsafe.Pointer(x)
}
`
		findings := analyzeSource(t, "bad.gno", src)
		rg := findByRulePrefix(findings, "RG-003")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "Unsafe Import")
		assert.Equal(t, 6, rg[0].Line)
		assert.Equal(t, "ReadPtr", rg[0].Function)
		assert.Equal(t, "High", rg[0].Severity)
		assert.Equal(t, "High", rg[0].Confidence)
	})

	t.Run("positive_blank_unsafe_import", func(t *testing.T) {
		src := `package bad

import _ "unsafe"

func Ping() string {
	return "pong"
}
`
		findings := analyzeSource(t, "bad.gno", src)
		rg := findByRulePrefix(findings, "RG-003")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "Unsafe Import")
		assert.Equal(t, 3, rg[0].Line)
		assert.Equal(t, "", rg[0].Function)
	})

	t.Run("negative_safe_imports", func(t *testing.T) {
		src := `package good

import "strconv"

func Format(n int64) string {
	return strconv.FormatInt(n, 10)
}
`
		findings := analyzeSource(t, "good.gno", src)
		assert.Empty(t, findByRulePrefix(findings, "RG-003"))
	})
}

func TestRG004_UnboundedLoop(t *testing.T) {
	t.Run("positive_range_over_slice_param", func(t *testing.T) {
		src := `package batch

func Sum(values []int64) int64 {
	var total int64
	for _, v := range values {
		total += v
	}
	return total
}
`
		findings := analyzeSource(t, "batch.gno", src)
		rg := findByRulePrefix(findings, "RG-004")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "Unbounded Loop")
		assert.Equal(t, 5, rg[0].Line)
		assert.Equal(t, "Sum", rg[0].Function)
		assert.Equal(t, "Medium", rg[0].Severity)
		assert.Equal(t, "Low", rg[0].Confidence)
	})

	t.Run("positive_for_len_over_global", func(t *testing.T) {
		src := `package batch

var entries []int64

func TotalEntries() int64 {
	var total int64
	for i := 0; i < len(entries); i++ {
		total += entries[i]
	}
	return total
}
`
		findings := analyzeSource(t, "batch.gno", src)
		rg := findByRulePrefix(findings, "RG-004")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "Unbounded Loop")
		assert.Equal(t, 7, rg[0].Line)
		assert.Equal(t, "TotalEntries", rg[0].Function)
	})

	t.Run("negative_bounded_loop", func(t *testing.T) {
		src := `package batch

func SumBounded(values []int64) int64 {
	if len(values) > 100 {
		panic("too many values")
	}
	var total int64
	for _, v := range values {
		total += v
	}
	return total
}

func FixedLoop() int {
	total := 0
	for i := 0; i < 10; i++ {
		total += i
	}
	return total
}
`
		findings := analyzeSource(t, "batch.gno", src)
		assert.Empty(t, findByRulePrefix(findings, "RG-004"))
	})
}

func TestRG005_RenderInputInjection(t *testing.T) {
	t.Run("positive_render_concatenates_path", func(t *testing.T) {
		src := `package blog

func Render(path string) string {
	return "# Welcome " + path
}
`
		findings := analyzeSource(t, "blog.gno", src)
		rg := findByRulePrefix(findings, "RG-005")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "Render Input Injection")
		assert.Equal(t, 4, rg[0].Line)
		assert.Equal(t, "Render", rg[0].Function)
		assert.Equal(t, "Medium", rg[0].Severity)
		assert.Equal(t, "Low", rg[0].Confidence)
	})

	t.Run("positive_caller_passes_concat_to_render", func(t *testing.T) {
		src := `package blog

func Render(path string) string {
	if path == "home" {
		return "Home"
	}
	return "Unknown"
}

func Preview(slug string) string {
	return Render("post/" + slug)
}
`
		findings := analyzeSource(t, "blog.gno", src)
		rg := findByRulePrefix(findings, "RG-005")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "Render Input Injection")
		assert.Equal(t, 11, rg[0].Line)
		assert.Equal(t, "Preview", rg[0].Function)
	})

	t.Run("negative_escaped_or_unused_param", func(t *testing.T) {
		src := `package blog

import (
	"html"
	"strconv"
)

var views int64

func Render(path string) string {
	if path == "views" {
		return "Views: " + strconv.FormatInt(views, 10)
	}
	return "Page: " + html.EscapeString(path)
}
`
		findings := analyzeSource(t, "blog.gno", src)
		assert.Empty(t, findByRulePrefix(findings, "RG-005"))
	})
}

func TestRG006_IsUserCallMisuse(t *testing.T) {
	t.Run("positive_exported_mutator_uses_is_user_call", func(t *testing.T) {
		src := `package auth

import "std"

var counter int64

func Increment() {
	if !std.IsUserCall() {
		panic("user call required")
	}
	counter++
}
`
		findings := analyzeSource(t, "auth.gno", src)
		rg := findByRulePrefix(findings, "RG-006")
		require.Len(t, rg, 1)
		assert.Contains(t, rg[0].Title, "IsUserCall Misuse")
		assert.Equal(t, 8, rg[0].Line)
		assert.Equal(t, "Increment", rg[0].Function)
		assert.Equal(t, "Low", rg[0].Severity)
		assert.Equal(t, "Low", rg[0].Confidence)
	})

	t.Run("negative_with_prev_realm_check", func(t *testing.T) {
		src := `package auth

import "std"

var (
	owner   std.Address
	counter int64
)

func Increment() {
	if !std.IsUserCall() {
		panic("user call required")
	}
	if std.PrevRealm().Addr() != owner {
		panic("unauthorized")
	}
	counter++
}

func IsDirectUser() bool {
	return std.IsUserCall()
}
`
		findings := analyzeSource(t, "auth.gno", src)
		assert.Empty(t, findByRulePrefix(findings, "RG-006"))
	})
}

func TestOrchestrator_SortingIDsAndRiskLevel(t *testing.T) {
	src := `package mixed

import (
	"std"
	"unsafe"
)

var (
	owner int64
	items []int64
)

func Render(path string) string {
	return "Item: " + path
}

func UnsafeOp(p *int) unsafe.Pointer {
	return unsafe.Pointer(p)
}

func Mutate(vals []int64) {
	for _, v := range vals {
		owner += v
	}
}

func UserOnly() {
	if !std.IsUserCall() {
		panic("only user")
	}
}
`
	findings := analyzeSource(t, "mixed.gno", src)
	require.GreaterOrEqual(t, len(findings), 5)

	// Verify descending severity order and ascending line within same severity.
	for i := 1; i < len(findings); i++ {
		prevRank := severityRank(findings[i-1].Severity)
		currRank := severityRank(findings[i].Severity)
		assert.LessOrEqual(t, prevRank, currRank)
		if prevRank == currRank {
			assert.LessOrEqual(t, findings[i-1].Line, findings[i].Line)
		}
	}

	assert.Equal(t, "HIGH", ComputeRiskLevel(findings))
	assert.Equal(t, "CRITICAL", ComputeRiskLevel([]models.Finding{{Severity: "Critical"}, {Severity: "Low"}}))
	assert.Equal(t, "LOW", ComputeRiskLevel([]models.Finding{{Severity: "Low"}, {Severity: "Informational"}}))
	assert.Equal(t, "INFO", ComputeRiskLevel([]models.Finding{{Severity: "Informational"}}))
	assert.Equal(t, "INFO", ComputeRiskLevel(nil))
	assert.Empty(t, Run(nil, "", "empty.gno"))
}
