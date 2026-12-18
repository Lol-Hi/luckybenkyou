package api

import (
	"log/slog"
	"net/http"
	"net/url"
	"runtime/debug"
	"strings"
	"time"
)

// statusRecorder wraps an http.ResponseWriter to capture the first status code and total bytes written.
type statusRecorder struct {
	http.ResponseWriter
	status int
	bytes  int
	wrote  bool
}

func (sr *statusRecorder) WriteHeader(code int) {
	if !sr.wrote {
		sr.status = code
		sr.wrote = true
	}
	sr.ResponseWriter.WriteHeader(code)
}

func (sr *statusRecorder) Write(b []byte) (int, error) {
	if !sr.wrote {
		sr.status = http.StatusOK
		sr.wrote = true
	}
	n, err := sr.ResponseWriter.Write(b)
	sr.bytes += n
	return n, err
}

// RequestLogger returns middleware that logs structured HTTP request summaries via log/slog.
// It falls back to slog.Default when logger is nil.
func RequestLogger(logger *slog.Logger) func(http.Handler) http.Handler {
	if logger == nil {
		logger = slog.Default()
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(rec, r)
			logger.InfoContext(r.Context(), "http request",
				"method", r.Method,
				"path", r.URL.Path,
				"status", rec.status,
				"bytes", rec.bytes,
				"duration_ms", time.Since(start).Milliseconds(),
			)
		})
	}
}

// Recover returns middleware that catches panics in downstream handlers, logs a stack trace,
// and writes a 500 application/problem+json response. It falls back to slog.Default when logger is nil.
func Recover(logger *slog.Logger) func(http.Handler) http.Handler {
	if logger == nil {
		logger = slog.Default()
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if rec := recover(); rec != nil {
					logger.ErrorContext(r.Context(), "panic recovered",
						"panic", rec,
						"stack", string(debug.Stack()),
					)
					writeProblem(w, http.StatusInternalServerError, "Internal Server Error", "Unexpected internal error", r.URL.Path)
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}

const (
	corsAllowedMethods = "GET, POST, OPTIONS"
	corsAllowedHeaders = "Content-Type, Authorization"
)

type originRule struct {
	exact      string
	scheme     string
	port       string
	hostPrefix string
	hostSuffix string
	isWildcard bool
}

// compileOriginRules parses configured CORS origin strings into exact or single-wildcard rules.
// It returns allowAll=true when "*" is present.
func compileOriginRules(allowedOrigins []string) (bool, []originRule) {
	rules := make([]originRule, 0, len(allowedOrigins))
	for _, raw := range allowedOrigins {
		pattern := strings.TrimSpace(raw)
		if pattern == "" {
			continue
		}
		if pattern == "*" {
			return true, nil
		}
		if rule, ok := parseWildcardOriginRule(pattern); ok {
			rules = append(rules, rule)
			continue
		}
		rules = append(rules, originRule{exact: pattern})
	}
	return false, rules
}

// parseOriginURL parses raw as a bare scheme://host[:port] origin without path, query, or fragment.
func parseOriginURL(raw string) (*url.URL, bool) {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme == "" || u.Host == "" || u.Path != "" || u.RawQuery != "" || u.Fragment != "" {
		return nil, false
	}
	return u, true
}

// parseWildcardOriginRule parses an origin pattern containing a single "*" host wildcard.
func parseWildcardOriginRule(pattern string) (originRule, bool) {
	if strings.Count(pattern, "*") != 1 {
		return originRule{}, false
	}
	const placeholder = "wildcard-placeholder"
	u, ok := parseOriginURL(strings.Replace(pattern, "*", placeholder, 1))
	if !ok {
		return originRule{}, false
	}
	host := strings.ToLower(u.Hostname())
	prefix, suffix, found := strings.Cut(host, placeholder)
	if !found {
		return originRule{}, false
	}
	return originRule{
		scheme:     strings.ToLower(u.Scheme),
		port:       u.Port(),
		hostPrefix: prefix,
		hostSuffix: suffix,
		isWildcard: true,
	}, true
}

// isSingleDNSLabel reports whether s is a non-empty lowercase alphanumeric/hyphen DNS label without dots.
func isSingleDNSLabel(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		c := s[i]
		isValid := (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-'
		if !isValid {
			return false
		}
	}
	return true
}

// matchOrigin reports whether origin satisfies any exact or wildcard rule in rules.
func matchOrigin(origin string, rules []originRule) bool {
	parsed, parsedOK := parseOriginURL(origin)
	for _, r := range rules {
		if !r.isWildcard && origin == r.exact {
			return true
		}
		if r.isWildcard && parsedOK && matchWildcardOrigin(parsed, r) {
			return true
		}
	}
	return false
}

// matchWildcardOrigin checks that u matches r's scheme, port, host affixes, and single-label wildcard constraint.
func matchWildcardOrigin(u *url.URL, r originRule) bool {
	if strings.ToLower(u.Scheme) != r.scheme || u.Port() != r.port {
		return false
	}
	host := strings.ToLower(u.Hostname())
	if len(host) <= len(r.hostPrefix)+len(r.hostSuffix) {
		return false
	}
	if !strings.HasPrefix(host, r.hostPrefix) || !strings.HasSuffix(host, r.hostSuffix) {
		return false
	}
	middle := host[len(r.hostPrefix) : len(host)-len(r.hostSuffix)]
	return isSingleDNSLabel(middle)
}

// resolveAllowedOrigin returns the Access-Control-Allow-Origin header value and whether Vary: Origin is required.
func resolveAllowedOrigin(origin string, allowAll bool, rules []originRule) (allowed string, vary bool) {
	if origin == "" {
		return "", false
	}
	if allowAll {
		return "*", false
	}
	if matchOrigin(origin, rules) {
		return origin, true
	}
	return "", false
}

// CORS returns middleware that sets Cross-Origin Resource Sharing headers for matching origins
// and terminates preflight OPTIONS requests with 204 No Content.
func CORS(allowedOrigins []string) func(http.Handler) http.Handler {
	allowAll, rules := compileOriginRules(allowedOrigins)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if allowed, vary := resolveAllowedOrigin(r.Header.Get("Origin"), allowAll, rules); allowed != "" {
				w.Header().Set("Access-Control-Allow-Origin", allowed)
				if vary {
					w.Header().Add("Vary", "Origin")
				}
				w.Header().Set("Access-Control-Allow-Methods", corsAllowedMethods)
				w.Header().Set("Access-Control-Allow-Headers", corsAllowedHeaders)
			}

			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
