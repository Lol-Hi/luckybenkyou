package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"sync/atomic"
	"testing"
	"time"

	"github.com/aws/aws-lambda-go/events"
	"github.com/awslabs/aws-lambda-go-api-proxy/httpadapter"
	"github.com/lol-hi/luckybenkyou/backend/internal/api"
	"github.com/lol-hi/luckybenkyou/backend/internal/config"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/generator"
)

type stubSnapshotLoader struct {
	version string
	err     error
	calls   atomic.Int32
}

func (s *stubSnapshotLoader) LiveVersion(context.Context) (string, error) {
	s.calls.Add(1)
	if s.err != nil {
		return "", s.err
	}
	return s.version, nil
}

func (s *stubSnapshotLoader) LoadVersion(_ context.Context, version string) (*content.Snapshot, error) {
	if s.err != nil {
		return nil, s.err
	}
	return &content.Snapshot{DatasetVersion: version}, nil
}

func TestNewPoolConfig(t *testing.T) {
	t.Run("defaults MaxConns to 2", func(t *testing.T) {
		poolCfg, err := newPoolConfig(config.Config{
			DatabaseURL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
		})
		if err != nil {
			t.Fatalf("newPoolConfig error = %v", err)
		}
		if poolCfg.MaxConns != defaultLambdaDBMaxConns {
			t.Errorf("MaxConns = %d, want %d", poolCfg.MaxConns, defaultLambdaDBMaxConns)
		}
		if poolCfg.MaxConnIdleTime != time.Minute {
			t.Errorf("MaxConnIdleTime = %v, want 1m", poolCfg.MaxConnIdleTime)
		}
	})

	t.Run("honors explicit DBMaxConns", func(t *testing.T) {
		poolCfg, err := newPoolConfig(config.Config{
			DatabaseURL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
			DBMaxConns:  5,
		})
		if err != nil {
			t.Fatalf("newPoolConfig error = %v", err)
		}
		if poolCfg.MaxConns != 5 {
			t.Errorf("MaxConns = %d, want 5", poolCfg.MaxConns)
		}
	})
}

func TestLambdaAdapterHealthAndCORS(t *testing.T) {
	loader := &stubSnapshotLoader{version: "v20261217"}
	mgr := content.NewManager(loader, nil)
	srv := api.NewServer(mgr, generator.NestingPolicy{Default: generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1}}, nil)
	router := api.NewRouter(srv, api.Options{
		AllowedOrigins: []string{"https://luckybenkyou.vercel.app"},
	})
	adapter := httpadapter.NewV2(withLazyReload(mgr, 30*time.Second, nil, router))

	// GET /v1/health triggers lazy load and returns 200 + CORS header.
	resp, err := adapter.ProxyWithContext(context.Background(), events.APIGatewayV2HTTPRequest{
		Version: "2.0",
		RawPath: "/v1/health",
		Headers: map[string]string{
			"origin": "https://luckybenkyou.vercel.app",
		},
		RequestContext: events.APIGatewayV2HTTPRequestContext{
			HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{
				Method: http.MethodGet,
				Path:   "/v1/health",
			},
		},
	})
	if err != nil {
		t.Fatalf("ProxyWithContext GET error = %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /v1/health status = %d, want 200; body=%s", resp.StatusCode, resp.Body)
	}
	if got := resp.Headers["Access-Control-Allow-Origin"]; got != "https://luckybenkyou.vercel.app" {
		t.Errorf("Access-Control-Allow-Origin = %q, want https://luckybenkyou.vercel.app", got)
	}

	var body struct {
		Status         string `json:"status"`
		DatasetVersion string `json:"dataset_version"`
	}
	if err := json.Unmarshal([]byte(resp.Body), &body); err != nil {
		t.Fatalf("unmarshal health body: %v", err)
	}
	if body.Status != "ok" || body.DatasetVersion != "v20261217" {
		t.Errorf("health body = %+v, want status=ok dataset_version=v20261217", body)
	}

	// Second request within TTL does not hit loader again.
	if _, err := adapter.ProxyWithContext(context.Background(), events.APIGatewayV2HTTPRequest{
		Version: "2.0",
		RawPath: "/v1/health",
		RequestContext: events.APIGatewayV2HTTPRequestContext{
			HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{
				Method: http.MethodGet,
				Path:   "/v1/health",
			},
		},
	}); err != nil {
		t.Fatalf("second ProxyWithContext GET error = %v", err)
	}
	if loader.calls.Load() != 1 {
		t.Errorf("loader LiveVersion calls = %d, want 1", loader.calls.Load())
	}

	// OPTIONS preflight returns 204 with CORS headers.
	optResp, err := adapter.ProxyWithContext(context.Background(), events.APIGatewayV2HTTPRequest{
		Version: "2.0",
		RawPath: "/v1/quizzes",
		Headers: map[string]string{
			"origin": "https://luckybenkyou.vercel.app",
		},
		RequestContext: events.APIGatewayV2HTTPRequestContext{
			HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{
				Method: http.MethodOptions,
				Path:   "/v1/quizzes",
			},
		},
	})
	if err != nil {
		t.Fatalf("ProxyWithContext OPTIONS error = %v", err)
	}
	if optResp.StatusCode != http.StatusNoContent {
		t.Errorf("OPTIONS status = %d, want 204", optResp.StatusCode)
	}
	if got := optResp.Headers["Access-Control-Allow-Origin"]; got != "https://luckybenkyou.vercel.app" {
		t.Errorf("OPTIONS Access-Control-Allow-Origin = %q, want https://luckybenkyou.vercel.app", got)
	}
}

func TestLambdaAdapterReturns503WhenSnapshotUnavailable(t *testing.T) {
	loader := &stubSnapshotLoader{err: errors.New("db unavailable")}
	mgr := content.NewManager(loader, nil)
	srv := api.NewServer(mgr, generator.NestingPolicy{Default: generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1}}, nil)
	router := api.NewRouter(srv, api.Options{})
	adapter := httpadapter.NewV2(withLazyReload(mgr, 30*time.Second, nil, router))

	resp, err := adapter.ProxyWithContext(context.Background(), events.APIGatewayV2HTTPRequest{
		Version: "2.0",
		RawPath: "/v1/health",
		RequestContext: events.APIGatewayV2HTTPRequestContext{
			HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{
				Method: http.MethodGet,
				Path:   "/v1/health",
			},
		},
	})
	if err != nil {
		t.Fatalf("ProxyWithContext error = %v", err)
	}
	if resp.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", resp.StatusCode)
	}
}
