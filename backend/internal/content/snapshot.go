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
	Version     store.ContentDatasetVersion
	Vocab       []store.ContentVocab
	Templates   []store.ContentGrammarTemplate
	Forms       []store.ContentGrammarForm
	Pools       []store.ContentCandidatePool
	PoolMembers []store.ContentPoolMember
	Slots       []store.ContentGrammarSlot
	Candidates  []store.ContentSlotGrammarCandidate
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
	PoolID              string
	Alias               string
	BundleID            string
	HasBundle           bool
	Bundle              conjugation.Bundle
	QuizTypes           []string
	ExcludedDistractors []string
	GrammarCandidates   []string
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

// Pool represents a candidate vocabulary pool.
type Pool struct {
	ID       string
	Role     string
	VocabIDs []string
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
	Pools          map[string]*Pool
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

type slotKey struct {
	formID   string
	position int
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

	pools, err := indexPools(raw.Pools, raw.PoolMembers, vocabByID)
	if err != nil {
		return nil, err
	}

	formsByID, forms, err := indexForms(raw.Forms, templatesByID)
	if err != nil {
		return nil, err
	}

	candsBySlot, err := indexCandidates(raw.Candidates, formsByID)
	if err != nil {
		return nil, err
	}

	slotsByForm, particleSet, err := buildFormSlots(raw.Slots, formsByID, vocabByID, pools, candsBySlot)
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

	levels, topics, particles := collectMetadata(levelSet, topicSet, particleSet)

	return &Snapshot{
		DatasetVersion: raw.Version.ID,
		VocabByID:      vocabByID,
		TemplatesByID:  templatesByID,
		FormsByID:      formsByID,
		Forms:          forms,
		FormsByLevel:   formsByLevel,
		Pools:          pools,
		Levels:         levels,
		Topics:         topics,
		Particles:      particles,
	}, nil
}

// indexVocab maps database vocab rows by ID into immutable [Vocab] entries.
func indexVocab(rows []store.ContentVocab) map[string]Vocab {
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

// indexPools builds candidate [Pool] entries, verifying member references, role consistency, and sorted unique IDs.
func indexPools(
	poolRows []store.ContentCandidatePool,
	memberRows []store.ContentPoolMember,
	vocabByID map[string]Vocab,
) (map[string]*Pool, error) {
	pools := make(map[string]*Pool, len(poolRows))
	for _, row := range poolRows {
		pools[row.ID] = &Pool{
			ID:   row.ID,
			Role: row.Role,
		}
	}
	for _, m := range memberRows {
		p, ok := pools[m.PoolID]
		if !ok {
			return nil, fmt.Errorf("pool member references unknown pool %q", m.PoolID)
		}
		v, ok := vocabByID[m.VocabID]
		if !ok {
			return nil, fmt.Errorf("pool %q references unknown vocab %q", m.PoolID, m.VocabID)
		}
		if v.Role != p.Role {
			return nil, fmt.Errorf("pool %q (role %s) contains vocab %q with mismatched role %s", m.PoolID, p.Role, m.VocabID, v.Role)
		}
		p.VocabIDs = append(p.VocabIDs, m.VocabID)
	}
	for _, p := range pools {
		slices.Sort(p.VocabIDs)
		p.VocabIDs = slices.Compact(p.VocabIDs)
	}
	return pools, nil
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

// indexCandidates validates and groups nested grammar candidate form IDs by (form_id, position).
func indexCandidates(rows []store.ContentSlotGrammarCandidate, formsByID map[string]*Form) (map[slotKey][]string, error) {
	candsBySlot := make(map[slotKey][]string)
	for _, c := range rows {
		if _, ok := formsByID[c.CandidateFormID]; !ok {
			return nil, fmt.Errorf("slot candidate (%s, %d) references unknown form %q", c.FormID, c.Position, c.CandidateFormID)
		}
		k := slotKey{formID: c.FormID, position: int(c.Position)}
		candsBySlot[k] = append(candsBySlot[k], c.CandidateFormID)
	}
	for k, cands := range candsBySlot {
		slices.Sort(cands)
		candsBySlot[k] = slices.Compact(cands)
	}
	return candsBySlot, nil
}

// buildFormSlots constructs and validates all [Slot] entries per form and collects distinct particles.
func buildFormSlots(
	rows []store.ContentGrammarSlot,
	formsByID map[string]*Form,
	vocabByID map[string]Vocab,
	pools map[string]*Pool,
	candsBySlot map[slotKey][]string,
) (map[string][]Slot, map[Particle]struct{}, error) {
	particleSet := make(map[Particle]struct{})
	slotsByForm := make(map[string][]Slot)
	for _, row := range rows {
		if _, ok := formsByID[row.FormID]; !ok {
			return nil, nil, fmt.Errorf("slot %q references unknown form %q", row.SlotID, row.FormID)
		}
		slot, err := buildAndValidateSlot(row, vocabByID, pools, candsBySlot[slotKey{formID: row.FormID, position: int(row.Position)}])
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
	vocabByID map[string]Vocab,
	pools map[string]*Pool,
	cands []string,
) (Slot, error) {
	slot := Slot{
		FormID:              row.FormID,
		Position:            int(row.Position),
		SlotID:              row.SlotID,
		Role:                row.Role,
		Surface:             row.Surface.String,
		Reading:             row.Reading.String,
		LexemeID:            row.LexemeID.String,
		PoolID:              row.PoolID.String,
		Alias:               row.Alias.String,
		BundleID:            row.BundleID.String,
		QuizTypes:           slices.Clone(row.QuizTypes),
		ExcludedDistractors: slices.Clone(row.ExcludedDistractors),
		GrammarCandidates:   cands,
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
		return validateInflectableSlot(slot, vocabByID, pools)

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

// validateInflectableSlot checks that an inflectable slot has a supported bundle and at least one
// valid vocab pool or nested grammar candidate source.
func validateInflectableSlot(slot Slot, vocabByID map[string]Vocab, pools map[string]*Pool) (Slot, error) {
	bundle, err := conjugation.ParseBundleID(slot.Role, slot.BundleID)
	if err != nil {
		return Slot{}, err
	}
	slot.ConjRole = slot.Role
	slot.Bundle = bundle
	slot.HasBundle = true

	if slot.PoolID == "" {
		if len(slot.GrammarCandidates) == 0 {
			return Slot{}, fmt.Errorf("inflectable slot has neither pool_id nor grammar_candidates")
		}
		return slot, nil
	}

	pool, ok := pools[slot.PoolID]
	if !ok {
		return Slot{}, fmt.Errorf("references unknown pool %q", slot.PoolID)
	}
	if pool.Role != slot.Role {
		return Slot{}, fmt.Errorf("slot role %s does not match pool %q role %s", slot.Role, pool.ID, pool.Role)
	}
	for _, vid := range pool.VocabIDs {
		v := vocabByID[vid]
		if !conjugation.Supports(v.Role, v.ConjClass, bundle) {
			return Slot{}, fmt.Errorf("%w: vocab %q (%s, %s) does not support bundle %q", conjugation.ErrUnsupportedClass, v.ID, v.Role, v.ConjClass, slot.BundleID)
		}
	}
	return slot, nil
}
