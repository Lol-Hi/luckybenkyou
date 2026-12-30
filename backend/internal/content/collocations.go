package content

import (
	"fmt"

	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

type slotKey struct {
	formID string
	slotID string
}

// attachAndValidateCollocations indexes collocation pool rows and enforces the five collocation invariants.
func attachAndValidateCollocations(
	forms []*Form,
	rows []store.ContentSlotCollocationPool,
	vocabPools map[string]*VocabPool,
	grammarPools map[string]*GrammarPool,
	poolClasses map[string][]poolClassSample,
	validatedPoolBundles map[poolBundleKey]struct{},
) error {
	collocsBySlot := make(map[slotKey]map[string]CollocationPoolRef)
	for _, row := range rows {
		ref := CollocationPoolRef{
			VocabPoolID:   row.VocabPoolID.String,
			GrammarPoolID: row.GrammarPoolID.String,
		}
		if ref.VocabPoolID == "" && ref.GrammarPoolID == "" {
			return fmt.Errorf("form %q slot %q driver %q: collocation pool ref must set vocab_pool_id or grammar_pool_id", row.FormID, row.SlotID, row.DriverVocabID)
		}
		k := slotKey{formID: row.FormID, slotID: row.SlotID}
		byDriver := collocsBySlot[k]
		if byDriver == nil {
			byDriver = make(map[string]CollocationPoolRef)
			collocsBySlot[k] = byDriver
		}
		if _, dup := byDriver[row.DriverVocabID]; dup {
			return fmt.Errorf("form %q slot %q: duplicate collocation driver_vocab_id %q", row.FormID, row.SlotID, row.DriverVocabID)
		}
		byDriver[row.DriverVocabID] = ref
	}

	validCollocSlots := make(map[slotKey]struct{})
	for _, f := range forms {
		slotsByID := make(map[string]Slot, len(f.Slots))
		for _, s := range f.Slots {
			slotsByID[s.SlotID] = s
		}
		for i := range f.Slots {
			slot := &f.Slots[i]
			if slot.CollocatesWithSlot == "" {
				continue
			}
			k := slotKey{formID: f.ID, slotID: slot.SlotID}
			validCollocSlots[k] = struct{}{}

			if slot.CollocatesWithSlot == slot.SlotID {
				return fmt.Errorf("form %q slot %q: cannot self-collocate", f.ID, slot.SlotID)
			}
			driver, ok := slotsByID[slot.CollocatesWithSlot]
			if !ok {
				return fmt.Errorf("form %q slot %q: collocates_with_slot %q does not exist", f.ID, slot.SlotID, slot.CollocatesWithSlot)
			}
			if driver.Role != RoleVerb || driver.VocabPoolID == "" || driver.GrammarPoolID != "" {
				return fmt.Errorf("form %q slot %q: driver slot %q must be a non-nested Verb slot with vocab_pool_id", f.ID, slot.SlotID, driver.SlotID)
			}
			driverPool := vocabPools[driver.VocabPoolID]
			if driverPool == nil || len(driverPool.VocabIDs) == 0 {
				return fmt.Errorf("form %q slot %q: driver vocab_pool %q must be non-empty", f.ID, slot.SlotID, driver.VocabPoolID)
			}
			collocMap := collocsBySlot[k]
			if len(collocMap) != len(driverPool.VocabIDs) {
				return fmt.Errorf("form %q slot %q: collocation coverage mismatch (%d rows vs %d driver verbs)", f.ID, slot.SlotID, len(collocMap), len(driverPool.VocabIDs))
			}
			for _, driverVid := range driverPool.VocabIDs {
				if _, exists := collocMap[driverVid]; !exists {
					return fmt.Errorf("form %q slot %q: missing collocation entry for driver verb %q", f.ID, slot.SlotID, driverVid)
				}
			}
			for driverVid, ref := range collocMap {
				if ref.VocabPoolID != "" {
					checkSlot := *slot
					checkSlot.VocabPoolID = ref.VocabPoolID
					if err := validateSlotVocabPool(checkSlot, vocabPools, poolClasses, validatedPoolBundles); err != nil {
						return fmt.Errorf("form %q slot %q driver %q: %w", f.ID, slot.SlotID, driverVid, err)
					}
					if len(vocabPools[ref.VocabPoolID].VocabIDs) == 0 {
						return fmt.Errorf("form %q slot %q driver %q: vocab_pool %q is empty", f.ID, slot.SlotID, driverVid, ref.VocabPoolID)
					}
				}
				if ref.GrammarPoolID != "" {
					checkSlot := *slot
					checkSlot.GrammarPoolID = ref.GrammarPoolID
					gp, err := validateSlotGrammarPool(checkSlot, f.JLPTLevel, grammarPools)
					if err != nil {
						return fmt.Errorf("form %q slot %q driver %q: %w", f.ID, slot.SlotID, driverVid, err)
					}
					if len(gp.FormIDs) == 0 {
						return fmt.Errorf("form %q slot %q driver %q: grammar_pool %q is empty", f.ID, slot.SlotID, driverVid, ref.GrammarPoolID)
					}
				}
			}
			slot.Collocations = collocMap
		}
	}

	for k := range collocsBySlot {
		if _, ok := validCollocSlots[k]; !ok {
			return fmt.Errorf("orphan slot_collocation_pools rows for unknown or non-collocated slot (%q, %q)", k.formID, k.slotID)
		}
	}
	return nil
}
