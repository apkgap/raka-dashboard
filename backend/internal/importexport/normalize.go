package importexport

import "strings"

// normalizeKey makes brand, model, and color comparisons case-insensitive and
// whitespace-insensitive while preserving every other character. It is used
// for exact equality only, never for fuzzy matching.
func normalizeKey(value string) string {
	return strings.Join(strings.Fields(strings.ToLower(strings.TrimSpace(value))), " ")
}
