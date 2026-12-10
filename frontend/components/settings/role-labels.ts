import type { Role } from "@/types/api";

// Order follows the API contract (read group first, then staff), so tables and
// badges read the same way as docs/api-contract.md §Access.
export const ROLE_ORDER: Role[] = [
  "owner",
  "admin",
  "manager",
  "viewer",
  "staff",
];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "เจ้าของร้าน",
  admin: "ผู้ดูแลระบบ",
  manager: "ผู้จัดการ",
  viewer: "ผู้ชม (อ่านอย่างเดียว)",
  staff: "พนักงานขาย",
};