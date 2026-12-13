package cache

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
)

func TestCache_PutGetRoundtrip(t *testing.T) {
	c := New(10, time.Minute)
	entry := Entry{
		SourceCode: "package demo",
		Parsed:     &parser.ParsedContract{PackageName: "demo"},
		Response: models.AnalyzeResponse{
			ID:        "abc-123",
			RiskLevel: "LOW",
		},
	}

	c.Put("abc-123", entry)

	got, ok := c.Get("abc-123")
	require.True(t, ok)
	assert.Equal(t, entry.SourceCode, got.SourceCode)
	assert.Equal(t, "demo", got.Parsed.PackageName)
	assert.Equal(t, "abc-123", got.Response.ID)
}

func TestCache_TTLExpiry(t *testing.T) {
	c := New(10, 40*time.Millisecond)
	c.Put("temp-id", Entry{SourceCode: "package temp"})

	_, ok := c.Get("temp-id")
	require.True(t, ok)

	time.Sleep(80 * time.Millisecond)

	_, ok = c.Get("temp-id")
	assert.False(t, ok)
}
