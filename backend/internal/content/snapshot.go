// Package content loads, validates, and manages immutable in-memory content snapshots.
package content

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

// ErrNoLiveDataset indicates that no dataset_version currently has status 'live'.
var ErrNoLiveDataset = errors.New("no live dataset version")

// Slot and vocab role constants.
const (
	RoleParticle  = "Particle"
	RoleFixed     = "Fixed"
	RoleNoun      = "Noun"
	RoleVerb      = "Verb"
	RoleAdjective = "Adjective"
	RoleAdverb    = "Adverb"
)

// RawData bundles the rows fetched for one dataset version before snapshot indexing and validation.
type RawData struct {
	Version            store.ContentDatasetVersion
	Vocab              []store.ListVocabByVersionRow
	Templates          []store.ContentGrammarTemplate
	Forms              []store.ContentGrammarForm
	VocabPools         []store.ContentVocabCandidatePool
	VocabPoolMembers   []store.ContentVocabPoolMember
	GrammarPools         []store.ContentGrammarCandidatePool
	GrammarPoolMembers   []store.ContentGrammarPoolMember
	Slots                []store.ContentGrammarSlot
	SlotCollocationPools []store.ContentSlotCollocationPool
}

// Vocab represents an immutable vocabulary entry in a snapshot.
type Vocab struct {
	ID        string
	Word      string
	Reading   string
	Role      string
	ConjClass string
	JLPTLevel string
}

// Template represents an immutable grammar template in a snapshot.
type Template struct {
	ID          string
	Written     string
	JLPTLevel   string
	Topics      []string
	Description string
}

// InlineLexeme represents an inline lexeme definition on a Fixed slot.
type InlineLexeme struct {
	Word      string `json:"word"`
	Reading   string `json:"reading"`
	ConjClass string `json:"conj_class"`
	Role      string `json:"role"`
}

// CollocationPoolRef holds narrowed candidate pool IDs for one driver verb on a collocated Noun slot.
type CollocationPoolRef struct {
	VocabPoolID   string
	GrammarPoolID string
}

// Slot represents an ordered slot inside a grammar [Form].
type Slot struct {
	FormID              string
	Position            int
	SlotID              string
	Role                string
	ConjRole            string
	Surface             string
	Reading             string
	LexemeID            string
	LexemeInline        *InlineLexeme
	VocabPoolID         string
	GrammarPoolID       string
	CollocatesWithSlot  string
	Collocations        map[string]CollocationPoolRef
	Alias               string
	BundleID            string
	HasBundle           bool
	Bundle              conjugation.Bundle
	QuizTypes           []string
	ExcludedDistractors []string
}

// HasQuizType reports whether the slot is quizzable for quizType.
func (s Slot) HasQuizType(quizType string) bool {
	return slices.Contains(s.QuizTypes, quizType)
}

// Form represents an expanded grammar form ready for deterministic sampling.
type Form struct {
	ID             string
	TemplateID     string
	Written        string
	JLPTLevel      string
	Topics         []string
	ResultRole     string
	ResultHeadSlot string
	Slots          []Slot
}

// VocabPool represents a candidate vocabulary pool.
type VocabPool struct {
	ID       string
	Role     string
	VocabIDs []string
}

// GrammarPool represents a shared nested grammar candidate pool keyed by role, constraints, bundle, and JLPT bound.
type GrammarPool struct {
	ID           string
	Role         string
	BundleID     string
	MaxJLPTLevel string
	FormIDs      []string
}

// Particle represents a unique particle surface and reading in the dataset.
type Particle struct {
	Surface string
	Reading string
}

// Snapshot is an immutable, validated in-memory view of a live dataset version.
// All slices and maps inside a [Snapshot] are canonically sorted for deterministic generation.
type Snapshot struct {
	DatasetVersion string
	VocabByID      map[string]Vocab
	TemplatesByID  map[string]Template
	FormsByID      map[string]*Form
	Forms          []*Form
	FormsByLevel   map[string][]*Form
	VocabPools     map[string]*VocabPool
	GrammarPools   map[string]*GrammarPool
	Levels         []string
	Topics         []string
	Particles      []Particle
}

var jlptOrder = map[string]int{
	"N5": 0,
	"N4": 1,
	"N3": 2,
	"N2": 3,
	"N1": 4,
}

// compareLevels orders JLPT levels from N5 to N1, placing unknown levels after known ones in lexical order.
func compareLevels(a, b string) int {
	oa, oka := jlptOrder[a]
	ob, okb := jlptOrder[b]
	if oka && okb {
		return cmp.Compare(oa, ob)
	}
	if oka != okb {
		if oka {
			return -1
		}
		return 1
	}
	return cmp.Compare(a, b)
}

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

type slotKey struct {
	formID string
	slotID string
}

// attachAndValidateCollocations indexes collocation pool rows and enforces all five ADR 0016 invariants.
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
