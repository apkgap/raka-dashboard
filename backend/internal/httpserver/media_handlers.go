package httpserver

import (
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"
)

// Product images are files the API owns, not remote URLs. Serving them here
// keeps a product page working when a shop moves an image, and stops every
// visitor from calling the original site.
//
// The route is deliberately outside /api/v1: it answers an <img src>, not JSON,
// and it has no session requirement because a product photo is catalogue
// material, not customer data.
//
// Only a bare file name is accepted. The name pattern rules out ./, .., and any
// path separator before the path join, so a crafted URL cannot escape the
// directory.

var productImageName = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(webp|jpe?g|png)$`)

func (s *Server) handleProductImage(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "file")
	if !productImageName.MatchString(name) {
		writeError(w, http.StatusNotFound, "image_not_found", "image not found")
		return
	}

	path := filepath.Join(productImageDir(), name)
	info, err := os.Stat(path)
	if err != nil || info.IsDir() {
		writeError(w, http.StatusNotFound, "image_not_found", "image not found")
		return
	}

	w.Header().Set("Cache-Control", "public, max-age=86400")
	w.Header().Set("Content-Type", imageContentType(name))
	http.ServeFile(w, r, path)
}

func imageContentType(name string) string {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".webp":
		return "image/webp"
	case ".png":
		return "image/png"
	default:
		return "image/jpeg"
	}
}

// productImageDir resolves where the files live. A relative default keeps the
// repo working when the API runs from backend/, and the env override lets a
// deployment point at a mounted volume.
func productImageDir() string {
	if dir := strings.TrimSpace(os.Getenv("PRODUCT_IMAGE_DIR")); dir != "" {
		return dir
	}
	return filepath.Join("assets", "product-images")
}
