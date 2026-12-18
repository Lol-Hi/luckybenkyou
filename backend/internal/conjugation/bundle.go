package conjugation

import (
	"errors"
	"fmt"
	"slices"
	"strings"
)

var (
	// ErrUnsupportedClass indicates a conjugation class unknown or incompatible with the role.
	ErrUnsupportedClass = errors.New("unsupported conjugation class")
	// ErrUnsupportedBundle indicates a feature bundle or role-shape combination unsupported in v1.
	ErrUnsupportedBundle = errors.New("unsupported feature bundle")
	// ErrInvalidInput indicates malformed word or reading input (e.g. empty or shorter than rule strip length).
	ErrInvalidInput = errors.New("invalid conjugation input")
)

// Bundle represents a resolved morphological feature bundle for an inflectable role.
type Bundle struct {
	Shape      string `json:"shape"`
	Tense      string `json:"tense,omitempty"`
	Polarity   string `json:"polarity,omitempty"`
	Politeness string `json:"politeness,omitempty"`
	Voice      string `json:"voice,omitempty"`
}

func (b Bundle) get(feat string) string {
	switch feat {
	case "shape":
		return b.Shape
	case "tense":
		return b.Tense
	case "polarity":
		return b.Polarity
	case "politeness":
		return b.Politeness
	case "voice":
		return b.Voice
	default:
		return ""
	}
}

func (b *Bundle) set(feat, val string) {
	switch feat {
	case "shape":
		b.Shape = val
	case "tense":
		b.Tense = val
	case "polarity":
		b.Polarity = val
	case "politeness":
		b.Politeness = val
	case "voice":
		b.Voice = val
	}
}

// validateBundleForRole verifies that b's shape and applicable feature values are valid for role in v1.
// It returns [ErrUnsupportedBundle] if any feature is missing, disallowed, or unsupported.
func validateBundleForRole(role string, b Bundle) (roleShapeSpec, error) {
	shapes, ok := roleShapeSpecs[role]
	if !ok {
		return roleShapeSpec{}, fmt.Errorf("%w: unknown role %q", ErrUnsupportedBundle, role)
	}
	if !slices.Contains(featureSpecs["shape"].v1Supported, b.Shape) {
		return roleShapeSpec{}, fmt.Errorf("%w: unsupported shape %q", ErrUnsupportedBundle, b.Shape)
	}
	rs, ok := shapes[b.Shape]
	if !ok {
		return roleShapeSpec{}, fmt.Errorf("%w: shape %q not allowed for role %q", ErrUnsupportedBundle, b.Shape, role)
	}

	for _, feat := range bundleIDOrder {
		if feat == "shape" {
			continue
		}
		val := b.get(feat)
		isApplicable := slices.Contains(rs.applicable, feat)
		if !isApplicable {
			if val != "" {
				return roleShapeSpec{}, fmt.Errorf("%w: feature %q=%q not applicable to (%s, %s)", ErrUnsupportedBundle, feat, val, role, b.Shape)
			}
			continue
		}
		if val == "" {
			return roleShapeSpec{}, fmt.Errorf("%w: missing applicable feature %q for (%s, %s)", ErrUnsupportedBundle, feat, role, b.Shape)
		}
		if !slices.Contains(featureSpecs[feat].v1Supported, val) {
			return roleShapeSpec{}, fmt.Errorf("%w: unsupported value %q=%q", ErrUnsupportedBundle, feat, val)
		}
	}

	return rs, nil
}

// ParseBundleID parses a canonical dot-separated bundle ID (e.g. "pred.nonpast.aff.plain.active")
// for role into a validated [Bundle]. It returns [ErrUnsupportedBundle] on malformed or unsupported IDs.
func ParseBundleID(role, bundleID string) (Bundle, error) {
	if bundleID == "" {
		return Bundle{}, fmt.Errorf("%w: empty bundle id", ErrUnsupportedBundle)
	}
	shapes, ok := roleShapeSpecs[role]
	if !ok {
		return Bundle{}, fmt.Errorf("%w: unknown role %q", ErrUnsupportedBundle, role)
	}

	parts := strings.Split(bundleID, ".")
	shape, ok := featureSpecs["shape"].tokenToVal[parts[0]]
	if !ok {
		return Bundle{}, fmt.Errorf("%w: unknown shape token %q in %q", ErrUnsupportedBundle, parts[0], bundleID)
	}
	rs, ok := shapes[shape]
	if !ok {
		return Bundle{}, fmt.Errorf("%w: shape %q not allowed for role %q", ErrUnsupportedBundle, shape, role)
	}
	if len(parts) != 1+len(rs.applicable) {
		return Bundle{}, fmt.Errorf("%w: bundle %q for (%s, %s) expected %d parts, got %d", ErrUnsupportedBundle, bundleID, role, shape, 1+len(rs.applicable), len(parts))
	}

	b := Bundle{Shape: shape}
	for i, feat := range rs.applicable {
		tok := parts[1+i]
		val, ok := featureSpecs[feat].tokenToVal[tok]
		if !ok {
			return Bundle{}, fmt.Errorf("%w: unsupported token %q for feature %q in %q", ErrUnsupportedBundle, tok, feat, bundleID)
		}
		b.set(feat, val)
	}
	return b, nil
}

// ID formats the [Bundle] as a canonical dot-separated bundle ID for role.
// It returns [ErrUnsupportedBundle] when the bundle is invalid for role.
func (b Bundle) ID(role string) (string, error) {
	rs, err := validateBundleForRole(role, b)
	if err != nil {
		return "", err
	}

	parts := make([]string, 0, 1+len(rs.applicable))
	parts = append(parts, featureSpecs["shape"].idTokens[b.Shape])
	for _, feat := range bundleIDOrder {
		if feat == "shape" || !slices.Contains(rs.applicable, feat) {
			continue
		}
		val := b.get(feat)
		tok, ok := featureSpecs[feat].idTokens[val]
		if !ok {
			return "", fmt.Errorf("%w: missing id token for %s=%q", ErrUnsupportedBundle, feat, val)
		}
		parts = append(parts, tok)
	}
	return strings.Join(parts, "."), nil
}

// resolveAliasForRole expands an alias spec into a full [Bundle] for role using role-shape defaults.
func resolveAliasForRole(role string, a aliasSpec) (Bundle, bool) {
	if len(a.roles) > 0 && !slices.Contains(a.roles, role) {
		return Bundle{}, false
	}
	shape, ok := a.features["shape"]
	if !ok {
		return Bundle{}, false
	}
	shapes, ok := roleShapeSpecs[role]
	if !ok {
		return Bundle{}, false
	}
	rs, ok := shapes[shape]
	if !ok {
		return Bundle{}, false
	}

	b := Bundle{Shape: shape}
	for _, feat := range rs.applicable {
		if v, ok := a.features[feat]; ok {
			b.set(feat, v)
		} else {
			b.set(feat, rs.defaults[feat])
		}
	}
	for k := range a.features {
		if k != "shape" && !slices.Contains(rs.applicable, k) {
			return Bundle{}, false
		}
	}
	return b, true
}

// HintLabel returns the human-readable hint label for (role, bundle),
// preferring alias if it resolves to bundle for role, or falling back to
// a matching spec alias or ' · '-joined non-default feature labels.
// It returns an empty string when bundle is invalid for role.
func HintLabel(role string, bundle Bundle, alias string) string {
	rs, err := validateBundleForRole(role, bundle)
	if err != nil {
		return ""
	}

	if lbl := findExactAliasLabel(role, bundle, alias); lbl != "" {
		return lbl
	}
	if lbl := findBestAliasLabel(role, bundle); lbl != "" {
		return lbl
	}
	return composeFeatureLabel(rs, bundle)
}

// findExactAliasLabel returns the label for alias if it exists and resolves to bundle for role.
func findExactAliasLabel(role string, bundle Bundle, alias string) string {
	if alias == "" {
		return ""
	}
	for _, a := range aliasSpecs {
		if a.name != alias {
			continue
		}
		if resolved, ok := resolveAliasForRole(role, a); ok && resolved == bundle {
			return a.label
		}
	}
	return ""
}

// findBestAliasLabel finds the most specific alias (by feature count) that resolves to bundle for role.
func findBestAliasLabel(role string, bundle Bundle) string {
	bestScore := -1
	bestLabel := ""
	for _, a := range aliasSpecs {
		resolved, ok := resolveAliasForRole(role, a)
		if !ok || resolved != bundle {
			continue
		}
		if len(a.features) > bestScore {
			bestScore = len(a.features)
			bestLabel = a.label
		}
	}
	return bestLabel
}

// composeFeatureLabel builds a fallback hint label by joining non-default feature labels with " · ".
func composeFeatureLabel(rs roleShapeSpec, bundle Bundle) string {
	var parts []string
	if bundle.Shape != "predicative" {
		if lbl := featureSpecs["shape"].labels[bundle.Shape]; lbl != "" {
			parts = append(parts, lbl)
		}
	}
	for _, feat := range bundleIDOrder {
		if feat == "shape" || !slices.Contains(rs.applicable, feat) {
			continue
		}
		val := bundle.get(feat)
		if val == rs.defaults[feat] {
			continue
		}
		if lbl := featureSpecs[feat].labels[val]; lbl != "" {
			parts = append(parts, lbl)
		}
	}
	if len(parts) == 0 {
		return featureSpecs["shape"].labels[bundle.Shape]
	}
	return strings.Join(parts, " · ")
}
