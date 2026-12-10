const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1"
).replace(/\/$/, "");

// Product images are served by the API outside /api/v1, so the path is derived
// from the API base by dropping the version segment.
const MEDIA_BASE_URL = API_BASE_URL.replace(/\/api\/v1$/, "");

export function productImageUrl(path: string | null | undefined): string | null {
  if (!path) {
    return null;
  }
  return `${MEDIA_BASE_URL}/media/products/${encodeURIComponent(path)}`;
}
