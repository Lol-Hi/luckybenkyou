// Command genrules generates rules_gen.go for package conjugation from spec/.
package main

import (
	"bytes"
	"flag"
	"fmt"
	"go/format"
	"os"
	"path/filepath"
	"slices"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"
)

type formsSpec struct {
	BundleIDOrder []string               `yaml:"bundle_id_order"`
	Features      map[string]featureYAML `yaml:"features"`
	RoleShapes    map[string]map[string]roleShapeYAML `yaml:"role_shapes"`
	Aliases       yaml.Node              `yaml:"aliases"`
}

type featureYAML struct {
	V1Supported []string          `yaml:"v1_supported"`
	IDTokens    map[string]string `yaml:"id_tokens"`
	Labels      map[string]string `yaml:"labels"`
}

type roleShapeYAML struct {
	Applicable []string          `yaml:"applicable"`
	Defaults   map[string]string `yaml:"defaults"`
}

type aliasEntry struct {
	Name     string
	Label    string
	Roles    []string
	Features map[string]string
}

type stepsSpec struct {
	RoleShapeSteps map[string]map[string][]stepBranchYAML `yaml:"role_shape_steps"`
}

type stepBranchYAML struct {
	When  map[string]string `yaml:"when"`
	Steps []stepItemYAML    `yaml:"steps"`
}

type stepItemYAML struct {
	Always string            `yaml:"always"`
	If     map[string]string `yaml:"if"`
	Step   string            `yaml:"step"`
	Else   string            `yaml:"else"`
}

type rulesSpec struct {
	SupportedClasses []string                               `yaml:"supported_classes"`
	Rules            map[string]map[string][]ruleMatcherYAML `yaml:"rules"`
}

type ruleMatcherYAML struct {
	MatchSurfaceSuffix string `yaml:"match_surface_suffix"`
	StripSurface       int    `yaml:"strip_surface"`
	AppendSurface      string `yaml:"append_surface"`
	StripReading       int    `yaml:"strip_reading"`
	AppendReading      string `yaml:"append_reading"`
	ToClass            string `yaml:"to_class"`
}

func main() {
	specDir := flag.String("spec", filepath.Join("..", "..", "..", "spec"), "path to spec directory")
	outPath := flag.String("out", "rules_gen.go", "output Go source file")
	flag.Parse()

	var forms formsSpec
	if err := readYAML(filepath.Join(*specDir, "forms.yaml"), &forms); err != nil {
		fatalf("read forms.yaml: %v", err)
	}

	var steps stepsSpec
	if err := readYAML(filepath.Join(*specDir, "conjugation", "steps.yaml"), &steps); err != nil {
		fatalf("read steps.yaml: %v", err)
	}

	var rules rulesSpec
	if err := readYAML(filepath.Join(*specDir, "conjugation", "rules.yaml"), &rules); err != nil {
		fatalf("read rules.yaml: %v", err)
	}

	aliases, err := decodeOrderedAliases(&forms.Aliases)
	if err != nil {
		fatalf("decode aliases: %v", err)
	}

	classRoles, err := inferAndValidateClassRoles(&forms, &steps, &rules)
	if err != nil {
		fatalf("validate spec: %v", err)
	}

	src, err := render(&forms, aliases, &steps, &rules, classRoles)
	if err != nil {
		fatalf("render: %v", err)
	}

	if err := os.WriteFile(*outPath, src, 0o644); err != nil {
		fatalf("write %s: %v", *outPath, err)
	}
}

func fatalf(formatStr string, args ...any) {
	fmt.Fprintf(os.Stderr, "genrules: "+formatStr+"\n", args...)
	os.Exit(1)
}

func readYAML(path string, dst any) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	return yaml.Unmarshal(data, dst)
}

// decodeOrderedAliases decodes the YAML aliases mapping node in declaration order
// so alias resolution preserves spec precedence.
func decodeOrderedAliases(node *yaml.Node) ([]aliasEntry, error) {
	if node.Kind != yaml.MappingNode {
		return nil, fmt.Errorf("expected mapping node for aliases, got kind %d", node.Kind)
	}
	out := make([]aliasEntry, 0, len(node.Content)/2)
	for i := 0; i+1 < len(node.Content); i += 2 {
		keyNode := node.Content[i]
		valNode := node.Content[i+1]
		var raw struct {
			Features map[string]string `yaml:"features"`
			Label    string            `yaml:"label"`
			Roles    []string          `yaml:"roles"`
		}
		if err := valNode.Decode(&raw); err != nil {
			return nil, fmt.Errorf("alias %q: %w", keyNode.Value, err)
		}
		out = append(out, aliasEntry{
			Name:     keyNode.Value,
			Label:    raw.Label,
			Roles:    raw.Roles,
			Features: raw.Features,
		})
	}
	return out, nil
}

// roleForClass infers the grammatical role name from a conjugation class prefix.
func roleForClass(conjClass string) string {
	switch {
	case strings.HasPrefix(conjClass, "adj-"):
		return "Adjective"
	case strings.HasPrefix(conjClass, "adv"):
		return "Adverb"
	case strings.HasPrefix(conjClass, "v"):
		return "Verb"
	default:
		return "Noun"
	}
}

// inferAndValidateClassRoles maps supported conjugation classes to roles and verifies
// that every role/shape in forms.yaml has corresponding step branches in steps.yaml.
func inferAndValidateClassRoles(forms *formsSpec, steps *stepsSpec, rules *rulesSpec) (map[string]string, error) {
	classRoles := make(map[string]string, len(rules.SupportedClasses))
	for _, cc := range rules.SupportedClasses {
		role := roleForClass(cc)
		if _, ok := forms.RoleShapes[role]; !ok {
			return nil, fmt.Errorf("class %q inferred role %q missing from role_shapes", cc, role)
		}
		if _, ok := steps.RoleShapeSteps[role]; !ok {
			return nil, fmt.Errorf("class %q inferred role %q missing from role_shape_steps", cc, role)
		}
		classRoles[cc] = role
	}
	// Verify every role in role_shapes has a matching step branch definition.
	for role, shapes := range forms.RoleShapes {
		roleSteps, ok := steps.RoleShapeSteps[role]
		if !ok {
			return nil, fmt.Errorf("role %q missing from steps.yaml", role)
		}
		for shape := range shapes {
			if _, ok := roleSteps[shape]; !ok {
				return nil, fmt.Errorf("(%s, %s) missing from steps.yaml", role, shape)
			}
		}
	}
	return classRoles, nil
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

// orderApplicable sorts applicable feature names according to the canonical bundle_id_order.
func orderApplicable(applicable, order []string) []string {
	idx := make(map[string]int, len(order))
	for i, f := range order {
		idx[f] = i
	}
	out := slices.Clone(applicable)
	sort.SliceStable(out, func(i, j int) bool {
		return idx[out[i]] < idx[out[j]]
	})
	return out
}

func writeStringSlice(buf *bytes.Buffer, items []string) {
	if len(items) == 0 {
		buf.WriteString("nil")
		return
	}
	buf.WriteString("[]string{")
	for i, s := range items {
		if i > 0 {
			buf.WriteString(", ")
		}
		fmt.Fprintf(buf, "%q", s)
	}
	buf.WriteString("}")
}

func writeStringMap(buf *bytes.Buffer, m map[string]string) {
	if len(m) == 0 {
		buf.WriteString("nil")
		return
	}
	buf.WriteString("map[string]string{")
	for i, k := range sortedKeys(m) {
		if i > 0 {
			buf.WriteString(", ")
		}
		fmt.Fprintf(buf, "%q: %q", k, m[k])
	}
	buf.WriteString("}")
}

// render formats the complete generated conjugation tables as gofmt-formatted Go source.
func render(
	forms *formsSpec,
	aliases []aliasEntry,
	steps *stepsSpec,
	rules *rulesSpec,
	classRoles map[string]string,
) ([]byte, error) {
	var b bytes.Buffer

	b.WriteString("// Code generated by genrules; DO NOT EDIT.\n\n")
	b.WriteString("package conjugation\n\n")

	b.WriteString(`type featureSpec struct {
	v1Supported []string
	idTokens    map[string]string
	tokenToVal  map[string]string
	labels      map[string]string
}

type roleShapeSpec struct {
	applicable []string
	defaults   map[string]string
}

type aliasSpec struct {
	name     string
	label    string
	roles    []string
	features map[string]string
}

type stepBranch struct {
	when  map[string]string
	steps []stepItem
}

type stepItem struct {
	always   string
	cond     map[string]string
	step     string
	elseStep string
}

type ruleMatcher struct {
	matchSurfaceSuffix string
	stripSurface       int
	appendSurface      string
	stripReading       int
	appendReading      string
	toClass            string
}

`)

	b.WriteString("var bundleIDOrder = ")
	writeStringSlice(&b, forms.BundleIDOrder)
	b.WriteString("\n\n")

	if err := writeFeatureSpecs(&b, forms.Features); err != nil {
		return nil, err
	}
	writeRoleShapeSpecs(&b, forms)
	writeAliasSpecs(&b, aliases)
	writeRoleShapeSteps(&b, steps.RoleShapeSteps)

	b.WriteString("var supportedClassRoles = ")
	writeStringMap(&b, classRoles)
	b.WriteString("\n\n")

	writeConjugationRules(&b, rules.Rules)

	formatted, err := format.Source(b.Bytes())
	if err != nil {
		return nil, fmt.Errorf("gofmt generated source: %w\n%s", err, b.String())
	}
	return formatted, nil
}

func writeFeatureSpecs(b *bytes.Buffer, features map[string]featureYAML) error {
	b.WriteString("var featureSpecs = map[string]featureSpec{\n")
	for _, fname := range sortedKeys(features) {
		f := features[fname]
		tokenToVal := make(map[string]string, len(f.V1Supported))
		v1IDTokens := make(map[string]string, len(f.V1Supported))
		v1Labels := make(map[string]string, len(f.V1Supported))
		for _, v := range f.V1Supported {
			tok, ok := f.IDTokens[v]
			if !ok {
				return fmt.Errorf("feature %q value %q missing id_token", fname, v)
			}
			tokenToVal[tok] = v
			v1IDTokens[v] = tok
			v1Labels[v] = f.Labels[v]
		}
		fmt.Fprintf(b, "\t%q: {\n", fname)
		b.WriteString("\t\tv1Supported: ")
		writeStringSlice(b, f.V1Supported)
		b.WriteString(",\n\t\tidTokens: ")
		writeStringMap(b, v1IDTokens)
		b.WriteString(",\n\t\ttokenToVal: ")
		writeStringMap(b, tokenToVal)
		b.WriteString(",\n\t\tlabels: ")
		writeStringMap(b, v1Labels)
		b.WriteString(",\n\t},\n")
	}
	b.WriteString("}\n\n")
	return nil
}

func writeRoleShapeSpecs(b *bytes.Buffer, forms *formsSpec) {
	b.WriteString("var roleShapeSpecs = map[string]map[string]roleShapeSpec{\n")
	for _, role := range sortedKeys(forms.RoleShapes) {
		shapes := forms.RoleShapes[role]
		fmt.Fprintf(b, "\t%q: {\n", role)
		for _, shape := range sortedKeys(shapes) {
			rs := shapes[shape]
			ordered := orderApplicable(rs.Applicable, forms.BundleIDOrder)
			fmt.Fprintf(b, "\t\t%q: {\n", shape)
			b.WriteString("\t\t\tapplicable: ")
			writeStringSlice(b, ordered)
			b.WriteString(",\n\t\t\tdefaults: ")
			writeStringMap(b, rs.Defaults)
			b.WriteString(",\n\t\t},\n")
		}
		b.WriteString("\t},\n")
	}
	b.WriteString("}\n\n")
}

func writeAliasSpecs(b *bytes.Buffer, aliases []aliasEntry) {
	b.WriteString("var aliasSpecs = []aliasSpec{\n")
	for _, a := range aliases {
		b.WriteString("\t{\n")
		fmt.Fprintf(b, "\t\tname: %q,\n", a.Name)
		fmt.Fprintf(b, "\t\tlabel: %q,\n", a.Label)
		b.WriteString("\t\troles: ")
		writeStringSlice(b, a.Roles)
		b.WriteString(",\n\t\tfeatures: ")
		writeStringMap(b, a.Features)
		b.WriteString(",\n\t},\n")
	}
	b.WriteString("}\n\n")
}

func writeRoleShapeSteps(b *bytes.Buffer, roleSteps map[string]map[string][]stepBranchYAML) {
	b.WriteString("var roleShapeSteps = map[string]map[string][]stepBranch{\n")
	for _, role := range sortedKeys(roleSteps) {
		shapes := roleSteps[role]
		fmt.Fprintf(b, "\t%q: {\n", role)
		for _, shape := range sortedKeys(shapes) {
			fmt.Fprintf(b, "\t\t%q: {\n", shape)
			for _, br := range shapes[shape] {
				writeStepBranch(b, br)
			}
			b.WriteString("\t\t},\n")
		}
		b.WriteString("\t},\n")
	}
	b.WriteString("}\n\n")
}

func writeStepBranch(b *bytes.Buffer, br stepBranchYAML) {
	b.WriteString("\t\t\t{\n")
	b.WriteString("\t\t\t\twhen: ")
	writeStringMap(b, br.When)
	b.WriteString(",\n\t\t\t\tsteps: []stepItem{\n")
	for _, it := range br.Steps {
		writeStepItem(b, it)
	}
	b.WriteString("\t\t\t\t},\n")
	b.WriteString("\t\t\t},\n")
}

func writeStepItem(b *bytes.Buffer, it stepItemYAML) {
	b.WriteString("\t\t\t\t\t{")
	if it.Always != "" {
		fmt.Fprintf(b, "always: %q", it.Always)
	} else {
		b.WriteString("cond: ")
		writeStringMap(b, it.If)
		fmt.Fprintf(b, ", step: %q", it.Step)
		if it.Else != "" {
			fmt.Fprintf(b, ", elseStep: %q", it.Else)
		}
	}
	b.WriteString("},\n")
}

func writeConjugationRules(b *bytes.Buffer, rules map[string]map[string][]ruleMatcherYAML) {
	b.WriteString("var conjugationRules = map[string]map[string][]ruleMatcher{\n")
	for _, className := range sortedKeys(rules) {
		stepMap := rules[className]
		fmt.Fprintf(b, "\t%q: {\n", className)
		for _, stepName := range sortedKeys(stepMap) {
			fmt.Fprintf(b, "\t\t%q: {\n", stepName)
			for _, m := range stepMap[stepName] {
				fmt.Fprintf(
					b,
					"\t\t\t{matchSurfaceSuffix: %q, stripSurface: %d, appendSurface: %q, stripReading: %d, appendReading: %q, toClass: %q},\n",
					m.MatchSurfaceSuffix,
					m.StripSurface,
					m.AppendSurface,
					m.StripReading,
					m.AppendReading,
					m.ToClass,
				)
			}
			b.WriteString("\t\t},\n")
		}
		b.WriteString("\t},\n")
	}
	b.WriteString("}\n")
}
