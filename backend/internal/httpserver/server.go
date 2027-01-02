package httpserver

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
	"github.com/raka-gadget/raka-dashboard/backend/internal/config"
	"github.com/raka-gadget/raka-dashboard/backend/internal/db"
	"github.com/raka-gadget/raka-dashboard/backend/internal/notify"
	"github.com/raka-gadget/raka-dashboard/backend/internal/report"
)

type Server struct {
	cfg          config.Config
	pool         *pgxpool.Pool
	queries      *db.Queries
	auth         *auth.Service
	report       *report.Service
	sales        *salesService
	products     *productService
	telegram     *notify.Telegram
	log          *slog.Logger
	loginLimiter *rateLimiter
	router       http.Handler
}

func New(cfg config.Config, pool *pgxpool.Pool, logger *slog.Logger) *Server {
	queries := db.New(pool)

	server := &Server{
		cfg:          cfg,
		pool:         pool,
		queries:      queries,
		auth:         auth.NewService(queries, cfg.SessionTTL),
		report:       report.NewService(queries),
		sales:        newSalesService(pool),
		products:     newProductService(pool),
		telegram:     notify.NewTelegram(cfg.TelegramBotToken, cfg.TelegramChatID),
		log:          logger,
		loginLimiter: newRateLimiter(5, 15*time.Minute),
	}
	server.router = server.routes()
	server.startTelegramDigestScheduler()
	return server
}

func (s *Server) Handler() http.Handler {
	return s.router
}
