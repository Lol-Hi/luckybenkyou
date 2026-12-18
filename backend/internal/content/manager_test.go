package content

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"
)

type fakeSnapshotLoader struct {
	liveVersion string
	liveErr     error
	loadErr     error
	liveCalls   atomic.Int32
	loadCalls   atomic.Int32
}

func (f *fakeSnapshotLoader) LiveVersion(context.Context) (string, error) {
	f.liveCalls.Add(1)
	if f.liveErr != nil {
		return "", f.liveErr
	}
	return f.liveVersion, nil
}

func (f *fakeSnapshotLoader) LoadVersion(_ context.Context, version string) (*Snapshot, error) {
	f.loadCalls.Add(1)
	if f.loadErr != nil {
		return nil, f.loadErr
	}
	return &Snapshot{DatasetVersion: version}, nil
}

func TestReloadIfStaleTTLAndVersionSwap(t *testing.T) {
	loader := &fakeSnapshotLoader{liveVersion: "v1"}
	mgr := NewManager(loader, nil)

	now := time.Unix(1700000000, 0)
	mgr.now = func() time.Time { return now }

	ctx := context.Background()
	interval := 30 * time.Second

	// Initial call loads v1.
	reloaded, err := mgr.ReloadIfStale(ctx, interval)
	if err != nil {
		t.Fatalf("initial ReloadIfStale error = %v", err)
	}
	if !reloaded {
		t.Fatalf("initial ReloadIfStale reloaded = false, want true")
	}
	if got := mgr.Current().DatasetVersion; got != "v1" {
		t.Fatalf("DatasetVersion = %q, want v1", got)
	}
	if loader.liveCalls.Load() != 1 || loader.loadCalls.Load() != 1 {
		t.Fatalf("calls = (%d, %d), want (1, 1)", loader.liveCalls.Load(), loader.loadCalls.Load())
	}

	// Within TTL: zero DB calls.
	now = now.Add(15 * time.Second)
	reloaded, err = mgr.ReloadIfStale(ctx, interval)
	if err != nil {
		t.Fatalf("warm ReloadIfStale error = %v", err)
	}
	if reloaded {
		t.Fatalf("warm ReloadIfStale reloaded = true, want false")
	}
	if loader.liveCalls.Load() != 1 || loader.loadCalls.Load() != 1 {
		t.Fatalf("calls after warm hit = (%d, %d), want (1, 1)", loader.liveCalls.Load(), loader.loadCalls.Load())
	}

	// Past TTL with same version: checks LiveVersion once, skips LoadVersion.
	now = now.Add(20 * time.Second)
	reloaded, err = mgr.ReloadIfStale(ctx, interval)
	if err != nil {
		t.Fatalf("unchanged ReloadIfStale error = %v", err)
	}
	if reloaded {
		t.Fatalf("unchanged ReloadIfStale reloaded = true, want false")
	}
	if loader.liveCalls.Load() != 2 || loader.loadCalls.Load() != 1 {
		t.Fatalf("calls after unchanged check = (%d, %d), want (2, 1)", loader.liveCalls.Load(), loader.loadCalls.Load())
	}

	// Past TTL with new version: loads and swaps v2.
	loader.liveVersion = "v2"
	now = now.Add(30 * time.Second)
	reloaded, err = mgr.ReloadIfStale(ctx, interval)
	if err != nil {
		t.Fatalf("swap ReloadIfStale error = %v", err)
	}
	if !reloaded {
		t.Fatalf("swap ReloadIfStale reloaded = false, want true")
	}
	if got := mgr.Current().DatasetVersion; got != "v2" {
		t.Fatalf("DatasetVersion = %q, want v2", got)
	}
	if loader.liveCalls.Load() != 3 || loader.loadCalls.Load() != 2 {
		t.Fatalf("calls after swap = (%d, %d), want (3, 2)", loader.liveCalls.Load(), loader.loadCalls.Load())
	}
}

func TestReloadIfStaleKeepsSnapshotOnErrorAndRetriesWhenNil(t *testing.T) {
	loader := &fakeSnapshotLoader{liveVersion: "v1", loadErr: errors.New("db down")}
	mgr := NewManager(loader, nil)

	now := time.Unix(1700000000, 0)
	mgr.now = func() time.Time { return now }

	ctx := context.Background()
	interval := 30 * time.Second

	// Initial failure leaves snapshot nil.
	if _, err := mgr.ReloadIfStale(ctx, interval); err == nil {
		t.Fatal("expected error when initial load fails")
	}
	if mgr.Current() != nil {
		t.Fatal("expected nil snapshot after initial failure")
	}

	// Even without advancing clock, nil snapshot retries immediately.
	loader.loadErr = nil
	reloaded, err := mgr.ReloadIfStale(ctx, interval)
	if err != nil || !reloaded {
		t.Fatalf("retry ReloadIfStale = (%v, %v), want (true, nil)", reloaded, err)
	}
	if mgr.Current().DatasetVersion != "v1" {
		t.Fatalf("DatasetVersion = %q, want v1", mgr.Current().DatasetVersion)
	}

	// Error on later refresh preserves v1.
	now = now.Add(35 * time.Second)
	loader.liveVersion = "v2"
	loader.loadErr = errors.New("transient error")
	if _, err := mgr.ReloadIfStale(ctx, interval); err == nil {
		t.Fatal("expected error on failed refresh")
	}
	if mgr.Current().DatasetVersion != "v1" {
		t.Fatalf("DatasetVersion after failed refresh = %q, want v1", mgr.Current().DatasetVersion)
	}
}

func TestStartPollingNonPositiveIntervalReturnsClosedChannel(t *testing.T) {
	loader := &fakeSnapshotLoader{liveVersion: "v1"}
	mgr := NewManager(loader, nil)

	for _, interval := range []time.Duration{0, -time.Second} {
		done := mgr.StartPolling(context.Background(), interval)
		select {
		case <-done:
		case <-time.After(100 * time.Millisecond):
			t.Fatalf("StartPolling(%v) did not return an already-closed channel", interval)
		}
	}
}
