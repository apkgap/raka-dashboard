package httpserver

import "net/http"

// ---------------------------------------------------------------------------
// Payments ledger
// ---------------------------------------------------------------------------

func (s *Server) handlePaymentList(w http.ResponseWriter, r *http.Request) {
	params, paramErr := parsePaymentListParams(r, s.sales.loc)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}

	payload, err := s.sales.Payments(r.Context(), params)
	if err != nil {
		s.salesFailure(w, "list payments", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handlePaymentSummary(w http.ResponseWriter, r *http.Request) {
	window, paramErr := parsePaymentSummaryParams(r, s.sales.loc)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}

	payload, err := s.sales.PaymentSummary(r.Context(), paymentFilter{window: window})
	if err != nil {
		s.salesFailure(w, "payment summary", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}
