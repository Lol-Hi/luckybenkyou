package content

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"sync/atomic"
	"time"
)

const defaultPollReloadTimeout = 30 * time.Second

// Manager holds the active immutable [Snapshot] behind an atomic pointer
// and coordinates periodic or on-demand reloads. Reads via [Manager.Current] are lock-free;
// reloads are serialized by an internal mutex.
type Manager struct {
	loader      SnapshotLoader
	logger      *slog.Logger
	snap        atomic.Pointer[Snapshot]
	mu          sync.Mutex
	now         func() time.Time
	lastChecked atomic.Pointer[time.Time]
}

// NewManager creates a [Manager] backed by loader. It falls back to slog.Default when logger is nil.
func NewManager(loader SnapshotLoader, logger *slog.Logger) *Manager {
	if logger == nil {
		logger = slog.Default()
	}
	return &Manager{
		loader: loader,
		logger: logger,
		now:    time.Now,
	}
}

// Current returns the currently active immutable Snapshot, or nil if none has been loaded yet.
func (m *Manager) Current() *Snapshot {
	return m.snap.Load()
}

func (m *Manager) setLastChecked(t time.Time) {
	m.lastChecked.Store(&t)
}

// isFresh reports whether a snapshot is loaded and was checked within interval.
func (m *Manager) isFresh(interval time.Duration) bool {
	if m.snap.Load() == nil || interval <= 0 {
		return false
	}
	last := m.lastChecked.Load()
	return last != nil && m.now().Sub(*last) < interval
}

// ReloadIfChanged checks the live dataset version and atomically swaps in a new [Snapshot]
// if the version changed. On any load or validation error, the previous [Snapshot] remains intact.
func (m *Manager) ReloadIfChanged(ctx context.Context) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	return m.reloadLocked(ctx)
}

// ReloadIfStale checks the live dataset version at most once per interval when a [Snapshot] is
// already loaded. If no snapshot is loaded yet, it always attempts to load.
func (m *Manager) ReloadIfStale(ctx context.Context, interval time.Duration) (bool, error) {
	if m.isFresh(interval) {
		return false, nil
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	if m.isFresh(interval) {
		return false, nil
	}

	return m.reloadLocked(ctx)
}

// reloadLocked checks the live version and swaps in a newly built snapshot when it differs.
// Callers must hold m.mu.
func (m *Manager) reloadLocked(ctx context.Context) (bool, error) {
	liveVersion, err := m.loader.LiveVersion(ctx)
	if err != nil {
		return false, fmt.Errorf("fetch live dataset version: %w", err)
	}

	if cur := m.snap.Load(); cur != nil && cur.DatasetVersion == liveVersion {
		m.setLastChecked(m.now())
		return false, nil
	}

	nextSnap, err := m.loader.LoadVersion(ctx, liveVersion)
	if err != nil {
		return false, fmt.Errorf("load dataset version %q: %w", liveVersion, err)
	}

	m.snap.Store(nextSnap)
	m.setLastChecked(m.now())
	m.logger.Info("loaded content snapshot",
		"dataset_version", nextSnap.DatasetVersion,
		"forms", len(nextSnap.Forms),
		"vocab", len(nextSnap.VocabByID),
	)
	return true, nil
}

// StartPolling launches a background goroutine that polls for dataset version changes
// every interval until ctx is canceled. The returned channel closes when polling stops.
// When interval <= 0, polling is disabled and an already-closed channel is returned.
func (m *Manager) StartPolling(ctx context.Context, interval time.Duration) <-chan struct{} {
	done := make(chan struct{})
	if interval <= 0 {
		close(done)
		return done
	}

	tickTimeout := min(interval, defaultPollReloadTimeout)
	go func() {
		defer close(done)
		ticker := time.NewTicker(interval)
		defer ticker.Stop()

		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				tickCtx, cancel := context.WithTimeout(ctx, tickTimeout)
				if _, err := m.ReloadIfChanged(tickCtx); err != nil {
					m.logger.Error("content snapshot reload failed", "error", err)
				}
				cancel()
			}
		}
	}()
	return done
}
