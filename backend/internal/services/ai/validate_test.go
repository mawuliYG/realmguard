package ai

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
)

const sampleGnoSource = `package counter

import "std"

var owner = std.Address("g1owner")
var count int

func Increment() {
	count++
}

func Reset() {
	count = 0
}
`

func sampleParsedAndFindings() (*parser.ParsedContract, []models.Finding) {
	parsed := &parser.ParsedContract{
		PackageName: "counter",
		Functions: []parser.FunctionAST{
			{Name: "Increment", Line: 8, EndLine: 10, IsExported: true, Mutates: []string{"count"}},
			{Name: "Reset", Line: 12, EndLine: 14, IsExported: true, Mutates: []string{"count"}},
		},
	}
	staticFindings := []models.Finding{
		{
			ID:             "static-1",
			Title:          "Unchecked state mutation",
			Severity:       "High",
			Source:         "static",
			File:           "counter.gno",
			Line:           12,
			Function:       "Reset",
			Evidence:       "count = 0",
			Explanation:    "Reset mutates state without caller check.",
			Recommendation: "Verify std.PrevRealm().Addr() == owner.",
			Confidence:     "High",
		},
	}
	return parsed, staticFindings
}

func TestValidateAndFilter_RejectsUnknownFields(t *testing.T) {
	parsed, staticFindings := sampleParsedAndFindings()

	t.Run("top-level unknown field", func(t *testing.T) {
		raw := `{"summary":"Looks risky","extra":"nope","findings":[]}`
		res, err := ValidateAndFilter(raw, sampleGnoSource, "counter.gno", parsed, staticFindings)
		require.Error(t, err)
		assert.Nil(t, res)
	})

	t.Run("nested finding unknown field", func(t *testing.T) {
		raw := `{
			"summary":"Looks risky",
			"findings":[{
				"id":"ai-1",
				"title":"Missing auth",
				"severity":"High",
				"source":"ai",
				"file":"counter.gno",
				"line":12,
				"function":"Reset",
				"evidence":"count = 0",
				"explanation":"No caller check",
				"recommendation":"Check caller",
				"confidence":"High",
				"unexpectedField":123
			}]
		}`
		res, err := ValidateAndFilter(raw, sampleGnoSource, "counter.gno", parsed, staticFindings)
		require.Error(t, err)
		assert.Nil(t, res)
	})

	t.Run("trailing non-whitespace data", func(t *testing.T) {
		raw := `{"summary":"Looks risky","findings":[]} trailing prose`
		res, err := ValidateAndFilter(raw, sampleGnoSource, "counter.gno", parsed, staticFindings)
		require.Error(t, err)
		assert.Nil(t, res)
	})
}

func TestValidateAndFilter_RejectsMissingOrInvalidRequiredFields(t *testing.T) {
	parsed, staticFindings := sampleParsedAndFindings()

	cases := []struct {
		name string
		raw  string
	}{
		{
			name: "missing summary",
			raw:  `{"findings":[]}`,
		},
		{
			name: "whitespace summary",
			raw:  `{"summary":"   ","findings":[]}`,
		},
		{
			name: "missing finding title",
			raw:  `{"summary":"ok","findings":[{"severity":"High","source":"ai","line":12,"function":"Reset","evidence":"count = 0","explanation":"exp","recommendation":"rec","confidence":"High"}]}`,
		},
		{
			name: "invalid severity",
			raw:  `{"summary":"ok","findings":[{"title":"t","severity":"Urgent","source":"ai","line":12,"function":"Reset","evidence":"count = 0","explanation":"exp","recommendation":"rec","confidence":"High"}]}`,
		},
		{
			name: "invalid source static",
			raw:  `{"summary":"ok","findings":[{"title":"t","severity":"High","source":"static","line":12,"function":"Reset","evidence":"count = 0","explanation":"exp","recommendation":"rec","confidence":"High"}]}`,
		},
		{
			name: "invalid confidence",
			raw:  `{"summary":"ok","findings":[{"title":"t","severity":"High","source":"ai","line":12,"function":"Reset","evidence":"count = 0","explanation":"exp","recommendation":"rec","confidence":"Certain"}]}`,
		},
		{
			name: "line zero",
			raw:  `{"summary":"ok","findings":[{"title":"t","severity":"High","source":"ai","line":0,"function":"Reset","evidence":"count = 0","explanation":"exp","recommendation":"rec","confidence":"High"}]}`,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			res, err := ValidateAndFilter(tc.raw, sampleGnoSource, "counter.gno", parsed, staticFindings)
			require.Error(t, err)
			assert.Nil(t, res)
		})
	}
}

func TestValidateAndFilter_DropsInventedLineNumber(t *testing.T) {
	parsed, staticFindings := sampleParsedAndFindings()

	raw := `{
		"summary": "Found an issue in Reset and an unverified issue.",
		"findings": [
			{
				"title": "Hallucinated line",
				"severity": "Medium",
				"source": "ai",
				"line": 999,
				"function": "Reset",
				"evidence": "count = 0",
				"explanation": "Invented line number.",
				"recommendation": "Ignore.",
				"confidence": "Low"
			},
			{
				"title": "Valid AST line",
				"severity": "Low",
				"source": "ai",
				"line": 8,
				"function": "Increment",
				"evidence": "count++",
				"explanation": "Unbounded increment.",
				"recommendation": "Add access control if needed.",
				"confidence": "Medium"
			}
		]
	}`

	res, err := ValidateAndFilter(raw, sampleGnoSource, "counter.gno", parsed, staticFindings)
	require.NoError(t, err)
	require.Len(t, res.Findings, 1)
	assert.Equal(t, "Valid AST line", res.Findings[0].Title)
	assert.Equal(t, 8, res.Findings[0].Line)
	assert.Equal(t, "ai-1", res.Findings[0].ID)
	assert.Equal(t, "counter.gno", res.Findings[0].File)
}

func TestValidateAndFilter_DropsMissingEvidence(t *testing.T) {
	parsed, staticFindings := sampleParsedAndFindings()

	raw := `{
		"summary": "Checked contract.",
		"findings": [
			{
				"title": "Hallucinated code snippet",
				"severity": "High",
				"source": "ai",
				"line": 12,
				"function": "Reset",
				"evidence": "nonExistentFunc()",
				"explanation": "Fabricated evidence.",
				"recommendation": "Fix it.",
				"confidence": "High"
			}
		]
	}`

	res, err := ValidateAndFilter(raw, sampleGnoSource, "counter.gno", parsed, staticFindings)
	require.NoError(t, err)
	assert.Equal(t, "Checked contract.", res.Summary)
	assert.Empty(t, res.Findings)
}

func TestValidateAndFilter_AcceptsValidPayloadWithCodeFences(t *testing.T) {
	parsed, staticFindings := sampleParsedAndFindings()

	raw := "```json\n" + `{
		"summary": "Reset lacks owner verification.",
		"findings": [
			{
				"title": "Public state reset without caller check",
				"severity": "High",
				"source": "both",
				"line": 12,
				"function": "Reset",
				"evidence": "count = 0",
				"explanation": "Any caller can reset the counter.",
				"recommendation": "Require std.PrevRealm().Addr() == owner.",
				"confidence": "High"
			}
		]
	}` + "\n```"

	res, err := ValidateAndFilter(raw, sampleGnoSource, "counter.gno", parsed, staticFindings)
	require.NoError(t, err)
	require.NotNil(t, res)
	assert.Equal(t, "Reset lacks owner verification.", res.Summary)
	require.Len(t, res.Findings, 1)

	f := res.Findings[0]
	assert.Equal(t, "ai-1", f.ID)
	assert.Equal(t, "counter.gno", f.File)
	assert.Equal(t, "both", f.Source)
	assert.Equal(t, "High", f.Severity)
	assert.Equal(t, 12, f.Line)
	assert.Equal(t, "Reset", f.Function)
	assert.Equal(t, "count = 0", f.Evidence)
}

func TestClient_MockMode(t *testing.T) {
	parsed, staticFindings := sampleParsedAndFindings()
	client := NewClient("", "gemini-1.5-flash", 5*time.Second, true)

	ctx := context.Background()

	explainRes, err := client.Explain(ctx, sampleGnoSource, "counter.gno", parsed, staticFindings)
	require.NoError(t, err)
	require.NotNil(t, explainRes)
	assert.Contains(t, explainRes.Summary, "counter.gno")
	assert.Contains(t, explainRes.Summary, "1 static finding(s)")
	assert.Empty(t, explainRes.Findings)

	answer, err := client.Answer(ctx, sampleGnoSource, staticFindings, "Is Reset safe?")
	require.NoError(t, err)
	assert.NotEmpty(t, answer)
	assert.Contains(t, answer, "Is Reset safe?")
	assert.Contains(t, answer, "1 static finding(s)")

	assert.Equal(t, "connected", client.Health(ctx))

	unconfigured := NewClient("", "gemini-1.5-flash", 5*time.Second, false)
	assert.Equal(t, "unreachable", unconfigured.Health(ctx))
}

func TestPromptBuilders_ContainRequiredDelimiters(t *testing.T) {
	parsed, staticFindings := sampleParsedAndFindings()

	explainPrompt := BuildExplainPrompt(sampleGnoSource, "counter.gno", parsed, staticFindings)
	assert.Contains(t, explainPrompt, "<SOURCE_CODE>")
	assert.Contains(t, explainPrompt, "</SOURCE_CODE>")
	assert.Contains(t, explainPrompt, "<AST_FUNCTIONS>")
	assert.Contains(t, explainPrompt, "</AST_FUNCTIONS>")
	assert.Contains(t, explainPrompt, "<FINDINGS>")
	assert.Contains(t, explainPrompt, "</FINDINGS>")
	assert.Contains(t, explainPrompt, "Increment")

	answerPrompt := BuildAnswerPrompt(sampleGnoSource, staticFindings, "Who can call Reset?")
	assert.Contains(t, answerPrompt, "<SOURCE_CODE>")
	assert.Contains(t, answerPrompt, "<FINDINGS>")
	assert.Contains(t, answerPrompt, "Question:")
	assert.Contains(t, answerPrompt, "Who can call Reset?")
}
