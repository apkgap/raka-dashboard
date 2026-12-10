package httpserver

import (
	"io"
	"log/slog"
	"net/http"
	"testing"

	"github.com/go-chi/chi/v5"

	"github.com/raka-gadget/raka-dashboard/backend/internal/config"
)

func testRouter(t *testing.T) chi.Routes {
	t.Helper()

	server := New(config.Config{}, nil, slog.New(slog.NewTextHandler(io.Discard, nil)))

	router, ok := server.routes().(chi.Routes)
	if !ok {
		t.Fatal("router does not implement chi.Routes")
	}
	return router
}

// TestRoutesRegisterContractSurface pins the route table of the CRM surface and
// proves the static /customers/merge route coexists with /customers/{id}.
func TestRoutesRegisterContractSurface(t *testing.T) {
	router := testRouter(t)

	registered := make(map[string]bool)
	err := chi.Walk(router, func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		registered[method+" "+route] = true
		return nil
	})
	if err != nil {
		t.Fatalf("walk routes: %v", err)
	}

	expected := []string{
		"GET /api/v1/dimensions",
		"GET /api/v1/customers",
		"GET /api/v1/customers/meta-fields",
		"GET /api/v1/customers/{id}",
		"POST /api/v1/customers",
		"PATCH /api/v1/customers/{id}",
		"DELETE /api/v1/customers/{id}",
		"PATCH /api/v1/customers/{id}/traits",
		"POST /api/v1/customers/merge",
		"GET /api/v1/orders",
		"GET /api/v1/orders/{id}",
		"POST /api/v1/orders",
		"GET /api/v1/payments",
		"GET /api/v1/payments/summary",
		"GET /api/v1/payments/series",
		"GET /api/v1/dispositions",
		"GET /api/v1/products",
		"GET /api/v1/products/facets",
		"GET /api/v1/products/{id}",
		"POST /api/v1/products",
		"PATCH /api/v1/products/{id}",
		"POST /api/v1/products/{id}/stock",
		"GET /api/v1/reports/summary",
		"GET /api/v1/reports/monthly",
		"GET /api/v1/reports/products",
		"GET /api/v1/reports/channels",
		"GET /api/v1/reports/grades",
		"GET /api/v1/reports/top-customers",
		"GET /api/v1/reports/histogram",
		"GET /api/v1/reports/sales-heatmap",
		"GET /api/v1/reports/customer-mix",
		"GET /api/v1/reports/product-mix",
		"GET /api/v1/workbook/reconciliations",
		"GET /api/v1/data-quality",
	}

	for _, pattern := range expected {
		if !registered[pattern] {
			t.Errorf("route not registered: %s", pattern)
		}
	}
}

// TestCustomerMetaFieldsIsNotCapturedByCustomerID proves the literal
// /customers/meta-fields path wins over the /customers/{id} wildcard, and that a
// numeric path still resolves to the detail route.
func TestCustomerMetaFieldsIsNotCapturedByCustomerID(t *testing.T) {
	router := testRouter(t)

	cases := []struct {
		method string
		path   string
		want   string
	}{
		{method: http.MethodGet, path: "/api/v1/customers/meta-fields", want: "/api/v1/customers/meta-fields"},
		{method: http.MethodGet, path: "/api/v1/customers/18", want: "/api/v1/customers/{id}"},
		{method: http.MethodPost, path: "/api/v1/customers", want: "/api/v1/customers"},
		{method: http.MethodPatch, path: "/api/v1/customers/18", want: "/api/v1/customers/{id}"},
		{method: http.MethodPatch, path: "/api/v1/customers/18/traits", want: "/api/v1/customers/{id}/traits"},
		{method: http.MethodDelete, path: "/api/v1/customers/18", want: "/api/v1/customers/{id}"},
	}

	for _, tc := range cases {
		t.Run(tc.method+" "+tc.path, func(t *testing.T) {
			routeContext := chi.NewRouteContext()
			if !router.Match(routeContext, tc.method, tc.path) {
				t.Fatalf("no route matched %s %s", tc.method, tc.path)
			}
			if got := routeContext.RoutePattern(); got != tc.want {
				t.Fatalf("expected %s to resolve to %s, got %s", tc.path, tc.want, got)
			}
		})
	}
}
