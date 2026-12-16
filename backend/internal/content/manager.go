package content

import (
	"context"
	"log/slog"
	"sync"
	"sync/atomic"
	"time"
)

// Manager holds the active immutable Snapshot behind an atomic pointer
// and coordinates periodic or on-demand reloads.
type Manager struct {
	loader SnapshotLoader
	logger *slog.Logger
	snap   atomic.Pointer[Snapshot]
	mu     sync.Mutex
}

// NewManager creates a Manager backed by loader.
func NewManager(loader SnapshotLoader, logger *slog.Logger) *Manager {
	if logger == nil {
		logger = slog.Default()
	}
	return &Manager{
		loader: loader,
		logger: logger,
	}
}

// Current returns the currently active immutable Snapshot, or nil if none has been loaded yet.
func (m *Manager) Current() *Snapshot {
	return m.snap.Load()
}

// ReloadIfChanged checks the live dataset version and atomically swaps in a new Snapshot
// if the version changed. On any load or validation error, the previous Snapshot remains intact.
func (m *Manager) ReloadIfChanged(ctx context.Context) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	liveVersion, err := m.loader.LiveVersion(ctx)
	if err != nil {
		return false, err
	}

	if cur := m.snap.Load(); cur != nil && cur.DatasetVersion == liveVersion {
		return false, nil
	}

	nextSnap, err := m.loader.LoadVersion(ctx, liveVersion)
	if err != nil {
		return false, err
	}

	m.snap.Store(nextSnap)
	m.logger.Info("loaded content snapshot",
		"dataset_version", nextSnap.DatasetVersion,
		"forms", len(nextSnap.Forms),
		"vocab", len(nextSnap.VocabByID),
	)
	return true, nil
}

// StartPolling launches a background goroutine that polls for dataset version changes
// every interval until ctx is canceled. The returned channel closes when polling stops.
func (m *Manager) StartPolling(ctx context.Context, interval time.Duration) <-chan struct{} {
	done := make(chan struct{})
	go func() {
		defer close(done)
		ticker := time.NewTicker(interval)
		defer ticker.Stop()

		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if _, err := m.ReloadIfChanged(ctx); err != nil {
					m.logger.Error("content snapshot reload failed", "error", err)
				}
			}
		}
	}()
	return done
}
