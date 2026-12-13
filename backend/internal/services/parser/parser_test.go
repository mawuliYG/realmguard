package parser

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func readSample(t *testing.T, name string) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("..", "..", "..", "samples", name))
	require.NoError(t, err)
	return string(b)
}

func TestParse_VaultSample(t *testing.T) {
	src := readSample(t, "vault.gno")

	parsed, err := Parse(src)
	require.NoError(t, err)
	assert.Equal(t, "vault", parsed.PackageName)
	assert.Contains(t, parsed.Imports, "std")
	require.GreaterOrEqual(t, len(parsed.Functions), 3)

	var setOwner *FunctionAST
	for i := range parsed.Functions {
		if parsed.Functions[i].Name == "SetOwner" {
			setOwner = &parsed.Functions[i]
			break
		}
	}
	require.NotNil(t, setOwner)
	assert.True(t, setOwner.IsExported)
	assert.Equal(t, 14, setOwner.Line)
	assert.Contains(t, setOwner.Mutates, "owner")
}

func TestParse_MalformedSample(t *testing.T) {
	src := readSample(t, "malformed.gno")

	parsed, err := Parse(src)
	assert.Nil(t, parsed)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "line")
}

func TestParse_EmptySource(t *testing.T) {
	parsed, err := Parse("")
	assert.Nil(t, parsed)
	require.Error(t, err)
}

func TestParse_ExportedFlags(t *testing.T) {
	src := `package multi

var state int

func init() {
	state = 1
}

func helper(v int) int {
	return v + 1
}

func PublicUpdate(v int) {
	state = helper(v)
}
`
	parsed, err := Parse(src)
	require.NoError(t, err)
	require.Len(t, parsed.Functions, 3)

	byName := make(map[string]FunctionAST, len(parsed.Functions))
	for _, f := range parsed.Functions {
		byName[f.Name] = f
	}

	assert.False(t, byName["init"].IsExported)
	assert.False(t, byName["helper"].IsExported)
	assert.True(t, byName["PublicUpdate"].IsExported)
	assert.Contains(t, byName["PublicUpdate"].Mutates, "state")
	assert.Contains(t, byName["PublicUpdate"].Calls, "helper")
}
