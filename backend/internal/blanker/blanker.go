package blanker

import (
	"fmt"
	"math/rand/v2"
	"slices"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/generator"
)

const (
	// ModeMultipleChoice generates up to 4 shuffled choices per blank.
	ModeMultipleChoice = "multiple_choice"
	// ModeTyped omits multiple-choice options for free-text typing practice.
	ModeTyped = "typed"

	blankID           = "b1"
	blankPlaceholder  = "____"
	maxMultipleChoice = 4
)

// Segment represents a display segment in a blanked quiz sentence.
type Segment struct {
	Text    string
	Ruby    string
	BlankID string
}

// Choice represents a single multiple-choice option.
type Choice struct {
	Surface string
	Reading string
}

// BlankHint provides dictionary and target-form context for form blanks.
type BlankHint struct {
	DictionaryForm    string
	DictionaryReading string
	TargetLabel       string
}

// BlankSpec represents a single blanked slot in a quiz item.
type BlankSpec struct {
	ID         string
	Type       string
	Answer     string
	AnswerKana string
	Choices    []Choice
	Hint       *BlankHint
}

// BlankedItem holds the blanked sentence segments and its single blank metadata.
type BlankedItem struct {
	FormID   string
	Seed     int64
	Segments []Segment
	Blanks   []BlankSpec
}

type blankCandidate struct {
	slotIdx  int
	quizType string
}

// Blank selects one quizzable slot from item matching quizTypes, replaces its segments
// with a single blank ("b1"), and populates answer, hint, and (for multiple_choice) choices.
func Blank(snap *content.Snapshot, item generator.GeneratedItem, quizTypes []string, mode string) (BlankedItem, error) {
	if item.Form == nil {
		return BlankedItem{}, fmt.Errorf("generated item missing form")
	}
	if mode == "" {
		mode = ModeMultipleChoice
	}
	if mode != ModeMultipleChoice && mode != ModeTyped {
		return BlankedItem{}, fmt.Errorf("unsupported quiz mode %q", mode)
	}

	candidates := collectCandidates(item.Slots, quizTypes)
	if len(candidates) == 0 {
		return BlankedItem{}, fmt.Errorf("form %q has no quizzable slot matching %v", item.Form.ID, quizTypes)
	}

	rng := generator.NewPCG(item.Seed ^ 0x517cc1b727220a95)
	chosen := candidates[rng.IntN(len(candidates))]
	slot := item.Slots[chosen.slotIdx]

	segments := buildSegments(item.Slots, chosen.slotIdx)
	blank := BlankSpec{
		ID:         blankID,
		Type:       chosen.quizType,
		Answer:     slot.Surface,
		AnswerKana: slot.Reading,
	}

	if chosen.quizType == "form" {
		if slot.DictWord == "" || !slot.Slot.HasBundle {
			return BlankedItem{}, fmt.Errorf("form blank on slot %q missing dictionary lexeme or bundle", slot.Slot.SlotID)
		}
		blank.Hint = &BlankHint{
			DictionaryForm:    slot.DictWord,
			DictionaryReading: slot.DictReading,
			TargetLabel:       conjugation.HintLabel(slot.ConjRole, slot.Slot.Bundle, slot.Slot.Alias),
		}
	}

	if mode == ModeMultipleChoice {
		var choices []Choice
		switch chosen.quizType {
		case "particle":
			choices = buildParticleChoices(snap, slot, rng)
		case "form":
			choices = buildFormChoices(slot, rng)
		default:
			return BlankedItem{}, fmt.Errorf("unsupported quiz type %q", chosen.quizType)
		}
		blank.Choices = choices
	}

	return BlankedItem{
		FormID:   item.Form.ID,
		Seed:     item.Seed,
		Segments: segments,
		Blanks:   []BlankSpec{blank},
	}, nil
}

func collectCandidates(slots []generator.FilledSlot, quizTypes []string) []blankCandidate {
	var out []blankCandidate
	for idx, s := range slots {
		for _, qt := range s.Slot.QuizTypes {
			if len(quizTypes) == 0 || slices.Contains(quizTypes, qt) {
				out = append(out, blankCandidate{slotIdx: idx, quizType: qt})
			}
		}
	}
	return out
}

func buildSegments(slots []generator.FilledSlot, blankIdx int) []Segment {
	var out []Segment
	for i, s := range slots {
		if i == blankIdx {
			out = append(out, Segment{
				Text:    blankPlaceholder,
				BlankID: blankID,
			})
			continue
		}
		for _, seg := range s.Segments {
			if seg.Text == "" {
				continue
			}
			if seg.Ruby == "" && len(out) > 0 && out[len(out)-1].Ruby == "" && out[len(out)-1].BlankID == "" {
				out[len(out)-1].Text += seg.Text
				continue
			}
			out = append(out, Segment{
				Text: seg.Text,
				Ruby: seg.Ruby,
			})
		}
	}
	return out
}

func buildParticleChoices(snap *content.Snapshot, slot generator.FilledSlot, rng *rand.Rand) []Choice {
	correct := Choice{
		Surface: slot.Surface,
		Reading: slot.Reading,
	}

	excluded := make(map[string]struct{}, 1+len(slot.Slot.ExcludedDistractors))
	excluded[slot.Surface] = struct{}{}
	for _, ex := range slot.Slot.ExcludedDistractors {
		excluded[ex] = struct{}{}
	}

	var pool []Choice
	if snap != nil {
		for _, p := range snap.Particles {
			if _, skip := excluded[p.Surface]; skip {
				continue
			}
			excluded[p.Surface] = struct{}{}
			pool = append(pool, Choice{
				Surface: p.Surface,
				Reading: p.Reading,
			})
		}
	}

	rng.Shuffle(len(pool), func(i, j int) { pool[i], pool[j] = pool[j], pool[i] })
	if len(pool) > maxMultipleChoice-1 {
		pool = pool[:maxMultipleChoice-1]
	}

	choices := make([]Choice, 0, 1+len(pool))
	choices = append(choices, correct)
	choices = append(choices, pool...)
	rng.Shuffle(len(choices), func(i, j int) { choices[i], choices[j] = choices[j], choices[i] })
	return choices
}

func buildFormChoices(slot generator.FilledSlot, rng *rand.Rand) []Choice {
	correct := Choice{
		Surface: slot.Surface,
		Reading: slot.Reading,
	}

	seen := map[string]struct{}{
		slot.Surface: {},
	}

	bundles := candidateBundlesForRole(slot.ConjRole)
	rng.Shuffle(len(bundles), func(i, j int) { bundles[i], bundles[j] = bundles[j], bundles[i] })

	var distractors []Choice
	for _, b := range bundles {
		if !conjugation.Supports(slot.ConjRole, slot.ConjClass, b) {
			continue
		}
		res, err := conjugation.Conjugate(slot.DictWord, slot.DictReading, slot.ConjRole, slot.ConjClass, b)
		if err != nil {
			continue
		}
		if _, exists := seen[res.Surface]; exists {
			continue
		}
		seen[res.Surface] = struct{}{}
		distractors = append(distractors, Choice{
			Surface: res.Surface,
			Reading: res.Reading,
		})
		if len(distractors) == maxMultipleChoice-1 {
			break
		}
	}

	choices := make([]Choice, 0, 1+len(distractors))
	choices = append(choices, correct)
	choices = append(choices, distractors...)
	rng.Shuffle(len(choices), func(i, j int) { choices[i], choices[j] = choices[j], choices[i] })
	return choices
}

func candidateBundlesForRole(role string) []conjugation.Bundle {
	tenses := []string{"nonpast", "past"}
	polarities := []string{"aff", "neg"}
	politenesses := []string{"plain", "polite"}

	var out []conjugation.Bundle
	switch role {
	case "Verb":
		for _, t := range tenses {
			for _, pol := range polarities {
				for _, polite := range politenesses {
					out = append(out, conjugation.Bundle{
						Shape:      "predicative",
						Tense:      t,
						Polarity:   pol,
						Politeness: polite,
						Voice:      "active",
					})
				}
			}
		}
		for _, t := range tenses {
			for _, pol := range polarities {
				out = append(out, conjugation.Bundle{
					Shape:    "attributive",
					Tense:    t,
					Polarity: pol,
					Voice:    "active",
				})
			}
		}
		for _, pol := range polarities {
			out = append(out, conjugation.Bundle{
				Shape:    "te",
				Polarity: pol,
				Voice:    "active",
			})
		}

	case "Adjective":
		for _, t := range tenses {
			for _, pol := range polarities {
				for _, polite := range politenesses {
					out = append(out, conjugation.Bundle{
						Shape:      "predicative",
						Tense:      t,
						Polarity:   pol,
						Politeness: polite,
					})
				}
			}
		}
		for _, t := range tenses {
			for _, pol := range polarities {
				out = append(out, conjugation.Bundle{
					Shape:    "attributive",
					Tense:    t,
					Polarity: pol,
				})
			}
		}
		for _, pol := range polarities {
			out = append(out, conjugation.Bundle{
				Shape:    "te",
				Polarity: pol,
			})
		}

	case "Noun":
		out = append(out, conjugation.Bundle{Shape: "bare"})
		for _, t := range tenses {
			for _, pol := range polarities {
				for _, polite := range politenesses {
					out = append(out, conjugation.Bundle{
						Shape:      "predicative",
						Tense:      t,
						Polarity:   pol,
						Politeness: polite,
					})
				}
			}
		}
		for _, pol := range polarities {
			out = append(out, conjugation.Bundle{
				Shape:    "te",
				Polarity: pol,
			})
		}

	case "Adverb":
		out = append(out, conjugation.Bundle{Shape: "bare"})
	}
	return out
}
