package importexport

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDecodeManifestValid(t *testing.T) {
	manifest, err := DecodeManifest(strings.NewReader(validManifestJSON))
	if err != nil {
		t.Fatalf("DecodeManifest: %v", err)
	}
	if len(manifest.Products) != 1 {
		t.Fatalf("products = %d, want 1", len(manifest.Products))
	}
	if manifest.Products[0].SoldUnitColor != nil {
		t.Fatalf("sold unit color must stay unset")
	}
}

func TestDecodeManifestRejectsUnknownField(t *testing.T) {
	invalid := strings.Replace(validManifestJSON, `"sale_satang": null,`, `"sale_satang": null, "colour": "Black",`, 1)
	if _, err := DecodeManifest(strings.NewReader(invalid)); err == nil {
		t.Fatalf("unknown field was accepted")
	}
}

func TestDecodeManifestRejectsTrailingJSON(t *testing.T) {
	if _, err := DecodeManifest(strings.NewReader(validManifestJSON + `{}`)); err == nil {
		t.Fatalf("trailing object was accepted")
	}
}

func TestValidateRejectsSoldUnitColor(t *testing.T) {
	manifest := mustDecodeValid(t)
	manifest.Products[0].SoldUnitColor = stringPtr("Black")
	if err := manifest.Validate(); err == nil {
		t.Fatalf("sold_unit_color was accepted")
	}
}

func TestValidateRequiresColorEvidence(t *testing.T) {
	manifest := mustDecodeValid(t)
	manifest.Products[0].ColorEvidence = ""
	if err := manifest.Validate(); err == nil {
		t.Fatalf("catalog colors without evidence were accepted")
	}
}

func TestValidateRejectsHTTPURL(t *testing.T) {
	manifest := mustDecodeValid(t)
	manifest.Products[0].SourceProductURL = "http://www.telling-me.com/m/showpro.asp?id=102"
	if err := manifest.Validate(); err == nil {
		t.Fatalf("http source url was accepted")
	}
}

func TestValidateRejectsDuplicateSKUCaseInsensitive(t *testing.T) {
	manifest := mustDecodeValid(t)
	duplicate := manifest.Products[0]
	duplicate.Ref = "duplicate"
	duplicate.SKU = strings.ToLower(duplicate.SKU)
	manifest.Products = append(manifest.Products, duplicate)
	if err := manifest.Validate(); err == nil {
		t.Fatalf("duplicate sku was accepted")
	}
}

func TestValidateRejectsLocalImageOutsideAssets(t *testing.T) {
	manifest := mustDecodeValid(t)
	manifest.Products[0].LocalImagePath = "frontend/public/product-images/x.jpg"
	if err := manifest.Validate(); err == nil {
		t.Fatalf("local image outside backend assets was accepted")
	}
}

func TestValidateRejectsCostAndListNegative(t *testing.T) {
	manifest := mustDecodeValid(t)
	manifest.Products[0].CostSatang = -1
	if err := manifest.Validate(); err == nil {
		t.Fatalf("negative cost was accepted")
	}
}

func TestRepositoryManifestAndAssets(t *testing.T) {
	manifest, err := LoadManifest("../../data/products/manifest.json")
	if err != nil {
		t.Fatalf("LoadManifest: %v", err)
	}
	if len(manifest.Products) != 4 {
		t.Fatalf("repository manifest has %d products, want 4", len(manifest.Products))
	}
	wantAmounts := map[string][2]int64{
		"ipi-flash-75-pro":                       {175000, 219000},
		"atk-a9-ultimate-plus-magnetic-charging": {170000, 199000},
		"atk-n9-v2-ultimate":                     {87000, 155000},
		"dglow-clear":                            {78200, 88000},
	}
	for _, product := range manifest.Products {
		want, ok := wantAmounts[product.Ref]
		if !ok {
			t.Fatalf("unexpected manifest ref %q", product.Ref)
		}
		if product.CostSatang != want[0] || product.ListSatang != want[1] {
			t.Fatalf("%s amounts = %d/%d, want %d/%d", product.Ref, product.CostSatang, product.ListSatang, want[0], want[1])
		}
		if len(product.CatalogColors) == 0 {
			t.Fatalf("%s has no source-confirmed colors", product.Ref)
		}
		if product.SoldUnitColor != nil {
			t.Fatalf("%s asserts a sold unit color", product.Ref)
		}
		local := filepath.Join("..", "..", "..", filepath.FromSlash(product.LocalImagePath))
		info, err := os.Stat(local)
		if err != nil {
			t.Fatalf("%s local image %s: %v", product.Ref, product.LocalImagePath, err)
		}
		if info.Size() == 0 {
			t.Fatalf("%s local image is empty", product.Ref)
		}
	}
}

func mustDecodeValid(t *testing.T) Manifest {
	t.Helper()
	manifest, err := DecodeManifest(strings.NewReader(validManifestJSON))
	if err != nil {
		t.Fatalf("DecodeManifest: %v", err)
	}
	return manifest
}

const validManifestJSON = `{
  "schema": "raka.product-manifest/v1",
  "currency": "THB",
  "notes": ["test fixture"],
  "products": [
    {
      "ref": "ipi-flash-75-pro",
      "sku": "IPI-FLASH75PRO",
      "name": "IPI Flash 75 Pro Magnetic Switch Keyboard",
      "brand": "IPI",
      "model": "Flash 75 Pro",
      "category": "keyboard",
      "type": "simple",
      "cost_satang": 175000,
      "list_satang": 219000,
      "sale_satang": null,
      "source_product_url": "https://www.telling-me.com/m/showpro.asp?act=pro&id=102&lb=2&xh=31",
      "source_image_url": "https://telling-me.com/sys_m/uploadimages/detail_1788949830.jpg",
      "local_image_path": "backend/assets/product-images/ipi-flash-75-pro.jpg",
      "source_checked_at": "2026-10-12T00:00:00+07:00",
      "source_evidence": "Page heading Flash 75 Pro / IPI Flash75 Pro.",
      "catalog_colors": ["Silver", "Black"],
      "color_evidence": "Page lists Colors: Silver / Black.",
      "sold_unit_color": null,
      "image_note": "Catalog reference image; sold unit color is not asserted."
    }
  ]
}`
