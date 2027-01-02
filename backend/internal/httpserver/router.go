package httpserver

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

func (s *Server) routes() http.Handler {
	r := chi.NewRouter()

	r.Use(middleware.RequestID)
	// RealIP is deliberately absent: it rewrites RemoteAddr from the client's
	// own X-Forwarded-For, which made the per-IP login throttle trivially
	// bypassable. Behind a trusted proxy, set the header there instead.
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(30 * time.Second))
	r.Use(s.securityHeaders)
	r.Use(s.logRequests)

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   s.cfg.CORSAllowedOrigins,
		AllowedMethods:   []string{http.MethodGet, http.MethodPost, http.MethodPatch, http.MethodDelete, http.MethodOptions},
		AllowedHeaders:   []string{"Accept", "Content-Type", "X-CSRF-Token", "Idempotency-Key"},
		ExposedHeaders:   []string{"X-Request-Id", "Content-Disposition", "X-Margin-Redacted"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Telegram calls this directly: no session cookie, no CSRF. It authenticates
	// with the X-Telegram-Bot-Api-Secret-Token header instead, so it must stay
	// outside /api/v1 (and outside csrfProtect).
	r.Post("/telegram/webhook", s.handleTelegramWebhook)

	r.Get("/healthz", s.handleHealthz)
	r.Get("/media/products/{file}", s.handleProductImage)
	r.Get("/readyz", s.handleReadyz)
	r.Group(func(r chi.Router) {
		r.Use(s.requireAuth)
		r.Use(s.requireRole("owner", "admin", "manager"))
		r.Get("/media/attachments/{file}", s.handleAttachmentFile)
	})

	r.Route("/api/v1", func(r chi.Router) {
		r.Use(s.csrfProtect)

		r.Get("/auth/csrf", s.handleCSRF)
		r.Post("/auth/login", s.handleLogin)

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Get("/auth/me", s.handleMe)
			r.Get("/calendar", s.handleCalendar)
			r.Post("/calendar/notes", s.handleCalendarNote)
			r.Patch("/calendar/notes/{id}", s.handleCalendarNote)
			r.Delete("/calendar/notes/{id}", s.handleCalendarNote)
			r.Get("/calendar/reminders", s.handleListCalendarReminders)
			r.Post("/calendar/reminders", s.handleCreateCalendarReminder)
			r.Patch("/calendar/reminders/{id}", s.handleUpdateCalendarReminder)
			r.Delete("/calendar/reminders/{id}", s.handleDeleteCalendarReminder)
			r.Post("/auth/logout", s.handleLogout)
			r.Get("/auth/avatar", s.handleGetAvatar)
			r.Post("/auth/avatar", s.handleUploadAvatar)
			r.Delete("/auth/avatar", s.handleDeleteAvatar)
			r.Patch("/auth/profile", s.handleUpdateProfile)
			r.Post("/auth/password", s.handleChangePassword)
			r.Get("/auth/sessions", s.handleListSessions)
			r.Delete("/auth/sessions/{ref}", s.handleRevokeSession)
			r.Post("/auth/sessions/revoke-others", s.handleRevokeOtherSessions)
		})

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Use(s.requireRole("owner", "admin", "manager", "staff"))
			// PromptPay QR and payment settings are safe to share with staff (no cost/profit).
			r.Get("/payments/promptpay", s.handlePromptPayQR)
			r.Get("/settings/payment", s.handlePaymentSettings)
		})

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Use(s.requireRole("owner", "admin", "manager", "viewer"))
			// Cost and profit leave the API for the owner only: hiding the
			// column in the browser would still ship the number.
			r.Use(s.redactMargin)
			r.Get("/dimensions", s.handleDimensions)
			r.Get("/products", s.handleProductList)
			r.Get("/products/facets", s.handleProductFacets)
			r.Get("/products/lookup", s.handleProductLookup)
			r.Get("/products/{id}", s.handleProductDetail)
		})

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Use(s.requireRole("owner", "admin", "manager"))
			// Monthly financial breakdown (qty, revenue, cost, profit) is visible to owner, admin, and manager.
			r.Get("/reports/monthly", s.handleReportMonthly)
		})

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Use(s.requireRole("owner", "admin", "manager"))
			// Cost and profit leave the API for the owner only: hiding the
			// column in the browser would still ship the number.
			r.Use(s.redactMargin)
			r.Get("/reports/overview", s.handleOverview)
			r.Get("/workbook/sheets", s.handleWorkbookSheets)
			r.Get("/workbook/sheets/{id}", s.handleWorkbookSheet)

			r.Get("/customers", s.handleCustomerList)
			// The literal path is registered before /customers/{id} so chi keeps
			// it: meta-fields is a route, not a customer id.
			r.Get("/customers/meta-fields", s.handleCustomerMetaFields)
			r.Get("/customers/{id}", s.handleCustomerDetail)
			r.Get("/orders", s.handleOrderList)
			r.Get("/orders/{id}", s.handleOrderDetail)
			r.Get("/orders/{id}/attachments", s.handleOrderAttachmentList)
			// The literal path is registered before any /payments/{id} route
			// would be, so the summary is never read as an id.
			r.Get("/payments", s.handlePaymentList)
			r.Get("/payments/summary", s.handlePaymentSummary)
			// Same reason: the literal series path is registered before any
			// /payments/{id} route would be, so it is never read as an id.
			r.Get("/payments/series", s.handlePaymentSeries)
			r.Get("/dispositions", s.handleDispositions)
			r.Get("/reports/summary", s.handleReportSummary)
			r.Get("/reports/products", s.handleReportProducts)
			r.Get("/reports/channels", s.handleReportChannels)
			r.Get("/reports/grades", s.handleReportGrades)
			r.Get("/reports/top-customers", s.handleReportTopCustomers)
			r.Get("/reports/activity", s.handleReportActivity)
			r.Get("/reports/matrix", s.handleReportMatrix)
			r.Get("/reports/customers", s.handleReportCustomers)
			r.Get("/reports/payment-methods", s.handleReportPaymentMethods)
			r.Get("/reports/products/scatter", s.handleReportProductScatter)
			r.Get("/reports/conversion", s.handleReportConversion)
			r.Get("/reports/order-status", s.handleReportOrderStatus)
			r.Get("/reports/histogram", s.handleReportHistogram)
			r.Get("/reports/sales-heatmap", s.handleReportSalesHeatmap)
			// Per-screen statistics: one call per screen instead of stitching
			// list filters together in the browser.
			r.Get("/reports/customer-mix", s.handleReportCustomerMix)
			r.Get("/reports/customer-membership", s.handleReportCustomerMembership)
			r.Get("/reports/product-mix", s.handleReportProductMix)
			r.Get("/workbook/reconciliations", s.handleWorkbookReconciliations)
			r.Get("/data-quality", s.handleDataQuality)
			r.Get("/exports/{module}", s.handleExport)
			r.Get("/assistant/status", s.handleAssistantStatus)
			r.Post("/assistant/chat", s.handleAssistantChat)
			r.Post("/assistant/confirm", s.handleAssistantConfirm)
			r.Get("/assistant/conversations", s.handleListAssistantConversations)
			r.Get("/assistant/conversations/{id}", s.handleGetAssistantConversation)
			r.Delete("/assistant/conversations/{id}", s.handleDeleteAssistantConversation)
			r.Patch("/assistant/messages/{id}", s.handlePatchAssistantMessage)
			// Status only: the token itself is never exposed.
			r.Get("/notifications/telegram", s.handleTelegramStatus)
			r.Get("/notifications", s.handleListNotifications)
			r.Post("/notifications/read-all", s.handleMarkAllNotificationsRead)
			r.Post("/notifications/{id}/read", s.handleMarkNotificationRead)
			r.Get("/warranty-policy", s.handleGetWarrantyPolicy)
		})

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Use(s.requireRole("owner", "admin", "manager"))
			// Cost and profit leave the API for the owner only: hiding the
			// column in the browser would still ship the number.
			r.Use(s.redactMargin)
			r.Patch("/settings/payment", s.handlePaymentSettingsUpdate)
			r.Post("/dimensions/{group}", s.handleDimensionCreate)
			r.Patch("/dimensions/{group}/{id}", s.handleDimensionUpdate)
			r.Patch("/customers/{id}/traits", s.handleCustomerTraits)
			r.Post("/customers/merge", s.handleCustomerMerge)
			r.Post("/customers", s.handleCustomerCreate)
			r.Patch("/customers/{id}", s.handleCustomerUpdate)
			r.Post("/orders", s.handleOrderCreate)
			r.Patch("/orders/{id}", s.handleOrderUpdate)
			r.Post("/orders/{id}/attachments", s.handleOrderAttachmentUpload)
			r.Delete("/orders/{id}/attachments/{attachmentId}", s.handleOrderAttachmentDelete)
			r.Post("/products", s.handleProductCreate)
			r.Patch("/products/{id}", s.handleProductUpdate)
			r.Post("/products/{id}/stock", s.handleProductStock)
		})

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Use(s.requireRole("owner"))
			// Destructive deletes are strictly owner-only.
			r.Delete("/customers/{id}", s.handleCustomerDelete)
		})

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)
			r.Use(s.requireRole("owner", "admin"))
			// Cost and profit leave the API for the owner only: hiding the
			// column in the browser would still ship the number.
			r.Use(s.redactMargin)
			r.Get("/settings/telegram", s.handleGetTelegramSettings)
			r.Patch("/settings/telegram", s.handleUpdateTelegramSettings)
			r.Post("/notifications/telegram/test", s.handleTelegramTest)
			r.Post("/notifications/telegram/digest", s.handleTelegramDigest)
			r.Get("/settings/line", s.handleGetLineSettings)
			r.Patch("/settings/line", s.handleUpdateLineSettings)
			r.Post("/notifications/line/test", s.handleLineTest)
			r.Post("/notifications/line/digest", s.handleLineDigest)
			r.Get("/settings/assistant", s.handleGetAssistantSettings)
			r.Patch("/settings/assistant", s.handleUpdateAssistantSettings)
			r.Post("/settings/assistant/test", s.handleTestAssistantSettings)
			r.Patch("/settings/warranty", s.handleUpdateWarrantyPolicy)
			r.Post("/calendar/holidays", s.handleCalendarHolidayCreate)
			r.Delete("/calendar/holidays/{id}", s.handleCalendarHolidayDelete)
		})
	})

	r.NotFound(func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "not_found", "route not found")
	})
	r.MethodNotAllowed(func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "method not allowed")
	})

	return r
}
