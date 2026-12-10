// Thai labels for the issue codes returned by GET /data-quality.
//
// This map mirrors the one in app/(dashboard)/quality/page.tsx, which renders
// the per-entity detail rows. The two places must stay in sync until a shared
// module is extracted; the codes themselves come from v_data_quality.
export type DataQualityIssueMeta = {
  label: string;
  description: string;
};

export const DATA_QUALITY_ISSUE_META: Record<string, DataQualityIssueMeta> = {
  order_without_chat_thread: {
    label: "ออเดอร์ที่ไม่มีแชทเชื่อม",
    description: "ออเดอร์ไม่ได้ผูกกับแชทลูกค้า จึงตามบทสนทนาย้อนหลังไม่ได้",
  },
  chat_thread_without_customer: {
    label: "แชทที่ยังไม่ผูกกับลูกค้า",
    description: "แชทที่ยังไม่ได้เชื่อมกับข้อมูลลูกค้าในระบบ",
  },
  product_unlinked: {
    label: "สินค้าในออเดอร์ที่ไม่มีในคลัง",
    description: "บรรทัดออเดอร์ที่ไม่ได้อ้างถึงสินค้าในแคตตาล็อก",
  },
  order_profit_negative: {
    label: "ออเดอร์ที่ขาดทุน",
    description: "ออเดอร์ที่กำไรติดลบหลังหักต้นทุนและค่าธรรมเนียม",
  },
  legacy_profit_mismatch: {
    label: "กำไรเดิมไม่ตรงกับที่คำนวณ",
    description: "คอลัมน์กำไรจากสมุดงานไม่เท่ากับยอดขายลบต้นทุน",
  },
  customer_without_traits: {
    label: "ลูกค้าที่ยังไม่มีเกรด",
    description: "ลูกค้าที่ยังไม่ได้ระบุเกรดราคา การคุย หรือความเร่งด่วน",
  },
};

export function dataQualityIssueLabel(issue: string): string {
  return DATA_QUALITY_ISSUE_META[issue]?.label ?? issue;
}

export function dataQualityIssueDescription(issue: string): string {
  return (
    DATA_QUALITY_ISSUE_META[issue]?.description ?? "ตรวจสอบข้อมูลรายการนี้"
  );
}