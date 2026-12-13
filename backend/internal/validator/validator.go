package validator

import (
	"fmt"
	"net/http"
	"strings"
)

// ValidationError represents an input validation failure mapped to an HTTP status code.
type ValidationError struct {
	Code    int
	Message string
}

func (e *ValidationError) Error() string {
	return e.Message
}

// ValidateAnalyzeInput enforces non-empty source/filename and byte/line limits.
func ValidateAnalyzeInput(filename, source string, maxBytes, maxLines int) error {
	if strings.TrimSpace(filename) == "" {
		return &ValidationError{Code: http.StatusBadRequest, Message: "filename is required"}
	}
	if strings.TrimSpace(source) == "" {
		return &ValidationError{Code: http.StatusBadRequest, Message: "sourceCode must not be empty"}
	}
	if len(source) > maxBytes {
		return &ValidationError{
			Code:    http.StatusRequestEntityTooLarge,
			Message: fmt.Sprintf("sourceCode exceeds maximum allowed size of %d bytes", maxBytes),
		}
	}
	lines := countLines(source)
	if lines > maxLines {
		return &ValidationError{
			Code:    http.StatusRequestEntityTooLarge,
			Message: fmt.Sprintf("sourceCode exceeds maximum allowed line count of %d lines", maxLines),
		}
	}
	return nil
}

func countLines(s string) int {
	if s == "" {
		return 0
	}
	return strings.Count(s, "\n") + 1
}
