package importexport

import (
	"encoding/json"
	"fmt"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const ManifestSchema = "raka.product-manifest/v1"

// Manifest is a curated, human-reviewed list of catalog facts. It is not a
// sales or receipt import: it never carries quantities, sale dates, or COGS.
type Manifest struct {
	Schema   string            `json:"schema"`
	Currency string            `json:"currency"`
	Notes    []string          `json:"notes,omitempty"`
	Products []ManifestProduct `json:"products"`
}

type ManifestProduct struct {
	Ref        string `json:"ref"`
	SKU        string `json:"sku"`
	Name       string `json:"name"`
	Brand      string `json:"brand"`
	Model      string `json:"model"`
	Category   string `json:"category"`
	Type       string `json:"type"`
	CostSatang int64  `json:"cost_satang"`
	ListSatang int64  `json:"list_satang"`
	SaleSatang *int64 `json:"sale_satang"`

	SourceProductURL string            `json:"source_product_url"`
	SourceImageURL   string            `json:"source_image_url"`
	LocalImagePath   string            `json:"local_image_path"`
	SourceCheckedAt  string            `json:"source_checked_at"`
	SourceEvidence   string            `json:"source_evidence"`
	CatalogColors    []string          `json:"catalog_colors"`
	ColorEvidence    string            `json:"color_evidence"`
	Spec             map[string]string `json:"spec,omitempty"`
	SpecSourceURL    string            `json:"spec_source_url,omitempty"`
	SoldUnitColor    *string           `json:"sold_unit_color"`
	ImageNote        string            `json:"image_note"`
}

// LoadManifest reads a manifest file with strict JSON decoding so a typo in a
// field name fails instead of silently dropping curated data.
func LoadManifest(path string) (Manifest, error) {
	file, err := os.Open(path)
	if err != nil {
		return Manifest{}, fmt.Errorf("open manifest: %w", err)
	}
	defer file.Close()

	manifest, err := DecodeManifest(file)
	if err != nil {
		return Manifest{}, fmt.Errorf("decode manifest %s: %w", path, err)
	}
	return manifest, nil
}

func DecodeManifest(r io.Reader) (Manifest, error) {
	decoder := json.NewDecoder(r)
	decoder.DisallowUnknownFields()

	var manifest Manifest
	if err := decoder.Decode(&manifest); err != nil {
		return Manifest{}, err
	}
	if err := decoder.Decode(new(struct{})); err != io.EOF {
		return Manifest{}, fmt.Errorf("manifest must contain exactly one JSON object")
	}

	if err := manifest.Validate(); err != nil {
		return Manifest{}, err
	}
	return manifest, nil
}

func (m Manifest) Validate() error {
	if m.Schema != ManifestSchema {
		return fmt.Errorf("schema must be %q, got %q", ManifestSchema, m.Schema)
	}
	if m.Currency != "THB" {
		return fmt.Errorf("currency must be THB, got %q", m.Currency)
	}
	if len(m.Products) == 0 {
		return fmt.Errorf("manifest contains no products")
	}

	seenRefs := make(map[string]struct{}, len(m.Products))
	seenSKUs := make(map[string]struct{}, len(m.Products))
	for i, product := range m.Products {
		if err := product.validate(); err != nil {
			return fmt.Errorf("products[%d] (%s): %w", i, product.Ref, err)
		}
		if _, exists := seenRefs[product.Ref]; exists {
			return fmt.Errorf("duplicate ref %q", product.Ref)
		}
		seenRefs[product.Ref] = struct{}{}

		skuKey := strings.ToUpper(product.SKU)
		if _, exists := seenSKUs[skuKey]; exists {
			return fmt.Errorf("duplicate sku %q", product.SKU)
		}
		seenSKUs[skuKey] = struct{}{}
	}
	return nil
}

func (p ManifestProduct) validate() error {
	required := map[string]string{
		"ref":                p.Ref,
		"sku":                p.SKU,
		"name":               p.Name,
		"brand":              p.Brand,
		"model":              p.Model,
		"category":           p.Category,
		"source_product_url": p.SourceProductURL,
		"source_image_url":   p.SourceImageURL,
		"source_checked_at":  p.SourceCheckedAt,
		"source_evidence":    p.SourceEvidence,
		"image_note":         p.ImageNote,
	}
	for field, value := range required {
		if strings.TrimSpace(value) == "" {
			return fmt.Errorf("%s is required", field)
		}
	}

	if p.Type != "" && p.Type != "simple" && p.Type != "variable" {
		return fmt.Errorf("type must be simple or variable when set, got %q", p.Type)
	}
	if p.CostSatang < 0 {
		return fmt.Errorf("cost_satang must be >= 0")
	}
	if p.ListSatang < 0 {
		return fmt.Errorf("list_satang must be >= 0")
	}
	if p.SaleSatang != nil && *p.SaleSatang < 0 {
		return fmt.Errorf("sale_satang must be >= 0 when set")
	}
	if err := validateHTTPSURL("source_product_url", p.SourceProductURL); err != nil {
		return err
	}
	if err := validateHTTPSURL("source_image_url", p.SourceImageURL); err != nil {
		return err
	}
	if _, err := time.Parse(time.RFC3339, p.SourceCheckedAt); err != nil {
		return fmt.Errorf("source_checked_at must be RFC3339: %w", err)
	}
	if err := validateLocalImagePath(p.LocalImagePath); err != nil {
		return err
	}

	// A catalog page can confirm which colors the model is sold in. It can
	// never confirm which color a particular sold unit was. Keep that fact
	// unset so downstream code cannot mistake a reference image for evidence.
	if p.SoldUnitColor != nil && strings.TrimSpace(*p.SoldUnitColor) != "" {
		return fmt.Errorf("sold_unit_color must be null: a catalog source cannot assert the sold unit color")
	}
	if len(p.Spec) > 0 && strings.TrimSpace(p.SpecSourceURL) == "" {
		return fmt.Errorf("spec_source_url is required when spec is set")
	}
	if strings.TrimSpace(p.SpecSourceURL) != "" {
		if err := validateHTTPSURL("spec_source_url", p.SpecSourceURL); err != nil {
			return err
		}
	}
	for key, value := range p.Spec {
		if strings.TrimSpace(key) == "" || strings.TrimSpace(value) == "" {
			return fmt.Errorf("spec keys and values must not be blank")
		}
	}
	if len(p.CatalogColors) > 0 && strings.TrimSpace(p.ColorEvidence) == "" {
		return fmt.Errorf("color_evidence is required when catalog_colors is set")
	}
	seenColors := make(map[string]struct{}, len(p.CatalogColors))
	for _, color := range p.CatalogColors {
		key := normalizeKey(color)
		if key == "" {
			return fmt.Errorf("catalog_colors must not contain empty values")
		}
		if _, exists := seenColors[key]; exists {
			return fmt.Errorf("duplicate catalog color %q", color)
		}
		seenColors[key] = struct{}{}
	}
	return nil
}

func validateHTTPSURL(field, raw string) error {
	parsed, err := url.Parse(raw)
	if err != nil {
		return fmt.Errorf("%s is not a valid URL: %w", field, err)
	}
	if parsed.Scheme != "https" || parsed.Host == "" {
		return fmt.Errorf("%s must be an absolute https URL", field)
	}
	return nil
}

func validateLocalImagePath(path string) error {
	if path == "" {
		return nil
	}
	if filepath.IsAbs(path) || strings.Contains(path, "..") {
		return fmt.Errorf("local_image_path must be a relative path without ..")
	}
	slashed := filepath.ToSlash(path)
	if !strings.HasPrefix(slashed, "backend/assets/product-images/") {
		return fmt.Errorf("local_image_path must live under backend/assets/product-images/, got %q", path)
	}
	switch strings.ToLower(filepath.Ext(slashed)) {
	case ".jpg", ".jpeg", ".png", ".webp":
	default:
		return fmt.Errorf("local_image_path must use .jpg, .jpeg, .png, or .webp")
	}
	return nil
}
