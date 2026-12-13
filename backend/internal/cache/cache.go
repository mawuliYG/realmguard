package cache

import (
	"time"

	"github.com/hashicorp/golang-lru/v2/expirable"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
)

// Entry stores cached contract analysis artifacts keyed by analysis ID.
type Entry struct {
	SourceCode string
	Parsed     *parser.ParsedContract
	Response   models.AnalyzeResponse
}

// Cache wraps a thread-safe expirable LRU cache for analysis entries.
type Cache struct {
	lru *expirable.LRU[string, Entry]
}

// New creates a thread-safe expirable LRU cache with the given capacity and TTL.
func New(size int, ttl time.Duration) *Cache {
	return &Cache{
		lru: expirable.NewLRU[string, Entry](size, nil, ttl),
	}
}

// Put stores an analysis entry under id.
func (c *Cache) Put(id string, e Entry) {
	c.lru.Add(id, e)
}

// Get retrieves an analysis entry if present and not expired.
func (c *Cache) Get(id string) (Entry, bool) {
	return c.lru.Get(id)
}
