package importexport

import (
	"context"
	"fmt"
	"maps"
	"slices"
	"strings"
	"time"
)

type Action string

const (
	ActionCreate    Action = "create"
	ActionUpdate    Action = "update"
	ActionUnchanged Action = "unchanged"
	ActionBlocked   Action = "blocked"
)

// Store is the narrow catalog surface the importer needs. Every write method
// is deliberately incapable of touching stock_qty or stock_movements.
type Store interface {
	FindBySKU(ctx context.Context, sku string) ([]CatalogProduct, error)
	FindByBrandModel(ctx context.Context, brand, model string) ([]CatalogProduct, error)
	ListVariants(ctx context.Context, productID int64) ([]CatalogVariant, error)
	CreateProduct(ctx context.Context, product NewProduct) (int64, error)
	UpdateProduct(ctx context.Context, id int64, patch ProductPatch) error
}

type CatalogProduct struct {
	ID                 int64
	SKU                *string
	Name               string
	Brand              *string
	Model              *string
	Category           *string
	PriceSatang        int64
	RegularPriceSatang int64
	SalePriceSatang    *int64
	CostSatang         int64
	ImageURL           *string
	SourceURL          *string
	ImageSourceURL     *string
	SourceCheckedAt    *time.Time
	CatalogColors      []string
	Spec               map[string]string
	SpecSourceURL      *string
	ImagePath          *string
}

type CatalogVariant struct {
	ID         int64
	SKU        *string
	Attributes map[string]any
}

type NewProduct struct {
	SKU                string
	Name               string
	Type               string
	PriceSatang        int64
	RegularPriceSatang int64
	SalePriceSatang    *int64
	CostSatang         int64
	Category           string
	Brand              string
	Model              string
	ImageURL           string
	SourceURL          string
	ImageSourceURL     string
	SourceCheckedAt    time.Time
	CatalogColors      []string
	Spec               map[string]string
	SpecSourceURL      string
	ImagePath          string
}

type ColumnValue struct {
	Column string
	Value  any
}

type ProductPatch struct {
	Values []ColumnValue
}

func (p ProductPatch) Empty() bool { return len(p.Values) == 0 }

func (p ProductPatch) Columns() []string {
	columns := make([]string, 0, len(p.Values))
	for _, value := range p.Values {
		columns = append(columns, value.Column)
	}
	return columns
}

type Flag struct {
	Code   string `json:"code"`
	Detail string `json:"detail"`
}

type ColorCheck struct {
	Color      string  `json:"color"`
	Status     string  `json:"status"`
	VariantIDs []int64 `json:"variant_ids,omitempty"`
}

type ProductPlan struct {
	Ref            string       `json:"ref"`
	SKU            string       `json:"sku"`
	Action         Action       `json:"action"`
	Applied        bool         `json:"applied"`
	MatchedBy      string       `json:"matched_by,omitempty"`
	ProductID      *int64       `json:"product_id,omitempty"`
	ChangedColumns []string     `json:"changed_columns,omitempty"`
	Colors         []ColorCheck `json:"colors,omitempty"`
	Flags          []Flag       `json:"flags,omitempty"`
	BlockedReason  string       `json:"blocked_reason,omitempty"`

	patch ProductPatch
}

type RunOptions struct {
	Apply       bool
	AllowCreate bool
}

type Report struct {
	DryRun   bool          `json:"dry_run"`
	Applied  bool          `json:"applied"`
	Products []ProductPlan `json:"products"`
}

// Run plans every product first, then writes only when no product is blocked.
// This keeps a partially ambiguous manifest from silently writing half of the
// catalog.
func Run(ctx context.Context, store Store, manifest Manifest, opts RunOptions) (Report, error) {
	report := Report{DryRun: !opts.Apply}

	blocked := 0
	for _, product := range manifest.Products {
		plan, err := PlanProduct(ctx, store, product, opts.AllowCreate)
		if err != nil {
			return report, fmt.Errorf("plan %s: %w", product.Ref, err)
		}
		if plan.Action == ActionBlocked {
			blocked++
		}
		report.Products = append(report.Products, plan)
	}
	if blocked > 0 {
		return report, fmt.Errorf("%d product(s) blocked: ambiguous or missing catalog identity", blocked)
	}
	if !opts.Apply {
		return report, nil
	}

	for i := range report.Products {
		plan := &report.Products[i]
		switch plan.Action {
		case ActionCreate:
			id, err := store.CreateProduct(ctx, newProductFrom(manifest.Products[i]))
			if err != nil {
				return report, fmt.Errorf("create %s: %w", plan.Ref, err)
			}
			plan.ProductID = &id
			plan.Applied = true
			plan.ChangedColumns = createColumns()
		case ActionUpdate:
			if plan.ProductID == nil {
				return report, fmt.Errorf("update %s: plan has no product id", plan.Ref)
			}
			if err := store.UpdateProduct(ctx, *plan.ProductID, plan.patch); err != nil {
				return report, fmt.Errorf("update %s: %w", plan.Ref, err)
			}
			plan.Applied = true
		case ActionUnchanged:
			// Nothing to write; re-running the manifest is a no-op.
		default:
			return report, fmt.Errorf("apply %s: unexpected action %q", plan.Ref, plan.Action)
		}
	}
	report.Applied = true
	return report, nil
}

// PlanProduct resolves one manifest entry against the current catalog. It
// accepts only unambiguous identity evidence: an exact (case-insensitive) SKU
// or one exact normalized brand+model pair. It never fuzzy-matches names.
func PlanProduct(ctx context.Context, store Store, product ManifestProduct, allowCreate bool) (ProductPlan, error) {
	plan := ProductPlan{Ref: product.Ref, SKU: product.SKU, Action: ActionBlocked}

	skuMatches, err := store.FindBySKU(ctx, product.SKU)
	if err != nil {
		return plan, fmt.Errorf("find by sku: %w", err)
	}
	if len(skuMatches) > 1 {
		plan.BlockedReason = fmt.Sprintf("ambiguous identity: %d products share sku %q", len(skuMatches), product.SKU)
		return plan, nil
	}

	matches := skuMatches
	matchedBy := "sku"
	if len(matches) == 0 {
		matches, err = store.FindByBrandModel(ctx, product.Brand, product.Model)
		if err != nil {
			return plan, fmt.Errorf("find by brand/model: %w", err)
		}
		matchedBy = "brand_model"
	}

	if len(matches) > 1 {
		ids := make([]string, 0, len(matches))
		for _, match := range matches {
			ids = append(ids, fmt.Sprint(match.ID))
		}
		plan.BlockedReason = fmt.Sprintf(
			"ambiguous identity: %d products match brand=%q model=%q (ids %s)",
			len(matches), product.Brand, product.Model, strings.Join(ids, ","),
		)
		return plan, nil
	}

	if len(matches) == 0 {
		if !allowCreate {
			plan.BlockedReason = fmt.Sprintf("no product matches sku %q or brand/model %q/%q", product.SKU, product.Brand, product.Model)
			return plan, nil
		}
		plan.Action = ActionCreate
		plan.MatchedBy = "none"
		plan.ChangedColumns = createColumns()
		for _, color := range product.CatalogColors {
			plan.Colors = append(plan.Colors, ColorCheck{Color: color, Status: "not_checked"})
		}
		return plan, nil
	}

	existing := matches[0]
	plan.ProductID = &existing.ID
	plan.MatchedBy = matchedBy
	if matchedBy == "brand_model" {
		plan.Flags = append(plan.Flags, Flag{
			Code:   "sku_not_matched",
			Detail: fmt.Sprintf("manifest sku %q not found; matched existing product %d by brand/model and left its sku unchanged", product.SKU, existing.ID),
		})
	} else if existing.Brand == nil || existing.Model == nil ||
		normalizeKey(*existing.Brand) != normalizeKey(product.Brand) ||
		normalizeKey(*existing.Model) != normalizeKey(product.Model) {
		plan.Flags = append(plan.Flags, Flag{
			Code:   "identity_fields_differ",
			Detail: fmt.Sprintf("sku %q matched product %d but its brand/model differ from the manifest; review before relying on the import", product.SKU, existing.ID),
		})
	}

	variants, err := store.ListVariants(ctx, existing.ID)
	if err != nil {
		return plan, fmt.Errorf("list variants: %w", err)
	}
	plan.Colors = checkColors(product.CatalogColors, variants)
	for _, check := range plan.Colors {
		switch check.Status {
		case "missing":
			plan.Flags = append(plan.Flags, Flag{
				Code:   "color_not_in_catalog",
				Detail: fmt.Sprintf("source confirms color %q but no matching product_variant exists; not creating one automatically", check.Color),
			})
		case "ambiguous":
			plan.Flags = append(plan.Flags, Flag{
				Code:   "color_ambiguous",
				Detail: fmt.Sprintf("color %q matches %d product_variants; resolve manually", check.Color, len(check.VariantIDs)),
			})
		}
	}

	patch := buildProductPatch(existing, product)
	if patch.Empty() {
		plan.Action = ActionUnchanged
		return plan, nil
	}
	plan.Action = ActionUpdate
	plan.patch = patch
	plan.ChangedColumns = patch.Columns()
	return plan, nil
}

func newProductFrom(product ManifestProduct) NewProduct {
	productType := product.Type
	if productType == "" {
		productType = "simple"
	}
	checkedAt, _ := time.Parse(time.RFC3339, product.SourceCheckedAt)
	return NewProduct{
		SKU:                product.SKU,
		Name:               product.Name,
		Type:               productType,
		PriceSatang:        product.ListSatang,
		RegularPriceSatang: product.ListSatang,
		SalePriceSatang:    product.SaleSatang,
		CostSatang:         product.CostSatang,
		Category:           product.Category,
		Brand:              product.Brand,
		Model:              product.Model,
		ImageURL:           product.SourceImageURL,
		SourceURL:          product.SourceProductURL,
		ImageSourceURL:     product.SourceImageURL,
		SourceCheckedAt:    checkedAt,
		CatalogColors:      append([]string(nil), product.CatalogColors...),
		Spec:               product.Spec,
		SpecSourceURL:      product.SpecSourceURL,
		ImagePath:          localImageName(product.LocalImagePath),
	}
}

func buildProductPatch(current CatalogProduct, product ManifestProduct) ProductPatch {
	checkedAt, _ := time.Parse(time.RFC3339, product.SourceCheckedAt)
	patch := ProductPatch{}

	addText := func(column, desired, current string) {
		if strings.TrimSpace(desired) == "" {
			return
		}
		if current != desired {
			patch.Values = append(patch.Values, ColumnValue{Column: column, Value: desired})
		}
	}
	addString := func(column, desired string, current *string) {
		if strings.TrimSpace(desired) == "" {
			return
		}
		if current == nil || *current != desired {
			patch.Values = append(patch.Values, ColumnValue{Column: column, Value: desired})
		}
	}
	addInt64 := func(column string, desired, current int64) {
		if desired != current {
			patch.Values = append(patch.Values, ColumnValue{Column: column, Value: desired})
		}
	}

	addText("name", product.Name, current.Name)
	addString("brand", product.Brand, current.Brand)
	addString("model", product.Model, current.Model)
	addString("category", product.Category, current.Category)
	addInt64("price_satang", product.ListSatang, current.PriceSatang)
	addInt64("regular_price_satang", product.ListSatang, current.RegularPriceSatang)
	// nil sale_satang means "not managed by this manifest"; an explicit value
	// (including 0) is imported.
	if product.SaleSatang != nil {
		if current.SalePriceSatang == nil || *current.SalePriceSatang != *product.SaleSatang {
			patch.Values = append(patch.Values, ColumnValue{Column: "sale_price_satang", Value: *product.SaleSatang})
		}
	}
	addInt64("cost_satang", product.CostSatang, current.CostSatang)
	addString("image_url", product.SourceImageURL, current.ImageURL)
	addString("source_url", product.SourceProductURL, current.SourceURL)
	addString("image_source_url", product.SourceImageURL, current.ImageSourceURL)
	if current.SourceCheckedAt == nil || !current.SourceCheckedAt.Equal(checkedAt) {
		patch.Values = append(patch.Values, ColumnValue{Column: "source_checked_at", Value: checkedAt})
	}
	if len(product.CatalogColors) > 0 && !slices.Equal(current.CatalogColors, product.CatalogColors) {
		patch.Values = append(patch.Values, ColumnValue{Column: "catalog_colors", Value: append([]string(nil), product.CatalogColors...)})
	}
	addString("image_path", localImageName(product.LocalImagePath), current.ImagePath)
	if len(product.Spec) > 0 && !maps.Equal(current.Spec, product.Spec) {
		patch.Values = append(patch.Values, ColumnValue{Column: "spec", Value: product.Spec})
	}
	addString("spec_source_url", product.SpecSourceURL, current.SpecSourceURL)

	return patch
}

func checkColors(catalogColors []string, variants []CatalogVariant) []ColorCheck {
	checks := make([]ColorCheck, 0, len(catalogColors))
	for _, color := range catalogColors {
		wanted := normalizeKey(color)
		check := ColorCheck{Color: color, Status: "missing"}
		for _, variant := range variants {
			if normalizeKey(variantColor(variant.Attributes)) != wanted {
				continue
			}
			check.VariantIDs = append(check.VariantIDs, variant.ID)
		}
		switch len(check.VariantIDs) {
		case 0:
			check.Status = "missing"
		case 1:
			check.Status = "matched"
		default:
			check.Status = "ambiguous"
		}
		checks = append(checks, check)
	}
	return checks
}

func variantColor(attributes map[string]any) string {
	for key, value := range attributes {
		switch strings.ToLower(strings.TrimSpace(key)) {
		case "color", "colour", "สี":
		default:
			continue
		}
		if text, ok := value.(string); ok {
			return strings.TrimSpace(text)
		}
	}
	return ""
}

func createColumns() []string {
	return []string{
		"sku", "name", "type", "price_satang", "regular_price_satang",
		"sale_price_satang", "cost_satang", "category", "brand", "model",
		"image_url", "source_url", "image_source_url", "source_checked_at",
		"catalog_colors",
	}
}

// localImageName keeps only the file name: the manifest stores a path relative
// to the repo root, the column stores what the media route serves.
func localImageName(path string) string {
	name := path
	if index := strings.LastIndexAny(name, `/\\`); index >= 0 {
		name = name[index+1:]
	}
	return strings.TrimSpace(name)
}
