package httpserver

import "testing"

// findPriceBucket returns the label of the bucket a value lands in, read back
// from the payload the frontend would receive.
func findPriceBucket(t *testing.T, buckets []priceBucket, value int64) string {
	t.Helper()
	index := priceBucketIndex(value)
	if index < 0 || index >= len(buckets) {
		t.Fatalf("value %d maps to bucket %d, outside %d buckets", value, index, len(buckets))
	}
	return buckets[index].Label
}

// TestPriceBucketLabels pins the fixed edges: 500-baht steps from 0 to 5,000,
// then an open-ended 5,000+ bucket. The label is what a chart prints, so it is
// part of the contract.
func TestPriceBucketLabels(t *testing.T) {
	expected := []string{
		"0–500", "500–1,000", "1,000–1,500", "1,500–2,000", "2,000–2,500",
		"2,500–3,000", "3,000–3,500", "3,500–4,000", "4,000–4,500", "4,500–5,000",
		"5,000+",
	}
	if len(priceBucketLabels) != len(expected) {
		t.Fatalf("expected %d buckets, got %d: %v", len(expected), len(priceBucketLabels), priceBucketLabels)
	}
	for i, label := range expected {
		if priceBucketLabels[i] != label {
			t.Errorf("bucket %d label is %q, expected %q", i, priceBucketLabels[i], label)
		}
	}
}

// TestPriceBucketBoundaries walks every edge: a value on the edge belongs to the
// bucket that starts there, a value one satang below belongs to the bucket
// before it.
func TestPriceBucketBoundaries(t *testing.T) {
	buckets := priceBuckets(nil)

	cases := []struct {
		value int64
		want  string
	}{
		{0, "0–500"},
		{1, "0–500"},
		{49999, "0–500"},     // one satang below 500 baht
		{50000, "500–1,000"}, // exactly 500 baht
		{99999, "500–1,000"},
		{100000, "1,000–1,500"},
		{250000, "2,500–3,000"},
		{499999, "4,500–5,000"},
		{500000, "5,000+"},      // exactly 5,000 baht is the last bucket
		{500001, "5,000+"},      // and everything above it stays there
		{333100, "3,000–3,500"}, // the most expensive product today
	}

	for _, tc := range cases {
		if got := findPriceBucket(t, buckets, tc.value); got != tc.want {
			t.Errorf("value %d lands in %q, expected %q", tc.value, got, tc.want)
		}
	}
}

// TestPriceBucketsEmpty proves an empty catalog still returns the fixed shape
// with zero counts, never null and never a missing bucket.
func TestPriceBucketsEmpty(t *testing.T) {
	buckets := priceBuckets(nil)

	if buckets == nil {
		t.Fatal("expected an empty-catalog histogram, got nil")
	}
	if len(buckets) != priceBucketCount {
		t.Fatalf("expected %d buckets, got %d", priceBucketCount, len(buckets))
	}
	for i, bucket := range buckets {
		if bucket.Count != 0 {
			t.Errorf("bucket %d has count %d, expected 0", i, bucket.Count)
		}
		if bucket.Label == "" {
			t.Errorf("bucket %d has no label", i)
		}
	}
}

// TestPriceBucketsAboveLastBucket covers the open end: several products above
// 5,000 baht all pile into the one 5,000+ bar.
func TestPriceBucketsAboveLastBucket(t *testing.T) {
	buckets := priceBuckets([]int64{500000, 600000, 999999, 10000000})

	if got := buckets[len(buckets)-1].Count; got != 4 {
		t.Fatalf("expected 4 products in %q, got %d", buckets[len(buckets)-1].Label, got)
	}
	for i, bucket := range buckets[:len(buckets)-1] {
		if bucket.Count != 0 {
			t.Errorf("bucket %d (%q) has count %d, expected 0", i, bucket.Label, bucket.Count)
		}
	}
}

// TestPriceBucketsEveryValueLandsOnce is the invariant the chart relies on: the
// bars add up to the number of products, so no price can be dropped or counted
// twice.
func TestPriceBucketsEveryValueLandsOnce(t *testing.T) {
	values := []int64{0, 0, 1, 49999, 50000, 50000, 123456, 499999, 500000, 2000000}
	buckets := priceBuckets(values)

	var sum int64
	for _, bucket := range buckets {
		sum += bucket.Count
	}
	if sum != int64(len(values)) {
		t.Fatalf("bucket counts sum to %d, expected %d", sum, len(values))
	}

	if got := buckets[priceBucketIndex(50000)].Count; got != 2 {
		t.Errorf("expected 2 products in the 500–1,000 bucket, got %d", got)
	}
}

// TestBahtLabel checks the thousands separator the labels are built from.
func TestBahtLabel(t *testing.T) {
	cases := map[int64]string{
		0:      "0",
		50000:  "500",
		100000: "1,000",
		499999: "4,999",
		500000: "5,000",
		333100: "3,331",
	}
	for satang, want := range cases {
		if got := bahtLabel(satang); got != want {
			t.Errorf("bahtLabel(%d) = %q, expected %q", satang, got, want)
		}
	}
}

// TestMixGroupListAddsUnknownGroup proves the gap is drawn: a breakdown with no
// unknown row still gets one, with the Thai label and zero customers.
func TestMixGroupListAddsUnknownGroup(t *testing.T) {
	shaped := mixGroupList([]mixGroup{
		{Code: "M", Label: "ชาย", Customers: 121},
		{Code: "F", Label: "หญิง", Customers: 11},
	})

	if len(shaped) != 3 {
		t.Fatalf("expected 3 groups (2 known + unknown), got %d: %+v", len(shaped), shaped)
	}
	last := shaped[len(shaped)-1]
	if last.Code != unknownGroupCode || last.Label != unknownGroupLabel {
		t.Fatalf("expected the last group to be %q/%q, got %q/%q",
			unknownGroupCode, unknownGroupLabel, last.Code, last.Label)
	}
	if last.Customers != 0 || last.RevenueSatang != 0 {
		t.Fatalf("expected the added unknown group to be empty, got %+v", last)
	}
}

// TestMixGroupListKeepsUnknownGroup proves an unknown group from SQL is kept
// once, relabelled in Thai, and pinned last even when it is not the smallest.
func TestMixGroupListKeepsUnknownGroup(t *testing.T) {
	shaped := mixGroupList([]mixGroup{
		{Code: "M", Label: "ชาย", Customers: 121, RevenueSatang: 1000},
		{Code: unknownGroupCode, Label: "", Customers: 17, RevenueSatang: 500},
		{Code: "F", Label: "หญิง", Customers: 11, RevenueSatang: 250},
	})

	if len(shaped) != 3 {
		t.Fatalf("expected 3 groups, got %d: %+v", len(shaped), shaped)
	}
	last := shaped[len(shaped)-1]
	if last.Code != unknownGroupCode {
		t.Fatalf("expected the unknown group last, got %+v", shaped)
	}
	if last.Label != unknownGroupLabel {
		t.Fatalf("expected label %q on the unknown group, got %q", unknownGroupLabel, last.Label)
	}
	if last.Customers != 17 || last.RevenueSatang != 500 {
		t.Fatalf("unknown group lost its counts: %+v", last)
	}
	if shaped[0].Code != "M" || shaped[1].Code != "F" {
		t.Fatalf("expected known groups largest first, got %+v", shaped)
	}
}

// TestMixGroupListEmptyCode proves a null-ish code coming out of a join becomes
// the unknown group instead of an empty key a chart cannot label.
func TestMixGroupListEmptyCode(t *testing.T) {
	shaped := mixGroupList([]mixGroup{{Code: "", Label: "", Customers: 4, RevenueSatang: 25}})

	if len(shaped) != 1 {
		t.Fatalf("expected a single group, got %d: %+v", len(shaped), shaped)
	}
	if shaped[0].Code != unknownGroupCode || shaped[0].Label != unknownGroupLabel {
		t.Fatalf("expected %q/%q, got %q/%q",
			unknownGroupCode, unknownGroupLabel, shaped[0].Code, shaped[0].Label)
	}
	if shaped[0].Customers != 4 || shaped[0].RevenueSatang != 25 {
		t.Fatalf("counts were dropped: %+v", shaped[0])
	}
}

// TestMixGroupListEmpty proves a breakdown with no rows is still a valid, non
// nil list holding the unknown bucket, so the JSON is []-shaped and not null.
func TestMixGroupListEmpty(t *testing.T) {
	for name, input := range map[string][]mixGroup{"nil": nil, "empty": {}} {
		shaped := mixGroupList(input)
		if shaped == nil {
			t.Fatalf("%s: expected a non-nil slice", name)
		}
		if len(shaped) != 1 || shaped[0].Code != unknownGroupCode {
			t.Fatalf("%s: expected only the unknown group, got %+v", name, shaped)
		}
	}
}

// TestMixGroupListSortsTiesByCode keeps the payload stable between runs when two
// groups have the same customer count.
func TestMixGroupListSortsTiesByCode(t *testing.T) {
	shaped := mixGroupList([]mixGroup{
		{Code: "pickup", Label: "นัดรับ", Customers: 16},
		{Code: "admin_group", Label: "กลางแอดมินกลุ่ม", Customers: 16},
		{Code: "mess", Label: "แมส", Customers: 36},
	})

	if shaped[0].Code != "mess" {
		t.Fatalf("expected the largest group first, got %+v", shaped)
	}
	if shaped[1].Code != "admin_group" || shaped[2].Code != "pickup" {
		t.Fatalf("expected ties ordered by code, got %+v", shaped)
	}
}
