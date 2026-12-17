package api

import (
	"log/slog"
	"net/http"
	"net/url"
	"runtime/debug"
	"strings"
	"time"
)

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

// RequestLogger logs structured HTTP request summaries via log/slog.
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

// Recover catches panics in downstream handlers and returns a 500 application/problem+json response.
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

type originRule struct {
	exact      string
	scheme     string
	port       string
	hostPrefix string
	hostSuffix string
	isWildcard bool
}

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

func parseWildcardOriginRule(pattern string) (originRule, bool) {
	if strings.Count(pattern, "*") != 1 {
		return originRule{}, false
	}
	const placeholder = "wildcard-placeholder"
	u, err := url.Parse(strings.Replace(pattern, "*", placeholder, 1))
	if err != nil || u.Scheme == "" || u.Host == "" || u.Path != "" || u.RawQuery != "" || u.Fragment != "" {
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

func matchOrigin(origin string, rules []originRule) bool {
	for _, r := range rules {
		if !r.isWildcard {
			if origin == r.exact {
				return true
			}
			continue
		}
		u, err := url.Parse(origin)
		if err != nil || u.Scheme == "" || u.Host == "" || u.Path != "" || u.RawQuery != "" || u.Fragment != "" {
			continue
		}
		if strings.ToLower(u.Scheme) != r.scheme || u.Port() != r.port {
			continue
		}
		host := strings.ToLower(u.Hostname())
		if len(host) <= len(r.hostPrefix)+len(r.hostSuffix) {
			continue
		}
		if !strings.HasPrefix(host, r.hostPrefix) || !strings.HasSuffix(host, r.hostSuffix) {
			continue
		}
		middle := host[len(r.hostPrefix) : len(host)-len(r.hostSuffix)]
		if isSingleDNSLabel(middle) {
			return true
		}
	}
	return false
}

// CORS adds Cross-Origin Resource Sharing headers for configured origins and handles preflight OPTIONS requests.
func CORS(allowedOrigins []string) func(http.Handler) http.Handler {
	allowAll, rules := compileOriginRules(allowedOrigins)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if origin != "" {
				if allowAll {
					w.Header().Set("Access-Control-Allow-Origin", "*")
					w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
					w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
				} else if matchOrigin(origin, rules) {
					w.Header().Set("Access-Control-Allow-Origin", origin)
					w.Header().Add("Vary", "Origin")
					w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
					w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
				}
			}

			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
