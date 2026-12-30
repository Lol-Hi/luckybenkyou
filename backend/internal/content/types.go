package content

import (
	"cmp"
	"errors"
	"slices"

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
	Version              store.ContentDatasetVersion
	Vocab                []store.ListVocabByVersionRow
	Templates            []store.ContentGrammarTemplate
	Forms                []store.ContentGrammarForm
	VocabPools           []store.ContentVocabCandidatePool
	VocabPoolMembers     []store.ContentVocabPoolMember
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
