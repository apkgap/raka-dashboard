import { apiFetch, ensureCsrf } from "./client";

export type WarrantySection = {
  title: string;
  items: string[];
};

export type WarrantyPolicy = {
  shop_name: string;
  doc_title: string;
  doc_code: string;
  warranty_days: number;
  intro_text: string;
  sections: WarrantySection[];
  footer_note: string;
  contact_text: string;
  updated_at?: string | null;
};

export async function getWarrantyPolicy(): Promise<WarrantyPolicy> {
  return apiFetch<WarrantyPolicy>("/warranty-policy");
}

export async function updateWarrantyPolicy(
  policy: Omit<WarrantyPolicy, "updated_at">,
): Promise<WarrantyPolicy> {
  await ensureCsrf();
  return apiFetch<WarrantyPolicy>("/settings/warranty", {
    method: "PATCH",
    body: JSON.stringify(policy),
  });
}
