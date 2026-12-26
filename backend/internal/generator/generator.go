// Package generator deterministically samples and fills grammar forms from a content snapshot.
package generator

import (
	"errors"
	"fmt"
	"math/rand/v2"
	"slices"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
)

// ErrNoMatchingForms indicates no grammar forms in the snapshot matched the request filters.
var ErrNoMatchingForms = errors.New("no matching grammar forms")

// Request specifies the filters, item count, and deterministic seed for quiz generation.
type Request struct {
	Level     string
	Topics    []string
	QuizTypes []string
	Count     int
	Seed      int64
}

// FilledSlot holds the resolved surface, reading, furigana segments, and source metadata for one leaf slot.
type FilledSlot struct {
	Slot        content.Slot
	Depth       int
	Surface     string
	Reading     string
	Segments    []conjugation.Segment
	DictWord    string
	DictReading string
	ConjRole    string
	ConjClass   string
}

// GeneratedItem represents one deterministically generated, unblanked sentence item.
type GeneratedItem struct {
	Form  *content.Form
	Seed  int64
	Slots []FilledSlot
}

const (
	pcgStreamSalt         uint64 = 0x9e3779b97f4a7c15
	nestedFormChanceDenom        = 4
)

// NewPCG constructs a deterministic math/rand/v2 PCG generator seeded from seed.
func NewPCG(seed int64) *rand.Rand {
	u := uint64(seed)
	return rand.New(rand.NewPCG(u, u^pcgStreamSalt))
}

// Generate deterministically samples req.Count forms matching req from snap and recursively fills
// their slots up to maxDepth. It returns [ErrNoMatchingForms] when snap is nil or no forms match.
func Generate(snap *content.Snapshot, req Request, maxDepth int) ([]GeneratedItem, error) {
	if snap == nil {
		return nil, ErrNoMatchingForms
	}
	if req.Count <= 0 {
		return nil, fmt.Errorf("count must be positive, got %d", req.Count)
	}
	if maxDepth < 0 {
		maxDepth = 0
	}

	matching := filterForms(snap, req.Level, req.Topics, req.QuizTypes, maxDepth)
	if len(matching) == 0 {
		return nil, ErrNoMatchingForms
	}

	rng := NewPCG(req.Seed)
	items := make([]GeneratedItem, 0, req.Count)
	for range req.Count {
		form := matching[rng.IntN(len(matching))]
		itemSeed := rng.Int64()
		filled, err := FillForm(snap, form, itemSeed, maxDepth)
		if err != nil {
			return nil, fmt.Errorf("fill form %q: %w", form.ID, err)
		}
		items = append(items, GeneratedItem{
			Form:  form,
			Seed:  itemSeed,
			Slots: filled,
		})
	}
	return items, nil
}

// FillForm deterministically fills a single grammar [content.Form] using itemSeed, bounding nested form
// expansion at maxDepth.
func FillForm(snap *content.Snapshot, form *content.Form, itemSeed int64, maxDepth int) ([]FilledSlot, error) {
	if snap == nil {
		return nil, fmt.Errorf("snapshot must not be nil")
	}
	if form == nil {
		return nil, fmt.Errorf("form must not be nil")
	}
	rng := NewPCG(itemSeed)
	return fillFormRecursive(snap, form, rng, 0, maxDepth)
}

// fillFormRecursive expands every slot of form in order, recursing into nested forms up to maxDepth.
func fillFormRecursive(
	snap *content.Snapshot,
	form *content.Form,
	rng *rand.Rand,
	depth int,
	maxDepth int,
) ([]FilledSlot, error) {
	var out []FilledSlot
	for _, slot := range form.Slots {
		switch slot.Role {
		case content.RoleParticle:
			out = append(out, FilledSlot{
				Slot:     slot,
				Depth:    depth,
				Surface:  slot.Surface,
				Reading:  slot.Reading,
				Segments: []conjugation.Segment{{Text: slot.Surface}},
			})

		case content.RoleFixed:
			filled, err := fillFixedSlot(snap, slot, depth)
			if err != nil {
				return nil, err
			}
			out = append(out, filled)

		case content.RoleNoun, content.RoleVerb, content.RoleAdjective, content.RoleAdverb:
			filled, err := fillInflectableSlot(snap, slot, rng, depth, maxDepth)
			if err != nil {
				return nil, err
			}
			out = append(out, filled...)

		default:
			return nil, fmt.Errorf("unsupported slot role %q", slot.Role)
		}
	}
	return out, nil
}

// fillFixedSlot resolves a Fixed slot from its static surface or by conjugating its referenced lexeme.
func fillFixedSlot(snap *content.Snapshot, slot content.Slot, depth int) (FilledSlot, error) {
	if slot.LexemeID == "" && slot.LexemeInline == nil {
		return FilledSlot{
			Slot:     slot,
			Depth:    depth,
			Surface:  slot.Surface,
			Reading:  slot.Reading,
			Segments: conjugation.SplitFurigana(slot.Surface, slot.Reading),
		}, nil
	}
	word, reading, role, conjClass, err := resolveFixedLexeme(snap, slot)
	if err != nil {
		return FilledSlot{}, err
	}
	return conjugateToSlot(slot, depth, word, reading, role, conjClass)
}

// slotGrammarCandidates returns the nested candidate form IDs from slot's shared grammar pool.
func slotGrammarCandidates(snap *content.Snapshot, slot content.Slot) []string {
	if slot.GrammarPoolID == "" {
		return nil
	}
	gp := snap.GrammarPools[slot.GrammarPoolID]
	if gp == nil {
		return nil
	}
	return gp.FormIDs
}

// fillInflectableSlot fills an inflectable slot either by expanding a nested grammar candidate (with
// probability 1/nestedFormChanceDenom when depth < maxDepth) or by conjugating a sampled pool vocab item.
func fillInflectableSlot(
	snap *content.Snapshot,
	slot content.Slot,
	rng *rand.Rand,
	depth int,
	maxDepth int,
) ([]FilledSlot, error) {
	vpool := snap.VocabPools[slot.VocabPoolID]
	hasPool := vpool != nil && len(vpool.VocabIDs) > 0
	usableCands := usableCandidates(snap, slotGrammarCandidates(snap, slot), depth+1, maxDepth)

	if depth < maxDepth && len(usableCands) > 0 && (!hasPool || rng.IntN(nestedFormChanceDenom) == 0) {
		candForm := usableCands[rng.IntN(len(usableCands))]
		nested, err := fillFormRecursive(snap, candForm, rng, depth+1, maxDepth)
		if err != nil {
			return nil, fmt.Errorf("fill nested form %q for slot %q: %w", candForm.ID, slot.SlotID, err)
		}
		return nested, nil
	}
	if !hasPool {
		return nil, fmt.Errorf("slot %q has no fillable vocab pool or grammar candidates at depth %d", slot.SlotID, depth)
	}
	vid := vpool.VocabIDs[rng.IntN(len(vpool.VocabIDs))]
	v, ok := snap.VocabByID[vid]
	if !ok {
		return nil, fmt.Errorf("missing vocab %q in vocab_pool %q", vid, slot.VocabPoolID)
	}
	filled, err := conjugateToSlot(slot, depth, v.Word, v.Reading, v.Role, v.ConjClass)
	if err != nil {
		return nil, fmt.Errorf("vocab %q: %w", v.ID, err)
	}
	return []FilledSlot{filled}, nil
}

// conjugateToSlot conjugates a dictionary lexeme into slot's target bundle and packages the resulting [FilledSlot].
func conjugateToSlot(slot content.Slot, depth int, word, reading, role, conjClass string) (FilledSlot, error) {
	res, err := conjugation.Conjugate(word, reading, role, conjClass, slot.Bundle)
	if err != nil {
		return FilledSlot{}, fmt.Errorf("conjugate slot %q: %w", slot.SlotID, err)
	}
	return FilledSlot{
		Slot:        slot,
		Depth:       depth,
		Surface:     res.Surface,
		Reading:     res.Reading,
		Segments:    res.Segments,
		DictWord:    word,
		DictReading: reading,
		ConjRole:    role,
		ConjClass:   conjClass,
	}, nil
}

// resolveFixedLexeme extracts the dictionary word, reading, role, and class for a Fixed slot's lexeme.
func resolveFixedLexeme(snap *content.Snapshot, slot content.Slot) (word, reading, role, conjClass string, err error) {
	if slot.LexemeID != "" {
		v, ok := snap.VocabByID[slot.LexemeID]
		if !ok {
			return "", "", "", "", fmt.Errorf("missing fixed vocab %q", slot.LexemeID)
		}
		return v.Word, v.Reading, v.Role, v.ConjClass, nil
	}
	if slot.LexemeInline != nil {
		return slot.LexemeInline.Word, slot.LexemeInline.Reading, slot.LexemeInline.Role, slot.LexemeInline.ConjClass, nil
	}
	return "", "", "", "", fmt.Errorf("fixed slot %q missing lexeme", slot.SlotID)
}

// filterForms returns all forms in snap matching level, topics, quizTypes, and fillable within maxDepth.
func filterForms(snap *content.Snapshot, level string, topics, quizTypes []string, maxDepth int) []*content.Form {
	candidates := snap.FormsByLevel[level]
	if len(candidates) == 0 {
		return nil
	}

	var matched []*content.Form
	for _, form := range candidates {
		if len(topics) > 0 && !intersects(form.Topics, topics) {
			continue
		}
		if !formHasQuizzableSlot(form, quizTypes) {
			continue
		}
		if !formCanFill(snap, form, 0, maxDepth) {
			continue
		}
		matched = append(matched, form)
	}
	return matched
}

func intersects(a, b []string) bool {
	for _, item := range a {
		if slices.Contains(b, item) {
			return true
		}
	}
	return false
}

// formHasQuizzableSlot reports whether form contains at least one slot matching quizTypes.
func formHasQuizzableSlot(form *content.Form, quizTypes []string) bool {
	for _, slot := range form.Slots {
		if len(slot.QuizTypes) == 0 {
			continue
		}
		if len(quizTypes) == 0 || intersects(slot.QuizTypes, quizTypes) {
			return true
		}
	}
	return false
}

// usableCandidates filters candIDs to forms present in snap that can be filled at nextDepth <= maxDepth.
func usableCandidates(snap *content.Snapshot, candIDs []string, nextDepth, maxDepth int) []*content.Form {
	if nextDepth > maxDepth || len(candIDs) == 0 {
		return nil
	}
	var out []*content.Form
	for _, id := range candIDs {
		cf := snap.FormsByID[id]
		if cf != nil && formCanFill(snap, cf, nextDepth, maxDepth) {
			out = append(out, cf)
		}
	}
	return out
}

// formCanFill reports whether every inflectable slot in form has a non-empty pool or a fillable nested candidate.
func formCanFill(snap *content.Snapshot, form *content.Form, depth, maxDepth int) bool {
	for _, slot := range form.Slots {
		switch slot.Role {
		case content.RoleNoun, content.RoleVerb, content.RoleAdjective, content.RoleAdverb:
			vpool := snap.VocabPools[slot.VocabPoolID]
			hasPool := vpool != nil && len(vpool.VocabIDs) > 0
			if hasPool {
				continue
			}
			if depth < maxDepth && len(usableCandidates(snap, slotGrammarCandidates(snap, slot), depth+1, maxDepth)) > 0 {
				continue
			}
			return false
		}
	}
	return true
}
