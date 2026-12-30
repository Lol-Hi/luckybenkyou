package generator

import (
	"fmt"
	"math/rand/v2"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
)

const nestedFormChanceDenom = 4

type fillUnit struct {
	slotIdx int
	depIdxs []int
}

func buildFillUnits(form *content.Form) []fillUnit {
	depsByDriver := make(map[string][]int)
	for i, slot := range form.Slots {
		if slot.CollocatesWithSlot != "" {
			depsByDriver[slot.CollocatesWithSlot] = append(depsByDriver[slot.CollocatesWithSlot], i)
		}
	}

	units := make([]fillUnit, 0, len(form.Slots))
	for i, slot := range form.Slots {
		if slot.CollocatesWithSlot != "" {
			continue
		}
		units = append(units, fillUnit{
			slotIdx: i,
			depIdxs: depsByDriver[slot.SlotID],
		})
	}
	return units
}

// fillFormRecursive expands every execution unit of form, filling driver verb groups before their
// collocated noun slots and reassembling leaf results in original 0..n-1 slot order.
func fillFormRecursive(
	snap *content.Snapshot,
	form *content.Form,
	rng *rand.Rand,
	depth int,
	maxDepth int,
	remainingNested *int,
	reservedByAncestors int,
	ancestors []string,
) ([]FilledSlot, error) {
	units := buildFillUnits(form)
	unitSuffix, err := computeUnitSuffixMinCosts(snap, form, units, depth, maxDepth, ancestors, *remainingNested-reservedByAncestors)
	if err != nil {
		return nil, fmt.Errorf("form %q unfillable at depth %d: %w", form.ID, depth, err)
	}

	filledBySlot := make([][]FilledSlot, len(form.Slots))
	for uIdx, unit := range units {
		slot := form.Slots[unit.slotIdx]
		totalReservedAfter := reservedByAncestors + unitSuffix[uIdx]

		if len(unit.depIdxs) > 0 {
			if err := fillDriverGroup(snap, form, unit, rng, depth, maxDepth, remainingNested, totalReservedAfter, ancestors, filledBySlot); err != nil {
				return nil, err
			}
			continue
		}

		switch slot.Role {
		case content.RoleParticle:
			filledBySlot[unit.slotIdx] = []FilledSlot{{
				Slot:     slot,
				Depth:    depth,
				Surface:  slot.Surface,
				Reading:  slot.Reading,
				Segments: []conjugation.Segment{{Text: slot.Surface}},
			}}

		case content.RoleFixed:
			filled, err := fillFixedSlot(snap, slot, depth)
			if err != nil {
				return nil, err
			}
			filledBySlot[unit.slotIdx] = []FilledSlot{filled}

		case content.RoleNoun, content.RoleVerb, content.RoleAdjective, content.RoleAdverb:
			filled, err := fillSlotWithPools(snap, slot, slot.VocabPoolID, slot.GrammarPoolID, rng, depth, maxDepth, remainingNested, totalReservedAfter, ancestors)
			if err != nil {
				return nil, err
			}
			filledBySlot[unit.slotIdx] = filled

		default:
			return nil, fmt.Errorf("unsupported slot role %q", slot.Role)
		}
	}

	var out []FilledSlot
	for _, group := range filledBySlot {
		out = append(out, group...)
	}
	return out, nil
}

func fillDriverGroup(
	snap *content.Snapshot,
	form *content.Form,
	unit fillUnit,
	rng *rand.Rand,
	depth int,
	maxDepth int,
	remainingNested *int,
	totalReservedAfter int,
	ancestors []string,
	filledBySlot [][]FilledSlot,
) error {
	driverSlot := form.Slots[unit.slotIdx]
	driverPool := snap.VocabPools[driverSlot.VocabPoolID]
	if driverPool == nil || len(driverPool.VocabIDs) == 0 {
		return fmt.Errorf("driver slot %q has empty vocab pool %q", driverSlot.SlotID, driverSlot.VocabPoolID)
	}

	availForUnit := *remainingNested - totalReservedAfter
	fillable := make([]string, 0, len(driverPool.VocabIDs))
	for _, vid := range driverPool.VocabIDs {
		if _, ok := driverVerbMinCost(snap, form, unit.depIdxs, vid, depth, maxDepth, ancestors, availForUnit); ok {
			fillable = append(fillable, vid)
		}
	}
	if len(fillable) == 0 {
		return fmt.Errorf("driver slot %q has no fillable verb within nested budget %d", driverSlot.SlotID, availForUnit)
	}

	chosenVid := fillable[rng.IntN(len(fillable))]
	v, ok := snap.VocabByID[chosenVid]
	if !ok {
		return fmt.Errorf("missing vocab %q in driver vocab_pool %q", chosenVid, driverSlot.VocabPoolID)
	}
	driverFilled, err := conjugateToSlot(driverSlot, depth, v.Word, v.Reading, v.Role, v.ConjClass)
	if err != nil {
		return fmt.Errorf("vocab %q: %w", v.ID, err)
	}
	filledBySlot[unit.slotIdx] = []FilledSlot{driverFilled}

	depSuffix, err := computeDepSuffixMinCosts(snap, form, unit.depIdxs, chosenVid, depth, maxDepth, ancestors, availForUnit)
	if err != nil {
		return err
	}
	for k, depIdx := range unit.depIdxs {
		depSlot := form.Slots[depIdx]
		ref, ok := depSlot.Collocations[chosenVid]
		if !ok {
			return fmt.Errorf("slot %q missing collocation ref for driver verb %q", depSlot.SlotID, chosenVid)
		}
		filled, err := fillSlotWithPools(
			snap,
			depSlot,
			ref.VocabPoolID,
			ref.GrammarPoolID,
			rng,
			depth,
			maxDepth,
			remainingNested,
			totalReservedAfter+depSuffix[k],
			ancestors,
		)
		if err != nil {
			return err
		}
		filledBySlot[depIdx] = filled
	}
	return nil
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

// fillSlotWithPools fills an inflectable slot using explicit vocabPoolID and grammarPoolID
// either by expanding a nested grammar candidate (with probability 1/nestedFormChanceDenom when
// depth < maxDepth and budget allows) or by conjugating a vocab item from vocabPoolID.
func fillSlotWithPools(
	snap *content.Snapshot,
	slot content.Slot,
	vocabPoolID string,
	grammarPoolID string,
	rng *rand.Rand,
	depth int,
	maxDepth int,
	remainingNested *int,
	totalReservedAfter int,
	ancestors []string,
) ([]FilledSlot, error) {
	hasPool := vocabPoolHasMembers(snap, vocabPoolID)
	availForSlot := *remainingNested - totalReservedAfter
	usableCands := usableCandidates(snap, poolGrammarCandidates(snap, grammarPoolID), depth+1, maxDepth, availForSlot-1, ancestors)

	if depth < maxDepth && len(usableCands) > 0 && (!hasPool || rng.IntN(nestedFormChanceDenom) == 0) {
		candForm := usableCands[rng.IntN(len(usableCands))]
		*remainingNested--
		nextAncestors := appendAncestor(ancestors, candForm.TemplateID)
		nested, err := fillFormRecursive(snap, candForm, rng, depth+1, maxDepth, remainingNested, totalReservedAfter, nextAncestors)
		if err != nil {
			return nil, fmt.Errorf("fill nested form %q for slot %q: %w", candForm.ID, slot.SlotID, err)
		}
		return nested, nil
	}
	if !hasPool {
		return nil, fmt.Errorf("slot %q has no fillable vocab pool or grammar candidates at depth %d", slot.SlotID, depth)
	}
	vpool := snap.VocabPools[vocabPoolID]
	vid := vpool.VocabIDs[rng.IntN(len(vpool.VocabIDs))]
	v, ok := snap.VocabByID[vid]
	if !ok {
		return nil, fmt.Errorf("missing vocab %q in vocab_pool %q", vid, vocabPoolID)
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
