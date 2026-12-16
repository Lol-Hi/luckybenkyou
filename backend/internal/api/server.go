package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"net/http"
	"slices"

	"github.com/lol-hi/luckybenkyou/backend/internal/api/gen"
	"github.com/lol-hi/luckybenkyou/backend/internal/blanker"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/generator"
)

// Options configures HTTP router middleware.
type Options struct {
	AllowedOrigins []string
	Logger         *slog.Logger
}

// Server implements gen.StrictServerInterface backed by an in-memory content.Manager.
type Server struct {
	snapshots *content.Manager
	maxDepth  int
	logger    *slog.Logger
}

// NewServer creates a Server with the given snapshot manager, recursion depth bound, and logger.
func NewServer(snapshots *content.Manager, maxDepth int, logger *slog.Logger) *Server {
	if logger == nil {
		logger = slog.Default()
	}
	return &Server{
		snapshots: snapshots,
		maxDepth:  maxDepth,
		logger:    logger,
	}
}

// NewRouter mounts all OpenAPI endpoints and wraps them with logging, panic recovery, and CORS.
func NewRouter(srv *Server, opts Options) http.Handler {
	logger := opts.Logger
	if logger == nil {
		logger = srv.logger
	}
	strictHandler := gen.NewStrictHandlerWithOptions(srv, nil, gen.StrictHTTPServerOptions{
		RequestErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			writeProblem(w, http.StatusBadRequest, "Bad Request", err.Error(), r.URL.Path)
		},
		ResponseErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			logger.ErrorContext(r.Context(), "strict response error", "error", err)
			writeProblem(w, http.StatusInternalServerError, "Internal Server Error", "Internal server error", r.URL.Path)
		},
	})

	h := gen.Handler(strictHandler)
	h = CORS(opts.AllowedOrigins)(h)
	h = Recover(logger)(h)
	h = RequestLogger(logger)(h)
	return h
}

func problemDetails(status int, title, detail, instance string) gen.ProblemDetails {
	pd := gen.ProblemDetails{
		Type:   "about:blank",
		Title:  title,
		Status: status,
	}
	if detail != "" {
		pd.Detail = &detail
	}
	if instance != "" {
		pd.Instance = &instance
	}
	return pd
}

func writeProblem(w http.ResponseWriter, status int, title, detail, instance string) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(problemDetails(status, title, detail, instance))
}

// GetHealth handles GET /v1/health.
func (s *Server) GetHealth(_ context.Context, _ gen.GetHealthRequestObject) (gen.GetHealthResponseObject, error) {
	snap := s.snapshots.Current()
	if snap == nil {
		return gen.GetHealth503ApplicationProblemPlusJSONResponse{
			ServiceUnavailableApplicationProblemPlusJSONResponse: gen.ServiceUnavailableApplicationProblemPlusJSONResponse(
				problemDetails(http.StatusServiceUnavailable, "Service Unavailable", "Content snapshot not loaded", "/v1/health"),
			),
		}, nil
	}
	ver := snap.DatasetVersion
	return gen.GetHealth200JSONResponse{
		Status:         gen.Ok,
		DatasetVersion: &ver,
	}, nil
}

// GetMeta handles GET /v1/meta.
func (s *Server) GetMeta(_ context.Context, _ gen.GetMetaRequestObject) (gen.GetMetaResponseObject, error) {
	snap := s.snapshots.Current()
	if snap == nil {
		return gen.GetMeta503ApplicationProblemPlusJSONResponse{
			ServiceUnavailableApplicationProblemPlusJSONResponse: gen.ServiceUnavailableApplicationProblemPlusJSONResponse(
				problemDetails(http.StatusServiceUnavailable, "Service Unavailable", "Content snapshot not loaded", "/v1/meta"),
			),
		}, nil
	}

	levels := make([]gen.JLPTLevel, 0, len(snap.Levels))
	for _, lv := range snap.Levels {
		levels = append(levels, gen.JLPTLevel(lv))
	}
	topics := slices.Clone(snap.Topics)
	if topics == nil {
		topics = []string{}
	}

	return gen.GetMeta200JSONResponse{
		DatasetVersion: snap.DatasetVersion,
		Levels:         levels,
		Topics:         topics,
		QuizTypes:      []gen.QuizType{gen.Particle, gen.Form},
		QuizModes:      []gen.QuizMode{gen.MultipleChoice, gen.Typed},
	}, nil
}

// CreateQuiz handles POST /v1/quizzes.
func (s *Server) CreateQuiz(ctx context.Context, request gen.CreateQuizRequestObject) (gen.CreateQuizResponseObject, error) {
	snap := s.snapshots.Current()
	if snap == nil {
		return gen.CreateQuiz503ApplicationProblemPlusJSONResponse{
			ServiceUnavailableApplicationProblemPlusJSONResponse: gen.ServiceUnavailableApplicationProblemPlusJSONResponse(
				problemDetails(http.StatusServiceUnavailable, "Service Unavailable", "Content snapshot not loaded", "/v1/quizzes"),
			),
		}, nil
	}

	if request.Body == nil {
		return badRequestQuiz("Request body is required"), nil
	}
	req := request.Body

	if !isValidLevel(req.Level) {
		return badRequestQuiz(fmt.Sprintf("Invalid JLPT level %q", req.Level)), nil
	}
	if req.Count < 1 || req.Count > 20 {
		return badRequestQuiz("count must be between 1 and 20"), nil
	}

	mode := gen.MultipleChoice
	if req.Mode != nil {
		if *req.Mode != gen.MultipleChoice && *req.Mode != gen.Typed {
			return badRequestQuiz(fmt.Sprintf("Invalid quiz mode %q", *req.Mode)), nil
		}
		mode = *req.Mode
	}

	var quizTypes []string
	if req.QuizTypes != nil {
		for _, qt := range *req.QuizTypes {
			if qt != gen.Particle && qt != gen.Form {
				return badRequestQuiz(fmt.Sprintf("Invalid quiz_type %q", qt)), nil
			}
			quizTypes = append(quizTypes, string(qt))
		}
	}

	var topics []string
	if req.Topics != nil {
		topics = *req.Topics
	}

	var seed int64
	if req.Seed != nil {
		seed = *req.Seed
	} else {
		seed = int64(rand.Uint64() & 0x7fffffffffffffff)
	}

	generated, err := generator.Generate(snap, generator.Request{
		Level:     string(req.Level),
		Topics:    topics,
		QuizTypes: quizTypes,
		Count:     req.Count,
		Seed:      seed,
	}, s.maxDepth)
	if err != nil {
		if errors.Is(err, generator.ErrNoMatchingForms) {
			return gen.CreateQuiz404ApplicationProblemPlusJSONResponse{
				NotFoundApplicationProblemPlusJSONResponse: gen.NotFoundApplicationProblemPlusJSONResponse(
					problemDetails(http.StatusNotFound, "Not Found", "No matching grammar forms found for the requested filters", "/v1/quizzes"),
				),
			}, nil
		}
		s.logger.ErrorContext(ctx, "failed to generate quiz", "error", err)
		return gen.CreateQuiz500ApplicationProblemPlusJSONResponse{
			InternalErrorApplicationProblemPlusJSONResponse: gen.InternalErrorApplicationProblemPlusJSONResponse(
				problemDetails(http.StatusInternalServerError, "Internal Server Error", "Failed to generate quiz", "/v1/quizzes"),
			),
		}, nil
	}

	items := make([]gen.QuizItem, 0, len(generated))
	for _, gItem := range generated {
		bItem, err := blanker.Blank(snap, gItem, quizTypes, string(mode))
		if err != nil {
			s.logger.ErrorContext(ctx, "failed to blank quiz item", "form_id", gItem.Form.ID, "error", err)
			return gen.CreateQuiz500ApplicationProblemPlusJSONResponse{
				InternalErrorApplicationProblemPlusJSONResponse: gen.InternalErrorApplicationProblemPlusJSONResponse(
					problemDetails(http.StatusInternalServerError, "Internal Server Error", "Failed to build quiz blanks", "/v1/quizzes"),
				),
			}, nil
		}
		items = append(items, toAPIQuizItem(bItem))
	}

	return gen.CreateQuiz200JSONResponse{
		Id:             fmt.Sprintf("quiz_%d_%s", seed, snap.DatasetVersion),
		DatasetVersion: snap.DatasetVersion,
		Mode:           mode,
		Items:          items,
	}, nil
}

func badRequestQuiz(detail string) gen.CreateQuiz400ApplicationProblemPlusJSONResponse {
	return gen.CreateQuiz400ApplicationProblemPlusJSONResponse{
		BadRequestApplicationProblemPlusJSONResponse: gen.BadRequestApplicationProblemPlusJSONResponse(
			problemDetails(http.StatusBadRequest, "Bad Request", detail, "/v1/quizzes"),
		),
	}
}

func isValidLevel(lv gen.JLPTLevel) bool {
	switch lv {
	case gen.N5, gen.N4, gen.N3, gen.N2, gen.N1:
		return true
	default:
		return false
	}
}

func toAPIQuizItem(item blanker.BlankedItem) gen.QuizItem {
	segments := make([]gen.Segment, 0, len(item.Segments))
	for _, seg := range item.Segments {
		s := gen.Segment{Text: seg.Text}
		if seg.Ruby != "" {
			ruby := seg.Ruby
			s.Ruby = &ruby
		}
		if seg.BlankID != "" {
			bid := seg.BlankID
			s.BlankId = &bid
		}
		segments = append(segments, s)
	}

	blanks := make([]gen.Blank, 0, len(item.Blanks))
	for _, b := range item.Blanks {
		apiBlank := gen.Blank{
			Id:         b.ID,
			Type:       gen.QuizType(b.Type),
			Answer:     b.Answer,
			AnswerKana: b.AnswerKana,
		}
		if b.Hint != nil {
			apiBlank.Hint = &gen.BlankHint{
				DictionaryForm:    b.Hint.DictionaryForm,
				DictionaryReading: b.Hint.DictionaryReading,
				TargetLabel:       b.Hint.TargetLabel,
			}
		}
		if b.Choices != nil {
			choices := make([]gen.Choice, 0, len(b.Choices))
			for _, ch := range b.Choices {
				choices = append(choices, gen.Choice{
					Surface: ch.Surface,
					Reading: ch.Reading,
				})
			}
			apiBlank.Choices = &choices
		}
		blanks = append(blanks, apiBlank)
	}

	return gen.QuizItem{
		FormId:   item.FormID,
		Seed:     item.Seed,
		Segments: segments,
		Blanks:   blanks,
	}
}
