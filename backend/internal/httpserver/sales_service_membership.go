package httpserver

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type membershipThresholds struct {
	SilverBaht int64 `json:"silver_baht"`
	GoldBaht   int64 `json:"gold_baht"`
	VIPBaht    int64 `json:"vip_baht"`
}

type membershipTierSummary struct {
	Tier           string `json:"tier"`
	Label          string `json:"label"`
	CustomersCount int64  `json:"customers_count"`
	OrdersCount    int64  `json:"orders_count"`
	RevenueSatang  int64  `json:"revenue_satang"`
}

type membershipFreqBucket struct {
	Key            string `json:"key"`
	Label          string `json:"label"`
	CustomersCount int64  `json:"customers_count"`
	RevenueSatang  int64  `json:"revenue_satang"`
}

type membershipMatrixCell struct {
	Row           string `json:"row"`
	Col           string `json:"col"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
}

type membershipCrossSell struct {
	FirstCategory  string  `json:"first_category"`
	NextCategory   string  `json:"next_category"`
	CustomersCount int64   `json:"customers_count"`
	CustomerIDs    []int64 `json:"customer_ids"`
}

type membershipBrandRow struct {
	Brand          string `json:"brand"`
	CustomersCount int64  `json:"customers_count"`
	OrdersCount    int64  `json:"orders_count"`
	RevenueSatang  int64  `json:"revenue_satang"`
}

type membershipCustomerRow struct {
	ID                   int64   `json:"id"`
	Slug                 string  `json:"slug"`
	Name                 string  `json:"name"`
	SocialName           string  `json:"social_name"`
	Flag                 string  `json:"flag"`
	Tier                 string  `json:"tier"`
	TierLabel            string  `json:"tier_label"`
	Score                int     `json:"score"`
	Segment              string  `json:"segment"`
	OrdersCount          int64   `json:"orders_count"`
	RevenueSatang        int64   `json:"revenue_satang"`
	DueSatang            int64   `json:"due_satang"`
	LastOrderDay         string  `json:"last_order_day"`
	DaysSinceLast        *int    `json:"days_since_last"`
	PriceGrade           string  `json:"price_grade"`
	TalkGrade            string  `json:"talk_grade"`
	UrgencyGrade         string  `json:"urgency_grade"`
	CustomerType         string  `json:"customer_type"`
	TopCategory          string  `json:"top_category"`
	TopBrand             string  `json:"top_brand"`
	NearUpgradeTier      string  `json:"near_upgrade_tier"`
	NearUpgradeGapSatang int64   `json:"near_upgrade_gap_satang"`
}

type customerMembershipPayload struct {
	Thresholds           membershipThresholds    `json:"thresholds"`
	TotalCustomers       int64                   `json:"total_customers"`
	BuyersCount          int64                   `json:"buyers_count"`
	RepeatBuyersCount    int64                   `json:"repeat_buyers_count"`
	RepeatRatePercent    float64                 `json:"repeat_rate_percent"`
	AvgDaysBetweenOrders *float64                `json:"avg_days_between_orders"`
	DormantRepeatCount   int64                   `json:"dormant_repeat_count"`
	NearUpgradeCount     int64                   `json:"near_upgrade_count"`
	Tiers                []membershipTierSummary `json:"tiers"`
	Frequency            []membershipFreqBucket  `json:"frequency"`
	Categories           []string                `json:"categories"`
	TierCategories       []membershipMatrixCell  `json:"tier_categories"`
	PriceGradeCategories []membershipMatrixCell  `json:"price_grade_categories"`
	CrossSell            []membershipCrossSell   `json:"cross_sell"`
	Brands               []membershipBrandRow    `json:"brands"`
	Customers            []membershipCustomerRow `json:"customers"`
}

func gradeScore(code string, maxPts int) int {
	switch strings.ToUpper(strings.TrimSpace(code)) {
	case "A":
		return maxPts
	case "B":
		return int(math.Round(float64(maxPts) * 0.8))
	case "C":
		return int(math.Round(float64(maxPts) * 0.6))
	case "D":
		return int(math.Round(float64(maxPts) * 0.35))
	case "E":
		return int(math.Round(float64(maxPts) * 0.15))
	case "F":
		return 0
	default:
		return int(math.Round(float64(maxPts) * 0.5))
	}
}

func tierLabelFor(tier string) string {
	switch tier {
	case "vip":
		return "VIP"
	case "gold":
		return "Gold"
	case "silver":
		return "Silver"
	default:
		return "Member"
	}
}

func (s *salesService) loadMembershipThresholds(ctx context.Context) membershipThresholds {
	def := membershipThresholds{SilverBaht: 1000, GoldBaht: 5000, VIPBaht: 10000}
	var raw []byte
	err := s.pool.QueryRow(ctx, `SELECT value FROM settings WHERE key = 'reports.ranking'`).Scan(&raw)
	if err != nil || len(raw) == 0 {
		return def
	}
	var parsed struct {
		Silver int64 `json:"silver"`
		Gold   int64 `json:"gold"`
		VIP    int64 `json:"vip"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return def
	}
	if parsed.Silver > 0 {
		def.SilverBaht = parsed.Silver
	}
	if parsed.Gold > 0 {
		def.GoldBaht = parsed.Gold
	}
	if parsed.VIP > 0 {
		def.VIPBaht = parsed.VIP
	}
	return def
}

var membershipBangkokLoc = time.FixedZone("Asia/Bangkok", 7*3600)

func (s *salesService) ReportCustomerMembership(ctx context.Context) (*customerMembershipPayload, error) {
	thresholds := s.loadMembershipThresholds(ctx)
	nowBkk := time.Now().In(membershipBangkokLoc)
	today := time.Date(nowBkk.Year(), nowBkk.Month(), nowBkk.Day(), 0, 0, 0, 0, membershipBangkokLoc)

	// 1. Load customers + aggregated order stats
	type rawCust struct {
		ID            int64
		Slug          string
		Name          string
		SocialName    string
		Flag          string
		PriceGrade    string
		TalkGrade     string
		UrgencyGrade  string
		CustomerType  string
		OrdersCount   int64
		RevenueSatang int64
		DueSatang     int64
		CancelledCnt  int64
		LastOrderDay  string
	}
	rawCustomers, err := collectRows(ctx, s.pool, `
SELECT
  c.id,
  c.slug,
  c.name,
  COALESCE(c.social_name, ''),
  COALESCE(c.flag, ''),
  COALESCE(pg.code, ''),
  COALESCE(tg.code, ''),
  COALESCE(ug.code, ''),
  COALESCE(ct.code, ''),
  COALESCE(o.orders_count, 0)::bigint,
  COALESCE(o.revenue_satang, 0)::bigint,
  COALESCE(o.due_satang, 0)::bigint,
  COALESCE(o.cancelled_count, 0)::bigint,
  COALESCE(o.last_order_day::text, '')
FROM customers c
LEFT JOIN price_grades pg ON pg.id = c.price_grade_id
LEFT JOIN talk_grades tg ON tg.id = c.talk_grade_id
LEFT JOIN urgency_grades ug ON ug.id = c.urgency_grade_id
LEFT JOIN customer_types ct ON ct.id = c.customer_type_id
LEFT JOIN (
  SELECT
    customer_id,
    count(*) FILTER (WHERE `+closedStatuses+`) AS orders_count,
    COALESCE(SUM(bargained_total_satang) FILTER (WHERE `+closedStatuses+`), 0) AS revenue_satang,
    COALESCE(SUM(due_total_satang), 0) AS due_satang,
    count(*) FILTER (WHERE status IN ('cancelled', 'refunded')) AS cancelled_count,
    MAX((sale_date AT TIME ZONE 'Asia/Bangkok')::date) FILTER (WHERE `+closedStatuses+`) AS last_order_day
  FROM orders
  GROUP BY customer_id
) o ON o.customer_id = c.id
WHERE c.deleted_at IS NULL
ORDER BY COALESCE(o.revenue_satang, 0) DESC, c.id ASC
`, nil, func(row pgx.Rows) (rawCust, error) {
		var r rawCust
		err := row.Scan(
			&r.ID, &r.Slug, &r.Name, &r.SocialName, &r.Flag,
			&r.PriceGrade, &r.TalkGrade, &r.UrgencyGrade, &r.CustomerType,
			&r.OrdersCount, &r.RevenueSatang, &r.DueSatang, &r.CancelledCnt, &r.LastOrderDay,
		)
		return r, err
	})
	if err != nil {
		return nil, fmt.Errorf("membership customers: %w", err)
	}

	// 2. Load order lines with category + brand for affinity & cross-sell
	type rawLine struct {
		CustomerID int64
		OrderID    int64
		SaleDay    string
		Category   string
		Brand      string
		Price      int64
	}
	rawLines, err := collectRows(ctx, s.pool, `
SELECT
  o.customer_id,
  o.id,
  (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date::text,
  COALESCE(NULLIF(trim(p.category), ''), 'other'),
  COALESCE(NULLIF(trim(p.brand), ''), ''),
  oi.line_price_satang::bigint
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
LEFT JOIN products p ON p.id = oi.product_id
WHERE o.`+closedStatuses+`
ORDER BY o.customer_id, o.sale_date ASC, o.id ASC
`, nil, func(row pgx.Rows) (rawLine, error) {
		var l rawLine
		err := row.Scan(&l.CustomerID, &l.OrderID, &l.SaleDay, &l.Category, &l.Brand, &l.Price)
		return l, err
	})
	if err != nil {
		return nil, fmt.Errorf("membership lines: %w", err)
	}

	// 3. Load closed order dates per customer for avg days between repeat orders
	type custDay struct {
		CustomerID int64
		SaleDay    string
	}
	rawDays, err := collectRows(ctx, s.pool, `
SELECT customer_id, (sale_date AT TIME ZONE 'Asia/Bangkok')::date::text
FROM orders
WHERE `+closedStatuses+`
ORDER BY customer_id, sale_date ASC
`, nil, func(row pgx.Rows) (custDay, error) {
		var d custDay
		err := row.Scan(&d.CustomerID, &d.SaleDay)
		return d, err
	})
	if err != nil {
		return nil, fmt.Errorf("membership order days: %w", err)
	}

	// Avg days between consecutive orders for repeat customers
	daysByCust := make(map[int64][]time.Time)
	for _, d := range rawDays {
		if t, parseErr := time.ParseInLocation("2006-01-02", d.SaleDay, membershipBangkokLoc); parseErr == nil {
			daysByCust[d.CustomerID] = append(daysByCust[d.CustomerID], t)
		}
	}
	var gapSum float64
	var gapCount int
	for _, list := range daysByCust {
		for i := 1; i < len(list); i++ {
			diff := list[i].Sub(list[i-1]).Hours() / 24.0
			if diff >= 0 {
				gapSum += diff
				gapCount++
			}
		}
	}
	var avgDays *float64
	if gapCount > 0 {
		v := math.Round((gapSum/float64(gapCount))*10) / 10
		avgDays = &v
	}

	// Per-customer top category & top brand + cross-sell sequence
	custCatCount := make(map[int64]map[string]int64)
	custBrandCount := make(map[int64]map[string]int64)
	custOrderCat := make(map[int64][]string)
	seenOrderCat := make(map[string]struct{})
	brandStats := make(map[string]*struct {
		custs   map[int64]struct{}
		orders  map[int64]struct{}
		revenue int64
	})
	catSet := make(map[string]struct{})

	for _, l := range rawLines {
		cat := strings.ToLower(l.Category)
		catSet[cat] = struct{}{}
		if custCatCount[l.CustomerID] == nil {
			custCatCount[l.CustomerID] = make(map[string]int64)
		}
		custCatCount[l.CustomerID][cat]++

		ordKey := fmt.Sprintf("%d|%d", l.CustomerID, l.OrderID)
		if _, seen := seenOrderCat[ordKey]; !seen {
			seenOrderCat[ordKey] = struct{}{}
			custOrderCat[l.CustomerID] = append(custOrderCat[l.CustomerID], cat)
		}

		if l.Brand != "" {
			b := strings.ToUpper(l.Brand)
			if custBrandCount[l.CustomerID] == nil {
				custBrandCount[l.CustomerID] = make(map[string]int64)
			}
			custBrandCount[l.CustomerID][b]++
			bs := brandStats[b]
			if bs == nil {
				bs = &struct {
					custs   map[int64]struct{}
					orders  map[int64]struct{}
					revenue int64
				}{
					custs:  make(map[int64]struct{}),
					orders: make(map[int64]struct{}),
				}
				brandStats[b] = bs
			}
			bs.custs[l.CustomerID] = struct{}{}
			bs.orders[l.OrderID] = struct{}{}
			bs.revenue += l.Price
		}
	}

	topKey := func(m map[string]int64) string {
		best := ""
		var bestVal int64
		for k, v := range m {
			if v > bestVal || (v == bestVal && k < best) {
				best = k
				bestVal = v
			}
		}
		return best
	}

	// Cross-sell: first order category -> distinct later order categories
	crossMap := make(map[string][]int64)
	for cid, seq := range custOrderCat {
		if len(seq) < 2 {
			continue
		}
		first := seq[0]
		seenNext := make(map[string]struct{})
		for _, next := range seq[1:] {
			if _, ok := seenNext[next]; ok {
				continue
			}
			seenNext[next] = struct{}{}
			key := first + "|" + next
			crossMap[key] = append(crossMap[key], cid)
		}
	}
	crossSell := make([]membershipCrossSell, 0, len(crossMap))
	for key, ids := range crossMap {
		first, next, _ := strings.Cut(key, "|")
		sort.Slice(ids, func(i, j int) bool { return ids[i] < ids[j] })
		crossSell = append(crossSell, membershipCrossSell{
			FirstCategory:  first,
			NextCategory:   next,
			CustomersCount: int64(len(ids)),
			CustomerIDs:    ids,
		})
	}
	sort.Slice(crossSell, func(i, j int) bool {
		if crossSell[i].CustomersCount != crossSell[j].CustomersCount {
			return crossSell[i].CustomersCount > crossSell[j].CustomersCount
		}
		return crossSell[i].FirstCategory < crossSell[j].FirstCategory
	})
	if len(crossSell) > 12 {
		crossSell = crossSell[:12]
	}

	// Score & classify every customer
	silverSatang := thresholds.SilverBaht * 100
	goldSatang := thresholds.GoldBaht * 100
	vipSatang := thresholds.VIPBaht * 100

	tierOrder := []string{"vip", "gold", "silver", "member"}
	tierSummaries := make(map[string]*membershipTierSummary, 4)
	for _, t := range tierOrder {
		tierSummaries[t] = &membershipTierSummary{Tier: t, Label: tierLabelFor(t)}
	}

	freqOrder := []struct{ key, label string }{
		{"0", "ยังไม่เคยซื้อ"},
		{"1", "1 ครั้ง"},
		{"2", "2 ครั้ง"},
		{"3-4", "3–4 ครั้ง"},
		{"5+", "5+ ครั้ง"},
	}
	freqSummaries := make(map[string]*membershipFreqBucket, len(freqOrder))
	for _, f := range freqOrder {
		freqSummaries[f.key] = &membershipFreqBucket{Key: f.key, Label: f.label}
	}

	custTier := make(map[int64]string, len(rawCustomers))
	custPriceGrade := make(map[int64]string, len(rawCustomers))

	customers := make([]membershipCustomerRow, 0, len(rawCustomers))
	var buyersCount, repeatCount, dormantCount, nearUpgradeCount int64

	for _, c := range rawCustomers {
		blacklisted := strings.EqualFold(c.Flag, "blacklist") || strings.EqualFold(c.TalkGrade, "F")

		// Tier calculation
		tier := "member"
		if !blacklisted {
			switch {
			case c.RevenueSatang >= vipSatang || c.OrdersCount >= 5:
				tier = "vip"
			case c.RevenueSatang >= goldSatang || c.OrdersCount >= 3:
				tier = "gold"
			case c.RevenueSatang >= silverSatang || c.OrdersCount >= 2:
				tier = "silver"
			}
		}

		// Days since last order
		var daysSince *int
		if c.LastOrderDay != "" {
			if t, parseErr := time.ParseInLocation("2006-01-02", c.LastOrderDay, membershipBangkokLoc); parseErr == nil {
				d := int(today.Sub(t).Hours() / 24.0)
				if d < 0 {
					d = 0
				}
				daysSince = &d
			}
		}

		// Score 0–100: RFM (40) + Talk/Price (30) + Urgency (15) + Payment discipline (15)
		rfmPts := 0
		switch {
		case c.RevenueSatang >= vipSatang:
			rfmPts += 20
		case c.RevenueSatang >= goldSatang:
			rfmPts += 15
		case c.RevenueSatang >= silverSatang:
			rfmPts += 10
		case c.RevenueSatang > 0:
			rfmPts += 5
		}
		switch {
		case c.OrdersCount >= 5:
			rfmPts += 12
		case c.OrdersCount >= 3:
			rfmPts += 9
		case c.OrdersCount == 2:
			rfmPts += 6
		case c.OrdersCount == 1:
			rfmPts += 3
		}
		if daysSince != nil {
			switch {
			case *daysSince <= 30:
				rfmPts += 8
			case *daysSince <= 60:
				rfmPts += 5
			case *daysSince <= 90:
				rfmPts += 3
			default:
				rfmPts += 1
			}
		}

		talkPts := gradeScore(c.TalkGrade, 15)
		pricePts := gradeScore(c.PriceGrade, 15)
		urgencyPts := gradeScore(c.UrgencyGrade, 15)

		payPts := 15
		if c.DueSatang > 0 {
			payPts -= 7
		}
		if c.CancelledCnt > 0 {
			payPts -= int(c.CancelledCnt) * 4
		}
		if payPts < 0 {
			payPts = 0
		}

		score := rfmPts + talkPts + pricePts + urgencyPts + payPts
		if blacklisted {
			score = int(math.Min(float64(score), 20))
		}

		// Segment tag
		segment := "ทั่วไป"
		switch {
		case blacklisted:
			segment = "เฝ้าระวัง"
		case c.DueSatang > 0:
			segment = "ค้างชำระ"
		case c.OrdersCount >= 2 && daysSince != nil && *daysSince > 60:
			segment = "ขาประจำหายหน้า"
			dormantCount++
		case (tier == "vip" || tier == "gold") && (c.TalkGrade == "A" || c.TalkGrade == "B"):
			segment = "VIP คุยง่าย"
		case c.OrdersCount >= 2 && (c.PriceGrade == "D" || c.PriceGrade == "E"):
			segment = "ซื้อเยอะแต่ต่อหนัก"
		case c.OrdersCount >= 2:
			segment = "ขาประจำ"
		case c.OrdersCount == 1:
			segment = "ลูกค้าใหม่"
		default:
			segment = "สอบถาม/ยังไม่ซื้อ"
		}

		// Near upgrade check (within 25% of next tier threshold, min 100 THB)
		nearTier := ""
		var nearGap int64
		if !blacklisted && c.OrdersCount > 0 {
			switch tier {
			case "member":
				if gap := silverSatang - c.RevenueSatang; gap > 0 && gap <= 50000 {
					nearTier = "Silver"
					nearGap = gap
				}
			case "silver":
				if gap := goldSatang - c.RevenueSatang; gap > 0 && gap <= 150000 {
					nearTier = "Gold"
					nearGap = gap
				}
			case "gold":
				if gap := vipSatang - c.RevenueSatang; gap > 0 && gap <= 250000 {
					nearTier = "VIP"
					nearGap = gap
				}
			}
		}
		if nearTier != "" {
			nearUpgradeCount++
		}

		if c.OrdersCount > 0 {
			buyersCount++
		}
		if c.OrdersCount >= 2 {
			repeatCount++
		}

		ts := tierSummaries[tier]
		ts.CustomersCount++
		ts.OrdersCount += c.OrdersCount
		ts.RevenueSatang += c.RevenueSatang

		freqKey := "0"
		switch {
		case c.OrdersCount >= 5:
			freqKey = "5+"
		case c.OrdersCount >= 3:
			freqKey = "3-4"
		case c.OrdersCount == 2:
			freqKey = "2"
		case c.OrdersCount == 1:
			freqKey = "1"
		}
		fs := freqSummaries[freqKey]
		fs.CustomersCount++
		fs.RevenueSatang += c.RevenueSatang

		custTier[c.ID] = tier
		custPriceGrade[c.ID] = c.PriceGrade

		customers = append(customers, membershipCustomerRow{
			ID:                   c.ID,
			Slug:                 c.Slug,
			Name:                 c.Name,
			SocialName:           c.SocialName,
			Flag:                 c.Flag,
			Tier:                 tier,
			TierLabel:            tierLabelFor(tier),
			Score:                score,
			Segment:              segment,
			OrdersCount:          c.OrdersCount,
			RevenueSatang:        c.RevenueSatang,
			DueSatang:            c.DueSatang,
			LastOrderDay:         c.LastOrderDay,
			DaysSinceLast:        daysSince,
			PriceGrade:           c.PriceGrade,
			TalkGrade:            c.TalkGrade,
			UrgencyGrade:         c.UrgencyGrade,
			CustomerType:         c.CustomerType,
			TopCategory:          topKey(custCatCount[c.ID]),
			TopBrand:             topKey(custBrandCount[c.ID]),
			NearUpgradeTier:      nearTier,
			NearUpgradeGapSatang: nearGap,
		})
	}

	// Build Tier × Category and PriceGrade × Category matrices
	type tally struct {
		orders  map[int64]struct{}
		revenue int64
	}
	tierCatMap := make(map[string]*tally)
	priceCatMap := make(map[string]*tally)
	addTally := func(m map[string]*tally, rowKey, colKey string, orderID, price int64) {
		k := rowKey + "|" + colKey
		t := m[k]
		if t == nil {
			t = &tally{orders: make(map[int64]struct{})}
			m[k] = t
		}
		t.orders[orderID] = struct{}{}
		t.revenue += price
	}

	for _, l := range rawLines {
		cat := strings.ToLower(l.Category)
		if t := custTier[l.CustomerID]; t != "" {
			addTally(tierCatMap, t, cat, l.OrderID, l.Price)
		}
		if pg := custPriceGrade[l.CustomerID]; pg != "" {
			addTally(priceCatMap, pg, cat, l.OrderID, l.Price)
		}
	}

	flattenMatrix := func(m map[string]*tally) []membershipMatrixCell {
		out := make([]membershipMatrixCell, 0, len(m))
		for k, v := range m {
			r, c, _ := strings.Cut(k, "|")
			out = append(out, membershipMatrixCell{
				Row:           r,
				Col:           c,
				OrdersCount:   int64(len(v.orders)),
				RevenueSatang: v.revenue,
			})
		}
		sort.Slice(out, func(i, j int) bool {
			if out[i].Row != out[j].Row {
				return out[i].Row < out[j].Row
			}
			return out[i].Col < out[j].Col
		})
		return out
	}

	categories := make([]string, 0, len(catSet))
	for c := range catSet {
		categories = append(categories, c)
	}
	sort.Strings(categories)

	brands := make([]membershipBrandRow, 0, len(brandStats))
	for b, st := range brandStats {
		brands = append(brands, membershipBrandRow{
			Brand:          b,
			CustomersCount: int64(len(st.custs)),
			OrdersCount:    int64(len(st.orders)),
			RevenueSatang:  st.revenue,
		})
	}
	sort.Slice(brands, func(i, j int) bool {
		if brands[i].RevenueSatang != brands[j].RevenueSatang {
			return brands[i].RevenueSatang > brands[j].RevenueSatang
		}
		return brands[i].Brand < brands[j].Brand
	})
	if len(brands) > 12 {
		brands = brands[:12]
	}

	tiersOut := make([]membershipTierSummary, 0, len(tierOrder))
	for _, t := range tierOrder {
		tiersOut = append(tiersOut, *tierSummaries[t])
	}
	freqOut := make([]membershipFreqBucket, 0, len(freqOrder))
	for _, f := range freqOrder {
		freqOut = append(freqOut, *freqSummaries[f.key])
	}

	repeatRate := 0.0
	if buyersCount > 0 {
		repeatRate = math.Round((float64(repeatCount)/float64(buyersCount))*1000) / 10
	}

	return &customerMembershipPayload{
		Thresholds:           thresholds,
		TotalCustomers:       int64(len(rawCustomers)),
		BuyersCount:          buyersCount,
		RepeatBuyersCount:    repeatCount,
		RepeatRatePercent:    repeatRate,
		AvgDaysBetweenOrders: avgDays,
		DormantRepeatCount:   dormantCount,
		NearUpgradeCount:     nearUpgradeCount,
		Tiers:                tiersOut,
		Frequency:            freqOut,
		Categories:           categories,
		TierCategories:       flattenMatrix(tierCatMap),
		PriceGradeCategories: flattenMatrix(priceCatMap),
		CrossSell:            crossSell,
		Brands:               brands,
		Customers:            customers,
	}, nil
}

func (s *Server) handleReportCustomerMembership(w http.ResponseWriter, r *http.Request) {
	payload, err := s.sales.ReportCustomerMembership(r.Context())
	if err != nil {
		s.salesFailure(w, "report customer membership", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}
