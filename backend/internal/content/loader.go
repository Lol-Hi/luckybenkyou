package content

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

// SnapshotLoader reads dataset versions and full snapshots from backing storage.
type SnapshotLoader interface {
	LiveVersion(ctx context.Context) (string, error)
	LoadVersion(ctx context.Context, version string) (*Snapshot, error)
}

// PostgresLoader loads consistent read-only dataset snapshots from Supabase Postgres.
type PostgresLoader struct {
	pool   *pgxpool.Pool
	dbRole string
}

// NewPostgresLoader creates a [PostgresLoader] that optionally assumes dbRole via SET LOCAL ROLE.
func NewPostgresLoader(pool *pgxpool.Pool, dbRole string) *PostgresLoader {
	return &PostgresLoader{
		pool:   pool,
		dbRole: dbRole,
	}
}

// beginReadOnlyTx starts a repeatable-read read-only transaction and applies SET LOCAL ROLE when configured.
func (l *PostgresLoader) beginReadOnlyTx(ctx context.Context) (pgx.Tx, error) {
	tx, err := l.pool.BeginTx(ctx, pgx.TxOptions{
		IsoLevel:   pgx.RepeatableRead,
		AccessMode: pgx.ReadOnly,
	})
	if err != nil {
		return nil, fmt.Errorf("begin read-only tx: %w", err)
	}
	if l.dbRole != "" {
		if _, err := tx.Exec(ctx, "SET LOCAL ROLE "+pgx.Identifier{l.dbRole}.Sanitize()); err != nil {
			_ = tx.Rollback(ctx)
			return nil, fmt.Errorf("set local role %q: %w", l.dbRole, err)
		}
	}
	return tx, nil
}

// LiveVersion queries the current live dataset_version ID inside a read-only transaction.
// It returns [ErrNoLiveDataset] when no version has status 'live'.
func (l *PostgresLoader) LiveVersion(ctx context.Context) (string, error) {
	tx, err := l.beginReadOnlyTx(ctx)
	if err != nil {
		return "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	ver, err := store.New(tx).GetLiveDatasetVersion(ctx)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", ErrNoLiveDataset
		}
		return "", fmt.Errorf("get live dataset version: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return "", fmt.Errorf("commit live version tx: %w", err)
	}
	return ver.ID, nil
}

// LoadVersion loads and validates all content tables for version inside a repeatable-read read-only transaction.
// It returns [ErrNoLiveDataset] if no live version exists or an error if the live version changed mid-load.
func (l *PostgresLoader) LoadVersion(ctx context.Context, version string) (*Snapshot, error) {
	tx, err := l.beginReadOnlyTx(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin read-only tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := store.New(tx)
	ver, err := q.GetLiveDatasetVersion(ctx)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNoLiveDataset
		}
		return nil, fmt.Errorf("get live dataset version: %w", err)
	}
	if ver.ID != version {
		return nil, fmt.Errorf("live version changed from %q to %q during load", version, ver.ID)
	}

	vocab, err := q.ListVocabByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list vocab: %w", err)
	}
	templates, err := q.ListGrammarTemplatesByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list templates: %w", err)
	}
	forms, err := q.ListGrammarFormsByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list forms: %w", err)
	}
	vocabPools, err := q.ListVocabCandidatePoolsByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list vocab pools: %w", err)
	}
	vocabPoolMembers, err := q.ListVocabPoolMembersByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list vocab pool members: %w", err)
	}
	slots, err := q.ListGrammarSlotsByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list slots: %w", err)
	}
	grammarPools, err := q.ListGrammarCandidatePoolsByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list grammar pools: %w", err)
	}
	grammarPoolMembers, err := q.ListGrammarPoolMembersByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list grammar pool members: %w", err)
	}
	slotCollocationPools, err := q.ListSlotCollocationPoolsByVersion(ctx, version)
	if err != nil {
		return nil, fmt.Errorf("list slot collocation pools: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit load version %q tx: %w", version, err)
	}

	return BuildSnapshot(RawData{
		Version:              ver,
		Vocab:                vocab,
		Templates:            templates,
		Forms:                forms,
		VocabPools:           vocabPools,
		VocabPoolMembers:     vocabPoolMembers,
		GrammarPools:         grammarPools,
		GrammarPoolMembers:   grammarPoolMembers,
		Slots:                slots,
		SlotCollocationPools: slotCollocationPools,
	})
}
