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

// NestingLimits bounds recursive grammar clause expansion for a single generated item.
type NestingLimits struct {
	MaxDepth       int
	MaxNestedSlots int
}

// normalized returns a copy of l with negative bounds clamped to zero.
func (l NestingLimits) normalized() NestingLimits {
	if l.MaxDepth < 0 {
		l.MaxDepth = 0
	}
	if l.MaxNestedSlots < 0 {
		l.MaxNestedSlots = 0
	}
	return l
}

// NestingPolicy resolves per-level [NestingLimits] for quiz generation.
type NestingPolicy struct {
	Default NestingLimits
}

// ForLevel returns the [NestingLimits] that apply to the given JLPT level.
func (p NestingPolicy) ForLevel(_ string) NestingLimits {
	return p.Default.normalized()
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

const pcgStreamSalt uint64 = 0x9e3779b97f4a7c15

// NewPCG constructs a deterministic math/rand/v2 PCG generator seeded from seed.
func NewPCG(seed int64) *rand.Rand {
	u := uint64(seed)
	return rand.New(rand.NewPCG(u, u^pcgStreamSalt))
}

// Generate deterministically samples req.Count forms matching req from snap and recursively fills
// their slots within limits. It returns [ErrNoMatchingForms] when snap is nil or no forms match.
func Generate(snap *content.Snapshot, req Request, limits NestingLimits) ([]GeneratedItem, error) {
	if snap == nil {
		return nil, ErrNoMatchingForms
	}
	if req.Count <= 0 {
		return nil, fmt.Errorf("count must be positive, got %d", req.Count)
	}
	limits = limits.normalized()

	matching := filterForms(snap, req.Level, req.Topics, req.QuizTypes, limits)
	if len(matching) == 0 {
		return nil, ErrNoMatchingForms
	}

	rng := NewPCG(req.Seed)
	items := make([]GeneratedItem, 0, req.Count)
	for range req.Count {
		form := matching[rng.IntN(len(matching))]
		itemSeed := rng.Int64()
		filled, err := FillForm(snap, form, itemSeed, limits)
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

// FillForm deterministically fills a single grammar [content.Form] using itemSeed within limits.
func FillForm(snap *content.Snapshot, form *content.Form, itemSeed int64, limits NestingLimits) ([]FilledSlot, error) {
	if snap == nil {
		return nil, fmt.Errorf("snapshot must not be nil")
	}
	if form == nil {
		return nil, fmt.Errorf("form must not be nil")
	}
	limits = limits.normalized()
	rng := NewPCG(itemSeed)
	remaining := limits.MaxNestedSlots
	ancestors := appendAncestor(nil, form.TemplateID)
	return fillFormRecursive(snap, form, rng, 0, limits.MaxDepth, &remaining, 0, ancestors)
}

// filterForms returns all forms in snap matching level, topics, quizTypes, and fillable within limits.
func filterForms(snap *content.Snapshot, level string, topics, quizTypes []string, limits NestingLimits) []*content.Form {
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
		if !formCanFill(snap, form, limits) {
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
