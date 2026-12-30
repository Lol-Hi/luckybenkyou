package generator

import (
	"fmt"
	"slices"

	"github.com/lol-hi/luckybenkyou/backend/internal/content"
)

var inflectableRoles = []string{
	content.RoleNoun,
	content.RoleVerb,
	content.RoleAdjective,
	content.RoleAdverb,
}

// poolGrammarCandidates returns the nested candidate form IDs from grammarPoolID.
func poolGrammarCandidates(snap *content.Snapshot, grammarPoolID string) []string {
	if grammarPoolID == "" {
		return nil
	}
	gp := snap.GrammarPools[grammarPoolID]
	if gp == nil {
		return nil
	}
	return gp.FormIDs
}

// appendAncestor returns ancestors with templateID appended in a new slice capacity to avoid sibling aliasing.
func appendAncestor(ancestors []string, templateID string) []string {
	if templateID == "" {
		return ancestors
	}
	return append(ancestors[:len(ancestors):len(ancestors)], templateID)
}

func isAncestorTemplate(ancestors []string, templateID string) bool {
	return templateID != "" && slices.Contains(ancestors, templateID)
}

func vocabPoolHasMembers(snap *content.Snapshot, vocabPoolID string) bool {
	vpool := snap.VocabPools[vocabPoolID]
	return vpool != nil && len(vpool.VocabIDs) > 0
}

// poolRefMinNestedCost returns the minimum nested expansions needed to fill a pool reference within maxDepth and maxCost.
func poolRefMinNestedCost(
	snap *content.Snapshot,
	vocabPoolID string,
	grammarPoolID string,
	depth int,
	maxDepth int,
	ancestors []string,
	maxCost int,
) (int, bool) {
	if maxCost < 0 {
		return 0, false
	}
	if vocabPoolHasMembers(snap, vocabPoolID) {
		return 0, true
	}
	if depth >= maxDepth || maxCost < 1 {
		return 0, false
	}

	found := false
	best := 0
	for _, id := range poolGrammarCandidates(snap, grammarPoolID) {
		cf := snap.FormsByID[id]
		if cf == nil || isAncestorTemplate(ancestors, cf.TemplateID) {
			continue
		}
		candMax := maxCost - 1
		if found {
			candMax = best - 2
		}
		if candMax < 0 {
			break
		}
		nextAncestors := appendAncestor(ancestors, cf.TemplateID)
		c, ok := minNestedCost(snap, cf, depth+1, maxDepth, nextAncestors, candMax)
		if !ok {
			continue
		}
		cost := 1 + c
		if !found || cost < best {
			found = true
			best = cost
			if best == 1 {
				break
			}
		}
	}
	if !found {
		return 0, false
	}
	return best, true
}

func driverVerbMinCost(
	snap *content.Snapshot,
	form *content.Form,
	depIdxs []int,
	driverVocabID string,
	depth int,
	maxDepth int,
	ancestors []string,
	maxCost int,
) (int, bool) {
	if maxCost < 0 {
		return 0, false
	}
	total := 0
	for _, depIdx := range depIdxs {
		depSlot := form.Slots[depIdx]
		ref, ok := depSlot.Collocations[driverVocabID]
		if !ok {
			return 0, false
		}
		cost, ok := poolRefMinNestedCost(snap, ref.VocabPoolID, ref.GrammarPoolID, depth, maxDepth, ancestors, maxCost-total)
		if !ok {
			return 0, false
		}
		total += cost
	}
	return total, true
}

func unitMinNestedCost(
	snap *content.Snapshot,
	form *content.Form,
	unit fillUnit,
	depth int,
	maxDepth int,
	ancestors []string,
	maxCost int,
) (int, bool) {
	if maxCost < 0 {
		return 0, false
	}
	slot := form.Slots[unit.slotIdx]
	if !slices.Contains(inflectableRoles, slot.Role) {
		return 0, true
	}
	if len(unit.depIdxs) == 0 {
		return poolRefMinNestedCost(snap, slot.VocabPoolID, slot.GrammarPoolID, depth, maxDepth, ancestors, maxCost)
	}

	driverPool := snap.VocabPools[slot.VocabPoolID]
	if driverPool == nil || len(driverPool.VocabIDs) == 0 {
		return 0, false
	}
	found := false
	best := 0
	for _, vid := range driverPool.VocabIDs {
		verbMax := maxCost
		if found {
			verbMax = best - 1
		}
		if verbMax < 0 {
			break
		}
		cost, ok := driverVerbMinCost(snap, form, unit.depIdxs, vid, depth, maxDepth, ancestors, verbMax)
		if !ok {
			continue
		}
		if !found || cost < best {
			found = true
			best = cost
			if best == 0 {
				break
			}
		}
	}
	if !found {
		return 0, false
	}
	return best, true
}

// minNestedCost returns the minimum nested expansions needed to fill every execution unit of form.
func minNestedCost(
	snap *content.Snapshot,
	form *content.Form,
	depth int,
	maxDepth int,
	ancestors []string,
	maxCost int,
) (int, bool) {
	if maxCost < 0 {
		return 0, false
	}
	total := 0
	for _, unit := range buildFillUnits(form) {
		cost, ok := unitMinNestedCost(snap, form, unit, depth, maxDepth, ancestors, maxCost-total)
		if !ok {
			return 0, false
		}
		total += cost
	}
	return total, true
}

// computeUnitSuffixMinCosts returns, for each unit u, the minimum nested budget required by units after u.
func computeUnitSuffixMinCosts(
	snap *content.Snapshot,
	form *content.Form,
	units []fillUnit,
	depth int,
	maxDepth int,
	ancestors []string,
	availableBudget int,
) ([]int, error) {
	unitCosts := make([]int, len(units))
	usedMin := 0
	for i, unit := range units {
		cost, ok := unitMinNestedCost(snap, form, unit, depth, maxDepth, ancestors, availableBudget-usedMin)
		if !ok {
			return nil, fmt.Errorf("slot %q exceeds remaining nested budget %d", form.Slots[unit.slotIdx].SlotID, availableBudget-usedMin)
		}
		unitCosts[i] = cost
		usedMin += cost
	}

	suffix := make([]int, len(units))
	for i := len(units) - 2; i >= 0; i-- {
		suffix[i] = suffix[i+1] + unitCosts[i+1]
	}
	return suffix, nil
}

func computeDepSuffixMinCosts(
	snap *content.Snapshot,
	form *content.Form,
	depIdxs []int,
	driverVocabID string,
	depth int,
	maxDepth int,
	ancestors []string,
	availableBudget int,
) ([]int, error) {
	depCosts := make([]int, len(depIdxs))
	usedMin := 0
	for i, depIdx := range depIdxs {
		depSlot := form.Slots[depIdx]
		ref, ok := depSlot.Collocations[driverVocabID]
		if !ok {
			return nil, fmt.Errorf("slot %q missing collocation ref for driver verb %q", depSlot.SlotID, driverVocabID)
		}
		cost, ok := poolRefMinNestedCost(snap, ref.VocabPoolID, ref.GrammarPoolID, depth, maxDepth, ancestors, availableBudget-usedMin)
		if !ok {
			return nil, fmt.Errorf("collocated slot %q exceeds remaining nested budget %d", depSlot.SlotID, availableBudget-usedMin)
		}
		depCosts[i] = cost
		usedMin += cost
	}

	suffix := make([]int, len(depIdxs))
	for i := len(depIdxs) - 2; i >= 0; i-- {
		suffix[i] = suffix[i+1] + depCosts[i+1]
	}
	return suffix, nil
}

// usableCandidates filters candIDs to non-cyclic forms fillable at nextDepth within childBudget.
func usableCandidates(
	snap *content.Snapshot,
	candIDs []string,
	nextDepth int,
	maxDepth int,
	childBudget int,
	ancestors []string,
) []*content.Form {
	if nextDepth > maxDepth || childBudget < 0 || len(candIDs) == 0 {
		return nil
	}
	var out []*content.Form
	for _, id := range candIDs {
		cf := snap.FormsByID[id]
		if cf == nil || isAncestorTemplate(ancestors, cf.TemplateID) {
			continue
		}
		nextAncestors := appendAncestor(ancestors, cf.TemplateID)
		if _, ok := minNestedCost(snap, cf, nextDepth, maxDepth, nextAncestors, childBudget); ok {
			out = append(out, cf)
		}
	}
	return out
}

// formCanFill reports whether every inflectable slot in form is fillable within limits.
func formCanFill(snap *content.Snapshot, form *content.Form, limits NestingLimits) bool {
	ancestors := appendAncestor(nil, form.TemplateID)
	_, ok := minNestedCost(snap, form, 0, limits.MaxDepth, ancestors, limits.MaxNestedSlots)
	return ok
}
