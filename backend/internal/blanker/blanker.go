// Package blanker turns generated sentences into quiz items with a single blanked slot and distractors.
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

	// QuizTypeParticle blanks a particle slot.
	QuizTypeParticle = "particle"
	// QuizTypeForm blanks an inflected form slot.
	QuizTypeForm = "form"

	blankID           = "b1"
	blankPlaceholder  = "____"
	maxMultipleChoice = 4
	blankerSeedSalt   = int64(0x517cc1b727220a95)
)

// RubySegment represents a display run of text with an optional furigana reading.
type RubySegment struct {
	Text string
	Ruby string
}

// Segment represents a display segment in a blanked quiz sentence.
type Segment struct {
	Text    string
	Ruby    string
	BlankID string
}

// Choice represents a single multiple-choice option.
type Choice struct {
	Surface  string
	Reading  string
	Segments []RubySegment
}

// BlankHint provides dictionary and target-form context for form blanks.
type BlankHint struct {
	DictionaryForm     string
	DictionaryReading  string
	DictionarySegments []RubySegment
	TargetLabel        string
}

// BlankSpec represents a single blanked slot in a [BlankedItem], including answer, optional hint, and choices.
type BlankSpec struct {
	ID             string
	Type           string
	Answer         string
	AnswerKana     string
	AnswerSegments []RubySegment
	Choices        []Choice
	Hint           *BlankHint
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

// Blank deterministically selects one quizzable slot from item matching quizTypes,
// replaces its segments with a single blank ("b1"), and populates answer, hint, and choices.
// When mode is empty it defaults to [ModeMultipleChoice].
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

	rng := generator.NewPCG(item.Seed ^ blankerSeedSalt)
	chosen := candidates[rng.IntN(len(candidates))]
	slot := item.Slots[chosen.slotIdx]

	segments := buildSegments(item.Slots, chosen.slotIdx)
	blank := BlankSpec{
		ID:             blankID,
		Type:           chosen.quizType,
		Answer:         slot.Surface,
		AnswerKana:     slot.Reading,
		AnswerSegments: slotRubySegments(slot),
	}

	if chosen.quizType == QuizTypeForm {
		if slot.DictWord == "" || !slot.Slot.HasBundle {
			return BlankedItem{}, fmt.Errorf("form blank on slot %q missing dictionary lexeme or bundle", slot.Slot.SlotID)
		}
		blank.Hint = &BlankHint{
			DictionaryForm:     slot.DictWord,
			DictionaryReading:  slot.DictReading,
			DictionarySegments: toRubySegments(conjugation.SplitFurigana(slot.DictWord, slot.DictReading)),
			TargetLabel:        conjugation.HintLabel(slot.ConjRole, slot.Slot.Bundle, slot.Slot.Alias),
		}
	}

	if mode == ModeMultipleChoice {
		var choices []Choice
		switch chosen.quizType {
		case QuizTypeParticle:
			choices = buildParticleChoices(snap, slot, rng)
		case QuizTypeForm:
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

// collectCandidates gathers all (slot index, quizType) pairs from slots permitted by quizTypes.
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

// buildSegments renders slots into display segments, substituting blankIdx with the blank placeholder
// and merging adjacent plain-text segments without ruby annotations.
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

// buildParticleChoices builds up to maxMultipleChoice shuffled particle options from snap,
// excluding the correct answer and any slot-level excluded distractors.
func buildParticleChoices(snap *content.Snapshot, slot generator.FilledSlot, rng *rand.Rand) []Choice {
	correct := Choice{
		Surface:  slot.Surface,
		Reading:  slot.Reading,
		Segments: slotRubySegments(slot),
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
				Surface:  p.Surface,
				Reading:  p.Reading,
				Segments: toRubySegments(conjugation.SplitFurigana(p.Surface, p.Reading)),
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

// buildFormChoices builds up to maxMultipleChoice shuffled inflected options by conjugating
// the blanked lexeme across distinct candidate bundles for its role and class.
func buildFormChoices(slot generator.FilledSlot, rng *rand.Rand) []Choice {
	correct := Choice{
		Surface:  slot.Surface,
		Reading:  slot.Reading,
		Segments: slotRubySegments(slot),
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
			Surface:  res.Surface,
			Reading:  res.Reading,
			Segments: toRubySegments(res.Segments),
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

var (
	bundleTenses       = []string{"nonpast", "past"}
	bundlePolarities   = []string{"aff", "neg"}
	bundlePolitenesses = []string{"plain", "polite"}
)

// candidateBundlesForRole returns the pool of inflection bundles considered as distractors for role.
func candidateBundlesForRole(role string) []conjugation.Bundle {
	var out []conjugation.Bundle
	switch role {
	case content.RoleVerb:
		out = appendPredicativeBundles(out, "active")
		out = appendAttributiveBundles(out, "active")
		out = appendTeBundles(out, "active")
	case content.RoleAdjective:
		out = appendPredicativeBundles(out, "")
		out = appendAttributiveBundles(out, "")
		out = appendTeBundles(out, "")
	case content.RoleNoun:
		out = append(out, conjugation.Bundle{Shape: "bare"})
		out = appendPredicativeBundles(out, "")
		out = appendTeBundles(out, "")
	case content.RoleAdverb:
		out = append(out, conjugation.Bundle{Shape: "bare"})
	}
	return out
}

func appendPredicativeBundles(out []conjugation.Bundle, voice string) []conjugation.Bundle {
	for _, t := range bundleTenses {
		for _, pol := range bundlePolarities {
			for _, polite := range bundlePolitenesses {
				out = append(out, conjugation.Bundle{
					Shape:      "predicative",
					Tense:      t,
					Polarity:   pol,
					Politeness: polite,
					Voice:      voice,
				})
			}
		}
	}
	return out
}

func appendAttributiveBundles(out []conjugation.Bundle, voice string) []conjugation.Bundle {
	for _, t := range bundleTenses {
		for _, pol := range bundlePolarities {
			out = append(out, conjugation.Bundle{
				Shape:    "attributive",
				Tense:    t,
				Polarity: pol,
				Voice:    voice,
			})
		}
	}
	return out
}

func appendTeBundles(out []conjugation.Bundle, voice string) []conjugation.Bundle {
	for _, pol := range bundlePolarities {
		out = append(out, conjugation.Bundle{
			Shape:    "te",
			Polarity: pol,
			Voice:    voice,
		})
	}
	return out
}

func slotRubySegments(slot generator.FilledSlot) []RubySegment {
	if segs := toRubySegments(slot.Segments); len(segs) > 0 {
		return segs
	}
	return toRubySegments(conjugation.SplitFurigana(slot.Surface, slot.Reading))
}

func toRubySegments(segs []conjugation.Segment) []RubySegment {
	out := make([]RubySegment, 0, len(segs))
	for _, seg := range segs {
		if seg.Text == "" {
			continue
		}
		out = append(out, RubySegment{
			Text: seg.Text,
			Ruby: seg.Ruby,
		})
	}
	if len(out) == 0 {
		return nil
	}
	return out
}
