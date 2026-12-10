package importexport

import (
	"context"
	"strings"
	"testing"
	"time"
)

func TestPlanProductRejectsAmbiguousBrandModel(t *testing.T) {
	product := sampleManifestProduct()
	store := &fakeStore{products: []CatalogProduct{
		existingProduct(product, 1, "ATK-OLD-1", 170000),
		existingProduct(product, 2, "ATK-OLD-2", 170000),
	}}

	plan, err := PlanProduct(context.Background(), store, product, true)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	if plan.Action != ActionBlocked {
		t.Fatalf("action = %q, want blocked", plan.Action)
	}
	if !strings.Contains(plan.BlockedReason, "ambiguous identity") {
		t.Fatalf("blocked reason = %q", plan.BlockedReason)
	}
	if len(store.updates) != 0 || len(store.created) != 0 {
		t.Fatalf("ambiguous match wrote to the catalog")
	}
}

func TestPlanProductSKUWinsOverBrandModel(t *testing.T) {
	product := sampleManifestProduct()
	bySKU := existingProduct(product, 10, product.SKU, 170000)
	bySKU.CostSatang = 111000
	other := existingProduct(product, 11, "OTHER-SKU", 170000)
	other.Model = stringPtr("Different Model")

	store := &fakeStore{products: []CatalogProduct{bySKU, other}}
	plan, err := PlanProduct(context.Background(), store, product, false)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	if plan.Action != ActionUpdate {
		t.Fatalf("action = %q, want update", plan.Action)
	}
	if plan.MatchedBy != "sku" {
		t.Fatalf("matched_by = %q, want sku", plan.MatchedBy)
	}
	if plan.ProductID == nil || *plan.ProductID != 10 {
		t.Fatalf("matched product id = %v, want 10", plan.ProductID)
	}
}

func TestPlanProductFlagsIdentityFieldsDifferButUsesSKU(t *testing.T) {
	product := sampleManifestProduct()
	product.CatalogColors = nil
	existing := existingProduct(product, 10, product.SKU, product.CostSatang)
	existing.Model = stringPtr("A9 Ultimate")

	plan, err := PlanProduct(context.Background(), &fakeStore{products: []CatalogProduct{existing}}, product, false)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	if plan.Action != ActionUpdate {
		t.Fatalf("action = %q, want update", plan.Action)
	}
	if len(plan.Flags) != 1 || plan.Flags[0].Code != "identity_fields_differ" {
		t.Fatalf("flags = %+v, want identity_fields_differ", plan.Flags)
	}
}

func TestPlanProductMatchesBrandModelAndKeepsExistingSKU(t *testing.T) {
	product := sampleManifestProduct()
	product.SKU = "NEW-SKU-NOT-IN-CATALOG"
	product.CatalogColors = nil
	existing := existingProduct(product, 10, "LEGACY-SKU", 150000)

	store := &fakeStore{products: []CatalogProduct{existing}}
	plan, err := PlanProduct(context.Background(), store, product, false)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	if plan.Action != ActionUpdate {
		t.Fatalf("action = %q, want update", plan.Action)
	}
	if plan.MatchedBy != "brand_model" {
		t.Fatalf("matched_by = %q, want brand_model", plan.MatchedBy)
	}
	for _, column := range plan.patch.Columns() {
		if column == "sku" {
			t.Fatalf("patch must not rename sku")
		}
	}
	if len(plan.Flags) != 1 || plan.Flags[0].Code != "sku_not_matched" {
		t.Fatalf("flags = %+v, want sku_not_matched", plan.Flags)
	}
}

func TestPlanProductCreatesOnlyWhenAllowed(t *testing.T) {
	product := sampleManifestProduct()

	blocked, err := PlanProduct(context.Background(), &fakeStore{}, product, false)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	if blocked.Action != ActionBlocked {
		t.Fatalf("action = %q, want blocked", blocked.Action)
	}

	created, err := PlanProduct(context.Background(), &fakeStore{}, product, true)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	if created.Action != ActionCreate {
		t.Fatalf("action = %q, want create", created.Action)
	}
	if len(created.ChangedColumns) != len(createColumns()) {
		t.Fatalf("changed columns = %v", created.ChangedColumns)
	}
}

func TestPlanProductNeverPatchesStock(t *testing.T) {
	product := sampleManifestProduct()
	existing := existingProduct(product, 10, product.SKU, 150000)

	plan, err := PlanProduct(context.Background(), &fakeStore{products: []CatalogProduct{existing}}, product, false)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	if plan.Action != ActionUpdate {
		t.Fatalf("action = %q, want update", plan.Action)
	}
	for _, column := range plan.patch.Columns() {
		if column == "stock_qty" || column == "stock_movements" {
			t.Fatalf("patch touched inventory column %q", column)
		}
	}
	if _, ok := writableProductColumns["stock_qty"]; ok {
		t.Fatalf("stock_qty must not be writable by the importer")
	}
	if plan.patch.Columns()[0] != "cost_satang" {
		t.Fatalf("changed columns = %v, want only cost_satang", plan.patch.Columns())
	}
}

func TestPlanProductImportsCatalogColorsWithoutVariants(t *testing.T) {
	product := sampleManifestProduct()
	existing := existingProduct(product, 10, product.SKU, product.CostSatang)
	existing.CatalogColors = nil

	plan, err := PlanProduct(context.Background(), &fakeStore{products: []CatalogProduct{existing}}, product, false)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	if plan.Action != ActionUpdate {
		t.Fatalf("action = %q, want update", plan.Action)
	}
	found := false
	for _, value := range plan.patch.Values {
		if value.Column == "catalog_colors" {
			found = true
			got, ok := value.Value.([]string)
			if !ok || len(got) != 2 || got[0] != "Black" || got[1] != "White" {
				t.Fatalf("catalog_colors value = %#v", value.Value)
			}
		}
	}
	if !found {
		t.Fatalf("patch did not include catalog_colors: %v", plan.patch.Columns())
	}
}

func TestPlanProductDoesNotClearColorsWhenManifestOmitsThem(t *testing.T) {
	product := sampleManifestProduct()
	product.CatalogColors = nil
	existing := existingProduct(product, 10, product.SKU, product.CostSatang)
	existing.CatalogColors = []string{"Silver"}

	plan, err := PlanProduct(context.Background(), &fakeStore{products: []CatalogProduct{existing}}, product, false)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	for _, column := range plan.patch.Columns() {
		if column == "catalog_colors" {
			t.Fatalf("manifest without colors must not clear catalog_colors")
		}
	}
}

func TestPlanProductChecksColorsWithoutCreatingVariants(t *testing.T) {
	product := sampleManifestProduct()
	product.CatalogColors = []string{"Black", "White", "Blue"}
	existing := existingProduct(product, 10, product.SKU, product.CostSatang)
	existing.ImageURL = nil
	existing.SourceURL = nil
	existing.ImageSourceURL = nil

	store := &fakeStore{
		products: []CatalogProduct{existing},
		variants: map[int64][]CatalogVariant{
			10: {
				{ID: 1, Attributes: map[string]any{"color": "black"}},
				{ID: 2, Attributes: map[string]any{"Color": "White"}},
				{ID: 3, Attributes: map[string]any{"color": "white"}},
			},
		},
	}

	plan, err := PlanProduct(context.Background(), store, product, false)
	if err != nil {
		t.Fatalf("PlanProduct: %v", err)
	}
	statuses := make(map[string]string, len(plan.Colors))
	for _, check := range plan.Colors {
		statuses[check.Color] = check.Status
	}
	if statuses["Black"] != "matched" {
		t.Fatalf("Black status = %q", statuses["Black"])
	}
	if statuses["White"] != "ambiguous" {
		t.Fatalf("White status = %q", statuses["White"])
	}
	if statuses["Blue"] != "missing" {
		t.Fatalf("Blue status = %q", statuses["Blue"])
	}
	var sawMissing, sawAmbiguous bool
	for _, flag := range plan.Flags {
		switch flag.Code {
		case "color_not_in_catalog":
			sawMissing = true
		case "color_ambiguous":
			sawAmbiguous = true
		}
	}
	if !sawMissing || !sawAmbiguous {
		t.Fatalf("flags = %+v, want missing and ambiguous color flags", plan.Flags)
	}
}

func TestRunAbortsBeforeWritingWhenAnyProductIsBlocked(t *testing.T) {
	good := sampleManifestProduct()
	ambiguous := sampleManifestProduct()
	ambiguous.Ref = "ambiguous"
	ambiguous.SKU = "AMBIGUOUS-SKU"
	ambiguous.Brand = "ATK"
	ambiguous.Model = "Ambiguous"
	ambiguous.Name = "ATK Ambiguous"
	ambiguous.LocalImagePath = "backend/assets/product-images/atk-ambiguous.jpg"

	store := &fakeStore{products: []CatalogProduct{
		existingProduct(good, 10, good.SKU, 100000),
		existingProduct(ambiguous, 20, "AMB-1", productCost(ambiguous)),
		existingProduct(ambiguous, 21, "AMB-2", productCost(ambiguous)),
	}}
	manifest := Manifest{Schema: ManifestSchema, Currency: "THB", Products: []ManifestProduct{good, ambiguous}}

	report, err := Run(context.Background(), store, manifest, RunOptions{Apply: true, AllowCreate: true})
	if err == nil {
		t.Fatalf("Run succeeded, want blocked error")
	}
	if len(report.Products) != 2 {
		t.Fatalf("report products = %d, want 2", len(report.Products))
	}
	if len(store.updates) != 0 || len(store.created) != 0 {
		t.Fatalf("writes = %d updates / %d creates, want none", len(store.updates), len(store.created))
	}
}

func TestRunIsIdempotent(t *testing.T) {
	product := sampleManifestProduct()
	store := &fakeStore{products: []CatalogProduct{
		existingProduct(product, 10, product.SKU, product.CostSatang-5000),
	}}
	manifest := Manifest{Schema: ManifestSchema, Currency: "THB", Products: []ManifestProduct{product}}

	first, err := Run(context.Background(), store, manifest, RunOptions{Apply: true})
	if err != nil {
		t.Fatalf("first run: %v", err)
	}
	if !first.Products[0].Applied || first.Products[0].Action != ActionUpdate {
		t.Fatalf("first plan = %+v", first.Products[0])
	}
	if len(store.updates) != 1 {
		t.Fatalf("updates after first run = %d", len(store.updates))
	}

	second, err := Run(context.Background(), store, manifest, RunOptions{Apply: true})
	if err != nil {
		t.Fatalf("second run: %v", err)
	}
	if second.Products[0].Action != ActionUnchanged {
		t.Fatalf("second action = %q, want unchanged", second.Products[0].Action)
	}
	if len(store.updates) != 1 {
		t.Fatalf("second run wrote again: %d updates", len(store.updates))
	}
}

func TestRunDryRunWritesNothing(t *testing.T) {
	product := sampleManifestProduct()
	store := &fakeStore{products: []CatalogProduct{
		existingProduct(product, 10, product.SKU, 1),
	}}
	manifest := Manifest{Schema: ManifestSchema, Currency: "THB", Products: []ManifestProduct{product}}

	report, err := Run(context.Background(), store, manifest, RunOptions{Apply: false})
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if !report.DryRun || report.Applied {
		t.Fatalf("report = %+v", report)
	}
	if len(store.updates) != 0 || len(store.created) != 0 {
		t.Fatalf("dry run wrote to the catalog")
	}
}

func sampleManifestProduct() ManifestProduct {
	return ManifestProduct{
		Ref:              "atk-a9",
		SKU:              "ATK-A9-ULTIMATE-PLUS",
		Name:             "ATK A9 Ultimate+ Magnetic Charging",
		Brand:            "ATK",
		Model:            "A9 Ultimate+ Magnetic Charging",
		Category:         "mouse",
		Type:             "simple",
		CostSatang:       170000,
		ListSatang:       199000,
		SourceProductURL: "https://www.atk.store/products/atk-dragonfly-a9-ultimate-lightweight-wireless-mouse",
		SourceImageURL:   "https://cdn.shopify.com/s/files/1/example/a9.jpg",
		LocalImagePath:   "backend/assets/product-images/atk-a9-ultimate-plus.jpg",
		SourceCheckedAt:  "2026-10-12T00:00:00+07:00",
		SourceEvidence:   "Official brand page names the model and variant.",
		CatalogColors:    []string{"Black", "White"},
		ColorEvidence:    "Official brand page lists Black and White.",
		ImageNote:        "Catalog reference image; sold unit color is not asserted.",
	}
}

func existingProduct(product ManifestProduct, id int64, sku string, cost int64) CatalogProduct {
	checkedAt, _ := time.Parse(time.RFC3339, product.SourceCheckedAt)
	return CatalogProduct{
		ID:                 id,
		SKU:                &sku,
		Name:               product.Name,
		Brand:              &product.Brand,
		Model:              &product.Model,
		Category:           &product.Category,
		PriceSatang:        product.ListSatang,
		RegularPriceSatang: product.ListSatang,
		CostSatang:         cost,
		ImageURL:           &product.SourceImageURL,
		SourceURL:          &product.SourceProductURL,
		ImageSourceURL:     &product.SourceImageURL,
		SourceCheckedAt:    &checkedAt,
		CatalogColors:      append([]string(nil), product.CatalogColors...),
	}
}

func productCost(product ManifestProduct) int64 { return product.CostSatang }

func stringPtr(value string) *string { return &value }
