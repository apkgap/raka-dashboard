package httpserver

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
)

// salesFailure logs the real cause and answers with the generic 500 the rest of
// the API uses.
func (s *Server) salesFailure(w http.ResponseWriter, operation string, err error) {
	s.log.Error(operation, "error", err)
	writeError(w, http.StatusInternalServerError, "internal_error", "could not complete the request")
}

func pathIdentifier(r *http.Request) (int64, bool) {
	value, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || value <= 0 {
		return 0, false
	}
	return value, true
}

// ---------------------------------------------------------------------------
// Dimensions
// ---------------------------------------------------------------------------

func (s *Server) handleDimensions(w http.ResponseWriter, r *http.Request) {
	payload, err := s.sales.Dimensions(r.Context())
	if err != nil {
		s.salesFailure(w, "load dimensions", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

func (s *Server) handleCustomerList(w http.ResponseWriter, r *http.Request) {
	params, paramErr := parseCustomerListParams(r)
	if paramErr != nil {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.Customers(r.Context(), params)
	if err != nil {
		s.salesFailure(w, "list customers", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleCustomerDetail(w http.ResponseWriter, r *http.Request) {
	id, err := s.sales.ResolveCustomerID(r.Context(), chi.URLParam(r, "id"))
	if err != nil {
		if errors.Is(err, errCustomerNotFound) {
			writeError(w, http.StatusNotFound, apiCodeCustomerNotFound, "customer not found")
			return
		}
		s.salesFailure(w, "resolve customer", err)
		return
	}

	payload, err := s.sales.Customer(r.Context(), id)
	if errors.Is(err, errCustomerNotFound) {
		writeError(w, http.StatusNotFound, apiCodeCustomerNotFound, "customer not found")
		return
	}
	if err != nil {
		s.salesFailure(w, "load customer", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleCustomerTraits(w http.ResponseWriter, r *http.Request) {
	id, err := s.sales.ResolveCustomerID(r.Context(), chi.URLParam(r, "id"))
	if err != nil {
		if errors.Is(err, errCustomerNotFound) {
			writeError(w, http.StatusNotFound, apiCodeCustomerNotFound, "customer not found")
			return
		}
		s.salesFailure(w, "resolve customer", err)
		return
	}

	patch, paramErr := parseTraitsPatch(w, r)
	if paramErr != nil {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	profile, err := s.sales.UpdateTraits(r.Context(), id, patch, actorID(r.Context()))
	if errors.Is(err, errCustomerNotFound) {
		writeError(w, http.StatusNotFound, apiCodeCustomerNotFound, "customer not found")
		return
	}
	var codeErr *unknownCodeError
	if errors.As(err, &codeErr) {
		writeError(w, http.StatusBadRequest, apiCodeInvalidCode, codeErr.Error())
		return
	}
	if err != nil {
		s.salesFailure(w, "update customer traits", err)
		return
	}
	writeData(w, http.StatusOK, profile)
}

func (s *Server) handleCustomerMerge(w http.ResponseWriter, r *http.Request) {
	var request mergeRequest
	if err := decodeJSON(w, r, &request); err != nil {
		writeError(w, http.StatusBadRequest, apiCodeInvalidJSON, "request body must be a JSON object with from_id and to_id")
		return
	}
	if request.FromID <= 0 || request.ToID <= 0 {
		writeError(w, http.StatusBadRequest, apiCodeInvalidCode, "from_id and to_id must be positive customer ids")
		return
	}
	if request.FromID == request.ToID {
		writeError(w, http.StatusBadRequest, apiCodeMergeSameCustomer, "cannot merge a customer into itself")
		return
	}

	result, err := s.sales.MergeCustomers(r.Context(), request.FromID, request.ToID, actorID(r.Context()))
	if errors.Is(err, errMergeHasOrders) {
		writeError(w, http.StatusConflict, apiCodeMergeHasOrders, "the source customer still owns orders")
		return
	}
	if errors.Is(err, errCustomerNotFound) {
		writeError(w, http.StatusNotFound, apiCodeCustomerNotFound, "customer not found")
		return
	}
	if err != nil {
		s.salesFailure(w, "merge customers", err)
		return
	}
	writeData(w, http.StatusOK, result)
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

func (s *Server) handleOrderList(w http.ResponseWriter, r *http.Request) {
	params, paramErr := parseOrderListParams(r, s.sales.loc)
	if paramErr != nil {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.Orders(r.Context(), params)
	if err != nil {
		s.salesFailure(w, "list orders", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleOrderDetail(w http.ResponseWriter, r *http.Request) {
	raw := chi.URLParam(r, "id")
	id, err := s.sales.ResolveOrderID(r.Context(), raw)
	if err != nil {
		if errors.Is(err, errOrderNotFound) {
			writeError(w, http.StatusNotFound, apiCodeOrderNotFound, "order not found")
			return
		}
		s.salesFailure(w, "resolve order", err)
		return
	}

	payload, err := s.sales.Order(r.Context(), id)
	if errors.Is(err, errOrderNotFound) {
		writeError(w, http.StatusNotFound, apiCodeOrderNotFound, "order not found")
		return
	}
	if err != nil {
		s.salesFailure(w, "load order", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleOrderCreate(w http.ResponseWriter, r *http.Request) {
	request, paramErr := parseOrderCreateRequest(w, r, s.sales.loc)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}

	actor := actorID(r.Context())
	payload, err := s.sales.CreateOrder(r.Context(), request, actor)
	if errors.Is(err, errCustomerNotFound) {
		writeError(w, http.StatusNotFound, apiCodeCustomerNotFound, "customer not found")
		return
	}
	var productErr *productNotFoundError
	if errors.As(err, &productErr) {
		writeError(w, http.StatusNotFound, apiCodeProductNotFound, productErr.Error())
		return
	}
	var fieldErr *orderFieldError
	if errors.As(err, &fieldErr) {
		writeErrorFields(w, http.StatusBadRequest, apiCodeInvalidField,
			"one or more order fields are invalid", fieldErr.fields)
		return
	}
	var requestErr *requestError
	if errors.As(err, &requestErr) {
		writeRequestError(w, requestErr)
		return
	}
	if err != nil {
		s.salesFailure(w, "create order", err)
		return
	}

	// The order is committed. The notification runs asynchronously, so the POS
	// still gets its 201 even when Telegram is unset, slow or broken.
	s.notifyNewOrder(payload.Order.Order, actor)

	writeData(w, http.StatusCreated, payload)
}

func (s *Server) handleOrderUpdate(w http.ResponseWriter, r *http.Request) {
	raw := chi.URLParam(r, "id")
	id, err := s.sales.ResolveOrderID(r.Context(), raw)
	if err != nil {
		if errors.Is(err, errOrderNotFound) {
			writeError(w, http.StatusNotFound, apiCodeOrderNotFound, "order not found")
			return
		}
		s.salesFailure(w, "resolve order", err)
		return
	}

	req, paramErr := parseOrderUpdateRequest(w, r)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}

	actor := actorID(r.Context())
	payload, err := s.sales.UpdateOrder(r.Context(), id, req, actor)
	if errors.Is(err, errOrderNotFound) {
		writeError(w, http.StatusNotFound, apiCodeOrderNotFound, "order not found")
		return
	}
	var requestErr *requestError
	if errors.As(err, &requestErr) {
		writeRequestError(w, requestErr)
		return
	}
	if err != nil {
		s.salesFailure(w, "update order", err)
		return
	}

	writeData(w, http.StatusOK, payload)
}

// ---------------------------------------------------------------------------
// Dispositions
// ---------------------------------------------------------------------------

func (s *Server) handleDispositions(w http.ResponseWriter, r *http.Request) {
	params, paramErr := parseDispositionListParams(r, s.sales.loc)
	if paramErr != nil {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.Dispositions(r.Context(), params)
	if err != nil {
		s.salesFailure(w, "list dispositions", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

func (s *Server) reportWindow(r *http.Request) (dateRange, bool, *requestError) {
	window, paramErr := parseDateRange(r.URL.Query(), s.sales.loc)
	return window, paramErr == nil, paramErr
}

func (s *Server) handleReportSummary(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	summary, err := s.sales.ReportSummary(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report summary", err)
		return
	}
	writeData(w, http.StatusOK, summary)
}

func (s *Server) handleReportMonthly(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	items, err := s.sales.ReportMonthly(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report monthly", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[monthlyPoint]{Items: items})
}

func (s *Server) handleReportProducts(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	items, err := s.sales.ReportProducts(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report products", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[productPoint]{Items: items})
}

func (s *Server) handleReportChannels(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	items, err := s.sales.ReportChannels(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report channels", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[channelPoint]{Items: items})
}

func (s *Server) handleReportGrades(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	items, err := s.sales.ReportGrades(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report grades", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[gradePoint]{Items: items})
}

func (s *Server) handleReportTopCustomers(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	items, err := s.sales.ReportTopCustomers(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report top customers", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[topCustomerPoint]{Items: items})
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

func (s *Server) handleWorkbookReconciliations(w http.ResponseWriter, r *http.Request) {
	payload, err := s.sales.Reconciliations(r.Context())
	if err != nil {
		s.salesFailure(w, "load workbook reconciliations", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleDataQuality(w http.ResponseWriter, r *http.Request) {
	payload, err := s.sales.DataQuality(r.Context())
	if err != nil {
		s.salesFailure(w, "load data quality", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}
