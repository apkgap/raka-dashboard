package report

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/raka-gadget/raka-dashboard/backend/internal/db"
)

type Service struct {
	queries *db.Queries
}

type Overview struct {
	From               string        `json:"from"`
	To                 string        `json:"to"`
	RevenueSatang      int64         `json:"revenue_satang"`
	OrdersCount        int64         `json:"orders_count"`
	AverageOrderSatang int64         `json:"average_order_satang"`
	PendingShipments   int64         `json:"pending_shipments"`
	SalesSeries        []SalesPoint  `json:"sales_series"`
	RecentOrders       []RecentOrder `json:"recent_orders"`
}

type SalesPoint struct {
	Date          string `json:"date"`
	RevenueSatang int64  `json:"revenue_satang"`
	OrdersCount   int64  `json:"orders_count"`
	UnitsSold     int64  `json:"units_sold"`
}

type RecentOrder struct {
	ID            int64  `json:"id"`
	OrderNo       string `json:"order_no"`
	CustomerName  string `json:"customer_name"`
	SaleDate      string `json:"sale_date"`
	TotalSatang   int64  `json:"total_satang"`
	Status        string `json:"status"`
	PaymentStatus string `json:"payment_status"`
}

func NewService(queries *db.Queries) *Service {
	return &Service{queries: queries}
}

func (s *Service) Overview(ctx context.Context, from, to time.Time) (*Overview, error) {
	fromDate := pgtype.Date{Time: from, Valid: true}
	toDate := pgtype.Date{Time: to, Valid: true}

	totals, err := s.queries.OverviewTotals(ctx, &db.OverviewTotalsParams{
		Column1: fromDate,
		Column2: toDate,
	})
	if err != nil {
		return nil, fmt.Errorf("overview totals: %w", err)
	}

	seriesRows, err := s.queries.SalesSeries(ctx, &db.SalesSeriesParams{
		Column1: fromDate,
		Column2: toDate,
	})
	if err != nil {
		return nil, fmt.Errorf("sales series: %w", err)
	}

	recentRows, err := s.queries.RecentOrders(ctx, 10)
	if err != nil {
		return nil, fmt.Errorf("recent orders: %w", err)
	}

	overview := &Overview{
		From:               from.Format("2006-01-02"),
		To:                 to.Format("2006-01-02"),
		RevenueSatang:      totals.RevenueSatang,
		OrdersCount:        totals.OrdersCount,
		AverageOrderSatang: totals.AverageOrderSatang,
		PendingShipments:   totals.PendingShipments,
		SalesSeries:        make([]SalesPoint, 0, len(seriesRows)),
		RecentOrders:       make([]RecentOrder, 0, len(recentRows)),
	}

	for _, row := range seriesRows {
		day := ""
		if row.Day.Valid {
			day = row.Day.Time.Format("2006-01-02")
		}
		overview.SalesSeries = append(overview.SalesSeries, SalesPoint{
			Date:          day,
			RevenueSatang: row.RevenueSatang,
			OrdersCount:   row.OrdersCount,
			UnitsSold:     row.UnitsSold,
		})
	}

	for _, row := range recentRows {
		saleDate := ""
		if row.SaleDate.Valid {
			saleDate = row.SaleDate.Time.Format(time.RFC3339)
		}
		overview.RecentOrders = append(overview.RecentOrders, RecentOrder{
			ID:            row.ID,
			OrderNo:       row.OrderNo,
			CustomerName:  row.CustomerName,
			SaleDate:      saleDate,
			TotalSatang:   row.TotalSatang,
			Status:        row.Status,
			PaymentStatus: row.PaymentStatus,
		})
	}

	return overview, nil
}