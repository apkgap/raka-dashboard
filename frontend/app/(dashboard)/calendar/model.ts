import type { CalendarEvent as Event } from "@/lib/api/calendar";

export const colors = {
  china: {
    pill: "border-[#ae4053] text-[#ae4053] aria-pressed:bg-[#ae4053] dark:border-[#ffacb4] dark:text-[#ffacb4] dark:aria-pressed:bg-[#ffacb4]",
    name: "จีน",
    tone: "bg-[#fae0e2] text-[#922d41] dark:bg-[#562c32] dark:text-[#ffd5d8]",
    dot: "bg-[#bf5162]",
  },
  thai: {
    pill: "border-[#32699d] text-[#32699d] aria-pressed:bg-[#32699d] dark:border-[#9fcbf5] dark:text-[#9fcbf5] dark:aria-pressed:bg-[#9fcbf5]",
    name: "ราชการไทย",
    tone: "bg-[#dce9f9] text-[#204e7a] dark:bg-[#263d56] dark:text-[#c4e0fc]",
    dot: "bg-[#5185b9]",
  },
  business: {
    pill: "border-[#92611a] text-[#92611a] aria-pressed:bg-[#92611a] dark:border-[#eac17b] dark:text-[#eac17b] dark:aria-pressed:bg-[#eac17b]",
    name: "เอกชน",
    tone: "bg-[#f5e8c7] text-[#70460b] dark:bg-[#49391c] dark:text-[#ffe4a9]",
    dot: "bg-[#bd892e]",
  },
  installment: {
    pill: "border-[#7446b5] text-[#7446b5] aria-pressed:bg-[#7446b5] dark:border-[#c8a7fa] dark:text-[#c8a7fa] dark:aria-pressed:bg-[#c8a7fa]",
    name: "ผ่อนชำระ",
    tone: "bg-[#efe2fa] text-[#5e2d8a] dark:bg-[#3d294f] dark:text-[#e6d0fa]",
    dot: "bg-[#8b5cf6]",
  },
  shipment: {
    pill: "border-[#16766f] text-[#16766f] aria-pressed:bg-[#16766f] dark:border-[#79d3c6] dark:text-[#79d3c6] dark:aria-pressed:bg-[#79d3c6]",
    name: "คิวจัดส่ง",
    tone: "bg-[#dff2ef] text-[#1a5e56] dark:bg-[#1f3f3a] dark:text-[#bfece5]",
    dot: "bg-[#2a9d8f]",
  },
  note: {
    pill: "border-[#487347] text-[#487347] aria-pressed:bg-[#487347] dark:border-[#a3ce95] dark:text-[#a3ce95] dark:aria-pressed:bg-[#a3ce95]",
    name: "โน้ตของฉัน",
    tone: "bg-[#dcead6] text-[#2b5324] dark:bg-[#2b432b] dark:text-[#dfefda]",
    dot: "bg-[#639262]",
  },
};
export const categories = Object.keys(colors) as Event["category"][];
export const months = Array.from({ length: 12 }, (_, m) =>
  new Date(2027, m, 1).toLocaleDateString("th-TH", { month: "long" }),
);
export const weekdays = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
export function key(e: Event) {
  return e.category + "-" + e.id;
}
export function dateKey(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
}
export function label(day: string, full = false) {
  return new Date(day).toLocaleDateString(
    "th-TH",
    full
      ? { dateStyle: "full", timeZone: "Asia/Bangkok" }
      : { day: "numeric", month: "short", timeZone: "Asia/Bangkok" },
  );
}
export function period(e: Event) {
  if (e.start === e.end)
    return label(e.start) + (e.clock ? " · " + e.clock + " น." : "");
  return (
    (e.start.slice(0, 7) === e.end.slice(0, 7)
      ? Number(e.start.slice(-2))
      : label(e.start)) +
    "–" +
    label(e.end)
  );
}
export function includesDay(e: Event, d: string) {
  return e.start <= d && e.end >= d;
}
export function weekRows(year: number, month: number) {
  const offset = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((length + offset) / 7) }, (_, i) =>
    weekdays.map((_, j) => dateKey(year, month, 1 - offset + i * 7 + j)),
  );
}
// Assign each visible interval to the first lane with no overlap.
export function strips(days: string[], events: Event[]) {
  const lanes: number[] = [];
  return events.flatMap((event) => {
    const start = days.findIndex((day) => includesDay(event, day));
    if (start < 0) return [];
    const end = days.reduce(
      (last, d, i) => (includesDay(event, d) ? i : last),
      start,
    );
    let row = lanes.findIndex((col) => col < start);
    if (row < 0) row = lanes.length;
    lanes[row] = end;
    return [{ event, start, end, row }];
  });
}
