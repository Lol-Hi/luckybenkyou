// Package content loads, validates, and manages immutable in-memory content snapshots.
package content

import (
	"cmp"
	"fmt"
	"slices"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

type poolClassSample struct {
	conjClass string
	vocabID   string
}

type poolBundleKey struct {
	poolID   string
	bundleID string
}

// BuildSnapshot indexes and validates raw rows into an immutable [Snapshot].
// It sorts forms, slots, pools, levels, topics, and particles canonically and rejects any
// snapshot containing unknown references or classes/bundles unsupported by [conjugation.Supports].
func BuildSnapshot(raw RawData) (*Snapshot, error) {
	if raw.Version.ID == "" {
		return nil, fmt.Errorf("dataset version ID must not be empty")
	}

	vocabByID := indexVocab(raw.Vocab)
	templatesByID, levelSet, topicSet := indexTemplates(raw.Templates)

	vocabPools, poolClasses, err := indexVocabPools(raw.VocabPools, raw.VocabPoolMembers, vocabByID)
	if err != nil {
		return nil, err
	}

	formsByID, forms, err := indexForms(raw.Forms, templatesByID)
	if err != nil {
		return nil, err
	}

	grammarPools, err := indexGrammarPools(raw.GrammarPools, raw.GrammarPoolMembers, formsByID)
	if err != nil {
		return nil, err
	}

	validatedPoolBundles := make(map[poolBundleKey]struct{})
	slotsByForm, particleSet, err := buildFormSlots(raw.Slots, formsByID, vocabByID, vocabPools, grammarPools, poolClasses, validatedPoolBundles)
	if err != nil {
		return nil, err
	}

	formsByLevel := make(map[string][]*Form)
	slices.SortFunc(forms, func(a, b *Form) int {
		return cmp.Compare(a.ID, b.ID)
	})
	for _, f := range forms {
		slots := slotsByForm[f.ID]
		slices.SortFunc(slots, func(a, b Slot) int {
			return cmp.Compare(a.Position, b.Position)
		})
		f.Slots = slots
		formsByLevel[f.JLPTLevel] = append(formsByLevel[f.JLPTLevel], f)
	}

	if err := attachAndValidateCollocations(
		forms,
		raw.SlotCollocationPools,
		vocabPools,
		grammarPools,
		poolClasses,
		validatedPoolBundles,
	); err != nil {
		return nil, err
	}

	levels, topics, particles := collectMetadata(levelSet, topicSet, particleSet)

	return &Snapshot{
		DatasetVersion: raw.Version.ID,
		VocabByID:      vocabByID,
		TemplatesByID:  templatesByID,
		FormsByID:      formsByID,
		Forms:          forms,
		FormsByLevel:   formsByLevel,
		VocabPools:     vocabPools,
		GrammarPools:   grammarPools,
		Levels:         levels,
		Topics:         topics,
		Particles:      particles,
	}, nil
}

// indexVocab maps database vocab rows by ID into immutable [Vocab] entries.
func indexVocab(rows []store.ListVocabByVersionRow) map[string]Vocab {
	vocabByID := make(map[string]Vocab, len(rows))
	for _, row := range rows {
		vocabByID[row.ID] = Vocab{
			ID:        row.ID,
			Word:      row.Word,
			Reading:   row.Reading,
			Role:      row.Role,
			ConjClass: row.ConjClass,
			JLPTLevel: row.JlptLevel,
		}
	}
	return vocabByID
}

// indexTemplates maps template rows by ID and collects distinct JLPT levels and topics.
func indexTemplates(rows []store.ContentGrammarTemplate) (map[string]Template, map[string]struct{}, map[string]struct{}) {
	templatesByID := make(map[string]Template, len(rows))
	levelSet := make(map[string]struct{})
	topicSet := make(map[string]struct{})
	for _, row := range rows {
		topics := slices.Clone(row.Topics)
		slices.Sort(topics)
		templatesByID[row.ID] = Template{
			ID:          row.ID,
			Written:     row.Written,
			JLPTLevel:   row.JlptLevel,
			Topics:      topics,
			Description: row.Description,
		}
		levelSet[row.JlptLevel] = struct{}{}
		for _, tp := range topics {
			topicSet[tp] = struct{}{}
		}
	}
	return templatesByID, levelSet, topicSet
}

// indexVocabPools builds candidate [VocabPool] entries, verifying member references, role consistency, and sorted unique IDs.
// It also returns each pool's sorted unique conjugation classes for cached slot validation.
func indexVocabPools(
	poolRows []store.ContentVocabCandidatePool,
	memberRows []store.ContentVocabPoolMember,
	vocabByID map[string]Vocab,
) (map[string]*VocabPool, map[string][]poolClassSample, error) {
	vocabPools := make(map[string]*VocabPool, len(poolRows))
	classByPool := make(map[string]map[string]string, len(poolRows))
	for _, row := range poolRows {
		vocabPools[row.ID] = &VocabPool{
			ID:   row.ID,
			Role: row.Role,
		}
		classByPool[row.ID] = make(map[string]string)
	}
	for _, m := range memberRows {
		p, ok := vocabPools[m.VocabPoolID]
		if !ok {
			return nil, nil, fmt.Errorf("vocab pool member references unknown vocab_pool %q", m.VocabPoolID)
		}
		v, ok := vocabByID[m.VocabID]
		if !ok {
			return nil, nil, fmt.Errorf("vocab_pool %q references unknown vocab %q", m.VocabPoolID, m.VocabID)
		}
		if v.Role != p.Role {
			return nil, nil, fmt.Errorf("vocab_pool %q (role %s) contains vocab %q with mismatched role %s", m.VocabPoolID, p.Role, m.VocabID, v.Role)
		}
		p.VocabIDs = append(p.VocabIDs, m.VocabID)
		if prev, exists := classByPool[m.VocabPoolID][v.ConjClass]; !exists || m.VocabID < prev {
			classByPool[m.VocabPoolID][v.ConjClass] = m.VocabID
		}
	}
	poolClasses := make(map[string][]poolClassSample, len(poolRows))
	for id, p := range vocabPools {
		slices.Sort(p.VocabIDs)
		p.VocabIDs = slices.Compact(p.VocabIDs)

		classes := make([]poolClassSample, 0, len(classByPool[id]))
		for cc, vid := range classByPool[id] {
			classes = append(classes, poolClassSample{conjClass: cc, vocabID: vid})
		}
		slices.SortFunc(classes, func(a, b poolClassSample) int {
			return cmp.Compare(a.conjClass, b.conjClass)
		})
		poolClasses[id] = classes
	}
	return vocabPools, poolClasses, nil
}

// indexForms builds [Form] records joined with their parent template's JLPT level and topics.
func indexForms(rows []store.ContentGrammarForm, templatesByID map[string]Template) (map[string]*Form, []*Form, error) {
	formsByID := make(map[string]*Form, len(rows))
	forms := make([]*Form, 0, len(rows))
	for _, row := range rows {
		tmpl, ok := templatesByID[row.TemplateID]
		if !ok {
			return nil, nil, fmt.Errorf("form %q references unknown template %q", row.ID, row.TemplateID)
		}
		f := &Form{
			ID:             row.ID,
			TemplateID:     row.TemplateID,
			Written:        row.Written,
			JLPTLevel:      tmpl.JLPTLevel,
			Topics:         slices.Clone(tmpl.Topics),
			ResultRole:     row.ResultRole,
			ResultHeadSlot: row.ResultHeadSlot.String,
		}
		formsByID[f.ID] = f
		forms = append(forms, f)
	}
	return formsByID, forms, nil
}

// indexGrammarPools builds shared [GrammarPool] entries and validates bundle IDs, member roles, and JLPT bounds.
func indexGrammarPools(
	poolRows []store.ContentGrammarCandidatePool,
	memberRows []store.ContentGrammarPoolMember,
	formsByID map[string]*Form,
) (map[string]*GrammarPool, error) {
	grammarPools := make(map[string]*GrammarPool, len(poolRows))
	for _, row := range poolRows {
		if _, ok := jlptOrder[row.MaxJlptLevel]; !ok {
			return nil, fmt.Errorf("grammar pool %q has invalid max_jlpt_level %q", row.ID, row.MaxJlptLevel)
		}
		if _, err := conjugation.ParseBundleID(row.Role, row.BundleID); err != nil {
			return nil, fmt.Errorf("grammar pool %q invalid bundle %q for role %s: %w", row.ID, row.BundleID, row.Role, err)
		}
		grammarPools[row.ID] = &GrammarPool{
			ID:           row.ID,
			Role:         row.Role,
			BundleID:     row.BundleID,
			MaxJLPTLevel: row.MaxJlptLevel,
		}
	}
	for _, m := range memberRows {
		gp, ok := grammarPools[m.GrammarPoolID]
		if !ok {
			return nil, fmt.Errorf("grammar pool member references unknown pool %q", m.GrammarPoolID)
		}
		cf, ok := formsByID[m.CandidateFormID]
		if !ok {
			return nil, fmt.Errorf("grammar pool %q references unknown form %q", m.GrammarPoolID, m.CandidateFormID)
		}
		if cf.ResultRole != gp.Role {
			return nil, fmt.Errorf("grammar pool %q (role %s) contains form %q with mismatched result_role %s", m.GrammarPoolID, gp.Role, m.CandidateFormID, cf.ResultRole)
		}
		if compareLevels(cf.JLPTLevel, gp.MaxJLPTLevel) > 0 {
			return nil, fmt.Errorf("grammar pool %q (max_jlpt_level %s) contains form %q with higher JLPT level %s", m.GrammarPoolID, gp.MaxJLPTLevel, m.CandidateFormID, cf.JLPTLevel)
		}
		gp.FormIDs = append(gp.FormIDs, m.CandidateFormID)
	}
	for _, gp := range grammarPools {
		slices.Sort(gp.FormIDs)
		gp.FormIDs = slices.Compact(gp.FormIDs)
	}
	return grammarPools, nil
}

// buildFormSlots constructs and validates all [Slot] entries per form and collects distinct particles.
func buildFormSlots(
	rows []store.ContentGrammarSlot,
	formsByID map[string]*Form,
	vocabByID map[string]Vocab,
	vocabPools map[string]*VocabPool,
	grammarPools map[string]*GrammarPool,
	poolClasses map[string][]poolClassSample,
	validatedPoolBundles map[poolBundleKey]struct{},
) (map[string][]Slot, map[Particle]struct{}, error) {
	particleSet := make(map[Particle]struct{})
	slotsByForm := make(map[string][]Slot)
	for _, row := range rows {
		parentForm, ok := formsByID[row.FormID]
		if !ok {
			return nil, nil, fmt.Errorf("slot %q references unknown form %q", row.SlotID, row.FormID)
		}
		slot, err := buildAndValidateSlot(row, parentForm.JLPTLevel, vocabByID, vocabPools, grammarPools, poolClasses, validatedPoolBundles)
		if err != nil {
			return nil, nil, fmt.Errorf("form %q slot %q: %w", row.FormID, row.SlotID, err)
		}
		if slot.Role == RoleParticle {
			particleSet[Particle{Surface: slot.Surface, Reading: slot.Reading}] = struct{}{}
		}
		slotsByForm[row.FormID] = append(slotsByForm[row.FormID], slot)
	}
	return slotsByForm, particleSet, nil
}

// collectMetadata extracts canonically sorted levels, topics, and particles from indexed sets.
func collectMetadata(
	levelSet map[string]struct{},
	topicSet map[string]struct{},
	particleSet map[Particle]struct{},
) ([]string, []string, []Particle) {
	levels := make([]string, 0, len(levelSet))
	for lv := range levelSet {
		levels = append(levels, lv)
	}
	slices.SortFunc(levels, compareLevels)

	topics := make([]string, 0, len(topicSet))
	for tp := range topicSet {
		topics = append(topics, tp)
	}
	slices.Sort(topics)

	particles := make([]Particle, 0, len(particleSet))
	for p := range particleSet {
		particles = append(particles, p)
	}
	slices.SortFunc(particles, func(a, b Particle) int {
		if c := cmp.Compare(a.Surface, b.Surface); c != 0 {
			return c
		}
		return cmp.Compare(a.Reading, b.Reading)
	})

	return levels, topics, particles
}
