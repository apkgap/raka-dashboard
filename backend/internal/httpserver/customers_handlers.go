package httpserver

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
)

// customerFailure maps the customer sentinels onto the contract error table and
// logs everything else.
func (s *Server) customerFailure(w http.ResponseWriter, operation string, err error) {
	switch {
	case errors.Is(err, errCustomerNotFound):
		writeError(w, http.StatusNotFound, apiCodeCustomerNotFound, "customer not found")
	case errors.Is(err, errCustomerHasOrders):
		writeError(w, http.StatusConflict, apiCodeCustomerHasOrders, "the customer still owns orders")
	default:
		s.salesFailure(w, operation, err)
	}
}

func (s *Server) handleCustomerMetaFields(w http.ResponseWriter, r *http.Request) {
	fields, err := s.sales.MetaFields(r.Context())
	if err != nil {
		s.salesFailure(w, "load customer meta fields", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[customerMetaFieldPayload]{Items: fields})
}

func (s *Server) handleCustomerCreate(w http.ResponseWriter, r *http.Request) {
	fields, registry, ok := s.customerWriteRequest(w, r, true)
	if !ok {
		return
	}

	profile, err := s.sales.CreateCustomer(r.Context(), fields, registry, actorID(r.Context()))
	if err != nil {
		s.customerFailure(w, "create customer", err)
		return
	}
	writeData(w, http.StatusCreated, customerPayload{Customer: profile})
}

func (s *Server) handleCustomerUpdate(w http.ResponseWriter, r *http.Request) {
	id, err := s.sales.ResolveCustomerID(r.Context(), chi.URLParam(r, "id"))
	if err != nil {
		s.customerFailure(w, "resolve customer", err)
		return
	}

	fields, registry, ok := s.customerWriteRequest(w, r, false)
	if !ok {
		return
	}

	profile, err := s.sales.UpdateCustomer(r.Context(), id, fields, registry, actorID(r.Context()))
	if err != nil {
		s.customerFailure(w, "update customer", err)
		return
	}
	writeData(w, http.StatusOK, customerPayload{Customer: profile})
}

func (s *Server) handleCustomerDelete(w http.ResponseWriter, r *http.Request) {
	id, err := s.sales.ResolveCustomerID(r.Context(), chi.URLParam(r, "id"))
	if err != nil {
		s.customerFailure(w, "resolve customer", err)
		return
	}

	if err := s.sales.DeleteCustomer(r.Context(), id, actorID(r.Context())); err != nil {
		s.customerFailure(w, "delete customer", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// customerWriteRequest decodes and validates a POST or PATCH body against the
// meta registry, answering the 400 itself when something is wrong.
func (s *Server) customerWriteRequest(w http.ResponseWriter, r *http.Request, creating bool) (customerFields, metaRegistry, bool) {
	fields, paramErr := parseCustomerFields(w, r)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return customerFields{}, metaRegistry{}, false
	}

	registry, err := s.sales.MetaFieldRegistry(r.Context())
	if err != nil {
		s.salesFailure(w, "load customer meta fields", err)
		return customerFields{}, metaRegistry{}, false
	}

	problems, missing := fields.validate(creating, registry)
	if problems != nil {
		writeErrorFields(w, http.StatusBadRequest, apiCodeInvalidField,
			"one or more customer fields are invalid", problems.fields)
		return customerFields{}, metaRegistry{}, false
	}
	if len(missing) > 0 {
		required := make(map[string]string, len(missing))
		for _, key := range missing {
			required[key] = "is required"
		}
		writeErrorFields(w, http.StatusBadRequest, apiCodeMetaFieldRequired,
			"required meta fields are missing", required)
		return customerFields{}, metaRegistry{}, false
	}

	return fields, registry, true
}
