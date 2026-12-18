// Package conjugation implements rule-based Japanese inflection and furigana alignment.
package conjugation

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

// Segment represents a piece of conjugated text with optional furigana ruby reading.
type Segment struct {
	Text string `json:"text"`
	Ruby string `json:"ruby,omitempty"`
}

// Result holds the conjugated surface form, kana reading, and furigana segments.
type Result struct {
	Surface  string    `json:"surface"`
	Reading  string    `json:"reading"`
	Segments []Segment `json:"segments"`
}

// Supports reports whether (role, conjClass, bundle) is supported by the v1 conjugation engine.
func Supports(role, conjClass string, bundle Bundle) bool {
	if _, err := validateBundleForRole(role, bundle); err != nil {
		return false
	}
	classRole, ok := supportedClassRoles[conjClass]
	if !ok || classRole != role {
		return false
	}
	_, err := resolveSteps(role, bundle)
	return err == nil
}

// Conjugate inflects (word, reading) for (role, conjClass, bundle) using the generated rule tables.
// It returns [ErrInvalidInput], [ErrUnsupportedBundle], or [ErrUnsupportedClass] on invalid inputs or rules.
func Conjugate(word, reading, role, conjClass string, bundle Bundle) (Result, error) {
	if word == "" || reading == "" || !utf8.ValidString(word) || !utf8.ValidString(reading) {
		return Result{}, fmt.Errorf("%w: word and reading must be non-empty valid UTF-8", ErrInvalidInput)
	}
	if _, err := validateBundleForRole(role, bundle); err != nil {
		return Result{}, err
	}
	classRole, ok := supportedClassRoles[conjClass]
	if !ok {
		return Result{}, fmt.Errorf("%w: %q", ErrUnsupportedClass, conjClass)
	}
	if classRole != role {
		return Result{}, fmt.Errorf("%w: class %q is not valid for role %q", ErrUnsupportedClass, conjClass, role)
	}

	steps, err := resolveSteps(role, bundle)
	if err != nil {
		return Result{}, err
	}

	curSurface := word
	curReading := reading
	curClass := conjClass

	for _, step := range steps {
		curSurface, curReading, curClass, err = applyRuleStep(curSurface, curReading, curClass, step)
		if err != nil {
			return Result{}, err
		}
	}

	return Result{
		Surface:  curSurface,
		Reading:  curReading,
		Segments: SplitFurigana(curSurface, curReading),
	}, nil
}

// resolveSteps selects the ordered conjugation step names for (role, bundle) from generated step branches.
func resolveSteps(role string, bundle Bundle) ([]string, error) {
	shapeBranches, ok := roleShapeSteps[role][bundle.Shape]
	if !ok {
		return nil, fmt.Errorf("%w: no step branches for (%s, %s)", ErrUnsupportedBundle, role, bundle.Shape)
	}
	for _, br := range shapeBranches {
		if !matchesCond(bundle, br.when) {
			continue
		}
		steps := make([]string, 0, len(br.steps))
		for _, item := range br.steps {
			if item.always != "" {
				steps = append(steps, item.always)
				continue
			}
			if matchesCond(bundle, item.cond) {
				steps = append(steps, item.step)
			} else if item.elseStep != "" {
				steps = append(steps, item.elseStep)
			}
		}
		return steps, nil
	}
	return nil, fmt.Errorf("%w: no matching step branch for (%s, %+v)", ErrUnsupportedBundle, role, bundle)
}

// matchesCond reports whether all feature key-value pairs in cond match b.
func matchesCond(b Bundle, cond map[string]string) bool {
	for k, v := range cond {
		if b.get(k) != v {
			return false
		}
	}
	return true
}

// applyRuleStep applies the first matching suffix rule for (currentClass, step) and returns the updated surface, reading, and next class.
func applyRuleStep(surface, reading, currentClass, step string) (string, string, string, error) {
	classRules, ok := conjugationRules[currentClass]
	if !ok {
		return "", "", "", fmt.Errorf("%w: missing rules for class %q", ErrUnsupportedClass, currentClass)
	}
	candidates, ok := classRules[step]
	if !ok || len(candidates) == 0 {
		return "", "", "", fmt.Errorf("%w: missing step %q for class %q", ErrUnsupportedClass, step, currentClass)
	}

	var chosen *ruleMatcher
	for i := range candidates {
		c := &candidates[i]
		if c.matchSurfaceSuffix == "" || strings.HasSuffix(surface, c.matchSurfaceSuffix) {
			chosen = c
			break
		}
	}
	if chosen == nil {
		return "", "", "", fmt.Errorf("%w: no matcher for surface %q (%s, %s)", ErrInvalidInput, surface, currentClass, step)
	}

	sRunes := []rune(surface)
	rRunes := []rune(reading)
	if len(sRunes) < chosen.stripSurface || len(rRunes) < chosen.stripReading {
		return "", "", "", fmt.Errorf("%w: (%q, %q) too short for strip (%d, %d)", ErrInvalidInput, surface, reading, chosen.stripSurface, chosen.stripReading)
	}

	newSurface := string(sRunes[:len(sRunes)-chosen.stripSurface]) + chosen.appendSurface
	newReading := string(rRunes[:len(rRunes)-chosen.stripReading]) + chosen.appendReading
	return newSurface, newReading, chosen.toClass, nil
}
