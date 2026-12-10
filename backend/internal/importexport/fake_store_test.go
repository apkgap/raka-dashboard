package importexport

import (
	"context"
	"strings"
	"time"
)

type fakeUpdate struct {
	ID    int64
	Patch ProductPatch
}

type fakeStore struct {
	products []CatalogProduct
	variants map[int64][]CatalogVariant
	created  []NewProduct
	updates  []fakeUpdate
	nextID   int64
}

func (f *fakeStore) FindBySKU(_ context.Context, sku string) ([]CatalogProduct, error) {
	var matches []CatalogProduct
	for _, product := range f.products {
		if product.SKU == nil {
			continue
		}
		if *product.SKU == sku || strings.EqualFold(strings.TrimSpace(*product.SKU), strings.TrimSpace(sku)) {
			matches = append(matches, product)
		}
	}
	return matches, nil
}

func (f *fakeStore) FindByBrandModel(_ context.Context, brand, model string) ([]CatalogProduct, error) {
	var matches []CatalogProduct
	for _, product := range f.products {
		if product.Brand == nil || product.Model == nil {
			continue
		}
		if normalizeKey(*product.Brand) == normalizeKey(brand) &&
			normalizeKey(*product.Model) == normalizeKey(model) {
			matches = append(matches, product)
		}
	}
	return matches, nil
}

func (f *fakeStore) ListVariants(_ context.Context, productID int64) ([]CatalogVariant, error) {
	return f.variants[productID], nil
}

func (f *fakeStore) CreateProduct(_ context.Context, product NewProduct) (int64, error) {
	f.nextID++
	id := 1000 + f.nextID
	sku := product.SKU
	brand := product.Brand
	model := product.Model
	category := product.Category
	imageURL := product.ImageURL
	sourceURL := product.SourceURL
	imageSourceURL := product.ImageSourceURL
	checkedAt := product.SourceCheckedAt
	f.products = append(f.products, CatalogProduct{
		ID:                 id,
		SKU:                &sku,
		Name:               product.Name,
		Brand:              &brand,
		Model:              &model,
		Category:           &category,
		PriceSatang:        product.PriceSatang,
		RegularPriceSatang: product.RegularPriceSatang,
		SalePriceSatang:    product.SalePriceSatang,
		CostSatang:         product.CostSatang,
		ImageURL:           &imageURL,
		SourceURL:          &sourceURL,
		ImageSourceURL:     &imageSourceURL,
		SourceCheckedAt:    &checkedAt,
		CatalogColors:      append([]string(nil), product.CatalogColors...),
	})
	f.created = append(f.created, product)
	return id, nil
}

func (f *fakeStore) UpdateProduct(_ context.Context, id int64, patch ProductPatch) error {
	f.updates = append(f.updates, fakeUpdate{ID: id, Patch: patch})
	for i := range f.products {
		if f.products[i].ID != id {
			continue
		}
		for _, value := range patch.Values {
			switch value.Column {
			case "name":
				f.products[i].Name = value.Value.(string)
			case "brand":
				text := value.Value.(string)
				f.products[i].Brand = &text
			case "model":
				text := value.Value.(string)
				f.products[i].Model = &text
			case "category":
				text := value.Value.(string)
				f.products[i].Category = &text
			case "price_satang":
				f.products[i].PriceSatang = value.Value.(int64)
			case "regular_price_satang":
				f.products[i].RegularPriceSatang = value.Value.(int64)
			case "sale_price_satang":
				amount := value.Value.(int64)
				f.products[i].SalePriceSatang = &amount
			case "cost_satang":
				f.products[i].CostSatang = value.Value.(int64)
			case "image_url":
				text := value.Value.(string)
				f.products[i].ImageURL = &text
			case "source_url":
				text := value.Value.(string)
				f.products[i].SourceURL = &text
			case "image_source_url":
				text := value.Value.(string)
				f.products[i].ImageSourceURL = &text
			case "source_checked_at":
				at := value.Value.(time.Time)
				f.products[i].SourceCheckedAt = &at
			case "catalog_colors":
				f.products[i].CatalogColors = value.Value.([]string)
			case "spec":
				f.products[i].Spec = value.Value.(map[string]string)
			case "spec_source_url":
				text := value.Value.(string)
				f.products[i].SpecSourceURL = &text
			case "image_path":
				text := value.Value.(string)
				f.products[i].ImagePath = &text
			}
		}
	}
	return nil
}
