package httpserver

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
)

// writeRequestError renders the requestError a params parser returned.
func writeRequestError(w http.ResponseWriter, paramErr *requestError) {
	if len(paramErr.fields) > 0 {
		writeErrorFields(w, http.StatusBadRequest, paramErr.code, paramErr.message, paramErr.fields)
		return
	}
	writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
}

// productFailure maps the service sentinels onto the contract error table and
// logs everything else.
func (s *Server) productFailure(w http.ResponseWriter, operation string, err error) {
	switch {
	case errors.Is(err, errProductNotFound):
		writeError(w, http.StatusNotFound, apiCodeProductNotFound, "product not found")
	case errors.Is(err, errSKUTaken):
		writeErrorFields(w, http.StatusConflict, apiCodeSKUTaken,
			"another product already uses this sku", map[string]string{"sku": "is already in use"})
	case errors.Is(err, errInsufficientStock):
		writeError(w, http.StatusConflict, apiCodeInsufficientStock,
			"the adjustment would take stock below zero and this product does not allow overselling")
	case errors.Is(err, errStockOutOfRange):
		writeErrorFields(w, http.StatusBadRequest, apiCodeInvalidField,
			"one or more fields are invalid", map[string]string{"qty_delta": "is outside the range this product can hold"})
	default:
		s.salesFailure(w, operation, err)
	}
}

func (s *Server) handleProductList(w http.ResponseWriter, r *http.Request) {
	params, paramErr := parseProductListParams(r)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}

	payload, err := s.products.Products(r.Context(), params)
	if err != nil {
		s.salesFailure(w, "list products", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleProductFacets(w http.ResponseWriter, r *http.Request) {
	payload, err := s.products.Facets(r.Context())
	if err != nil {
		s.salesFailure(w, "load product facets", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleProductDetail(w http.ResponseWriter, r *http.Request) {
	ref := chi.URLParam(r, "id")
	if ref == "" {
		writeError(w, http.StatusNotFound, apiCodeProductNotFound, "product not found")
		return
	}

	payload, err := s.products.ProductByRef(r.Context(), ref)
	if err != nil {
		s.productFailure(w, "load product", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleProductCreate(w http.ResponseWriter, r *http.Request) {
	fields, paramErr := parseProductFields(w, r)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}
	if problems := fields.validate(true); problems != nil {
		writeErrorFields(w, http.StatusBadRequest, apiCodeInvalidField,
			"one or more product fields are invalid", problems.fields)
		return
	}

	record, err := s.products.CreateProduct(r.Context(), fields, actorID(r.Context()))
	if err != nil {
		s.productFailure(w, "create product", err)
		return
	}
	writeData(w, http.StatusCreated, productPayload{Product: record})
}

func (s *Server) handleProductUpdate(w http.ResponseWriter, r *http.Request) {
	id, err := s.products.ResolveID(r.Context(), chi.URLParam(r, "id"))
	if err != nil {
		s.productFailure(w, "resolve product", err)
		return
	}

	fields, paramErr := parseProductFields(w, r)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}
	if problems := fields.validate(false); problems != nil {
		writeErrorFields(w, http.StatusBadRequest, apiCodeInvalidField,
			"one or more product fields are invalid", problems.fields)
		return
	}

	record, err := s.products.UpdateProduct(r.Context(), id, fields, actorID(r.Context()))
	if err != nil {
		s.productFailure(w, "update product", err)
		return
	}
	writeData(w, http.StatusOK, productPayload{Product: record})
}

func (s *Server) handleProductStock(w http.ResponseWriter, r *http.Request) {
	id, ok := pathIdentifier(r)
	if !ok {
		writeError(w, http.StatusNotFound, apiCodeProductNotFound, "product not found")
		return
	}

	qtyDelta, reason, paramErr := parseStockAdjustment(w, r)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}

	payload, err := s.products.AdjustStock(r.Context(), id, qtyDelta, reason, actorID(r.Context()))
	if err != nil {
		s.productFailure(w, "adjust product stock", err)
		return
	}
	writeData(w, http.StatusCreated, payload)
}
