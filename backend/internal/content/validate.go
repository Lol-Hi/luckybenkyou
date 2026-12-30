package content

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

// buildAndValidateSlot decodes a raw slot row and dispatches role-specific validation.
func buildAndValidateSlot(
	row store.ContentGrammarSlot,
	parentJLPTLevel string,
	vocabByID map[string]Vocab,
	vocabPools map[string]*VocabPool,
	grammarPools map[string]*GrammarPool,
	poolClasses map[string][]poolClassSample,
	validatedPoolBundles map[poolBundleKey]struct{},
) (Slot, error) {
	slot := Slot{
		FormID:              row.FormID,
		Position:            int(row.Position),
		SlotID:              row.SlotID,
		Role:                row.Role,
		Surface:             row.Surface.String,
		Reading:             row.Reading.String,
		LexemeID:            row.LexemeID.String,
		VocabPoolID:         row.VocabPoolID.String,
		GrammarPoolID:       row.GrammarPoolID.String,
		CollocatesWithSlot:  row.CollocatesWithSlot.String,
		Alias:               row.Alias.String,
		BundleID:            row.BundleID.String,
		QuizTypes:           slices.Clone(row.QuizTypes),
		ExcludedDistractors: slices.Clone(row.ExcludedDistractors),
	}

	if slot.CollocatesWithSlot != "" && slot.Role != RoleNoun {
		return Slot{}, fmt.Errorf("collocates_with_slot is only allowed on Noun slots, got %q", slot.Role)
	}

	if len(row.LexemeInline) > 0 && strings.TrimSpace(string(row.LexemeInline)) != "null" {
		var inline InlineLexeme
		if err := json.Unmarshal(row.LexemeInline, &inline); err != nil {
			return Slot{}, fmt.Errorf("decode lexeme_inline: %w", err)
		}
		slot.LexemeInline = &inline
	}

	switch slot.Role {
	case RoleParticle:
		if slot.Surface == "" {
			return Slot{}, fmt.Errorf("particle slot missing surface")
		}
		if slot.Reading == "" {
			slot.Reading = slot.Surface
		}
		return slot, nil

	case RoleFixed:
		return validateFixedSlot(slot, vocabByID)

	case RoleNoun, RoleVerb, RoleAdjective, RoleAdverb:
		return validateInflectableSlot(slot, parentJLPTLevel, vocabPools, grammarPools, poolClasses, validatedPoolBundles)

	default:
		return Slot{}, fmt.Errorf("unknown slot role %q", slot.Role)
	}
}

// validateFixedSlot checks that a Fixed slot provides either a static surface or a supported lexeme and bundle.
func validateFixedSlot(slot Slot, vocabByID map[string]Vocab) (Slot, error) {
	if slot.LexemeID == "" && slot.LexemeInline == nil {
		if slot.Surface == "" {
			return Slot{}, fmt.Errorf("fixed surface slot missing surface")
		}
		if slot.Reading == "" {
			slot.Reading = slot.Surface
		}
		return slot, nil
	}

	var lexRole, lexClass string
	if slot.LexemeID != "" {
		v, ok := vocabByID[slot.LexemeID]
		if !ok {
			return Slot{}, fmt.Errorf("fixed slot references unknown vocab %q", slot.LexemeID)
		}
		lexRole = v.Role
		lexClass = v.ConjClass
	} else {
		lexRole = slot.LexemeInline.Role
		lexClass = slot.LexemeInline.ConjClass
	}

	bundle, err := conjugation.ParseBundleID(lexRole, slot.BundleID)
	if err != nil {
		return Slot{}, err
	}
	if !conjugation.Supports(lexRole, lexClass, bundle) {
		return Slot{}, fmt.Errorf("%w: (%s, %s, %s)", conjugation.ErrUnsupportedClass, lexRole, lexClass, slot.BundleID)
	}
	slot.ConjRole = lexRole
	slot.Bundle = bundle
	slot.HasBundle = true
	return slot, nil
}

// validateInflectableSlot checks that an inflectable slot has a supported bundle, valid pool references,
// and at least one fillable vocab pool or non-empty grammar pool.
func validateInflectableSlot(
	slot Slot,
	parentJLPTLevel string,
	vocabPools map[string]*VocabPool,
	grammarPools map[string]*GrammarPool,
	poolClasses map[string][]poolClassSample,
	validatedPoolBundles map[poolBundleKey]struct{},
) (Slot, error) {
	bundle, err := conjugation.ParseBundleID(slot.Role, slot.BundleID)
	if err != nil {
		return Slot{}, err
	}
	slot.ConjRole = slot.Role
	slot.Bundle = bundle
	slot.HasBundle = true

	if slot.CollocatesWithSlot != "" {
		if slot.VocabPoolID != "" || slot.GrammarPoolID != "" {
			return Slot{}, fmt.Errorf("collocated slot must have empty vocab_pool_id and grammar_pool_id")
		}
		return slot, nil
	}

	if slot.VocabPoolID != "" {
		if err := validateSlotVocabPool(slot, vocabPools, poolClasses, validatedPoolBundles); err != nil {
			return Slot{}, err
		}
	}

	var gpFormCount int
	if slot.GrammarPoolID != "" {
		gp, err := validateSlotGrammarPool(slot, parentJLPTLevel, grammarPools)
		if err != nil {
			return Slot{}, err
		}
		gpFormCount = len(gp.FormIDs)
	}

	if slot.VocabPoolID == "" && gpFormCount == 0 {
		return Slot{}, fmt.Errorf("inflectable slot has neither vocab_pool_id nor non-empty grammar_pool_id")
	}
	return slot, nil
}

func validateSlotVocabPool(
	slot Slot,
	vocabPools map[string]*VocabPool,
	poolClasses map[string][]poolClassSample,
	validatedPoolBundles map[poolBundleKey]struct{},
) error {
	vpool, ok := vocabPools[slot.VocabPoolID]
	if !ok {
		return fmt.Errorf("references unknown vocab_pool %q", slot.VocabPoolID)
	}
	if vpool.Role != slot.Role {
		return fmt.Errorf("slot role %s does not match vocab_pool %q role %s", slot.Role, vpool.ID, vpool.Role)
	}
	cacheKey := poolBundleKey{poolID: slot.VocabPoolID, bundleID: slot.BundleID}
	if _, ok := validatedPoolBundles[cacheKey]; !ok {
		for _, cls := range poolClasses[slot.VocabPoolID] {
			if !conjugation.Supports(vpool.Role, cls.conjClass, slot.Bundle) {
				return fmt.Errorf("%w: vocab %q (%s, %s) does not support bundle %q", conjugation.ErrUnsupportedClass, cls.vocabID, vpool.Role, cls.conjClass, slot.BundleID)
			}
		}
		validatedPoolBundles[cacheKey] = struct{}{}
	}
	return nil
}

func validateSlotGrammarPool(
	slot Slot,
	parentJLPTLevel string,
	grammarPools map[string]*GrammarPool,
) (*GrammarPool, error) {
	gp, ok := grammarPools[slot.GrammarPoolID]
	if !ok {
		return nil, fmt.Errorf("references unknown grammar_pool %q", slot.GrammarPoolID)
	}
	if gp.Role != slot.Role {
		return nil, fmt.Errorf("slot role %s does not match grammar_pool %q role %s", slot.Role, gp.ID, gp.Role)
	}
	if gp.BundleID != slot.BundleID {
		return nil, fmt.Errorf("slot bundle_id %q does not match grammar_pool %q bundle_id %q", slot.BundleID, gp.ID, gp.BundleID)
	}
	if compareLevels(gp.MaxJLPTLevel, parentJLPTLevel) > 0 {
		return nil, fmt.Errorf("grammar_pool %q max_jlpt_level %s exceeds form JLPT level %s", gp.ID, gp.MaxJLPTLevel, parentJLPTLevel)
	}
	return gp, nil
}
