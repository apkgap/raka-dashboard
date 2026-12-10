const thbFormatter = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat("th-TH");

const dateFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "2-digit",
  month: "short",
});

const dateTimeFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const percentFormatter = new Intl.NumberFormat("th-TH", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const monthFormatter = new Intl.DateTimeFormat("th-TH", {
  month: "short",
  year: "numeric",
});

export function formatTHB(satang: number): string {
  return thbFormatter.format(satang / 100);
}

export function formatBahtInput(satang: number): string {
  return (satang / 100).toFixed(2).replace(/\.00$/, "");
}

export function parseBahtInput(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const baht = Number(trimmed);
  if (!Number.isFinite(baht)) {
    return null;
  }
  return Math.round(baht * 100);
}

export function formatSatangForAxis(satang: number): string {
  const baht = satang / 100;
  if (Math.abs(baht) >= 1_000_000) {
    return `${(baht / 1_000_000).toLocaleString("th-TH", {
      maximumFractionDigits: 1,
    })} ล้าน`;
  }
  if (Math.abs(baht) >= 1_000) {
    return `${(baht / 1_000).toLocaleString("th-TH", {
      maximumFractionDigits: 1,
    })} พัน`;
  }
  return numberFormatter.format(baht);
}

export function formatCount(value: number): string {
  return numberFormatter.format(value);
}

export function formatMargin(basisPoints: number): string {
  return percentFormatter.format(basisPoints / 10_000);
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return dateTimeFormatter.format(date);
}

export function formatMonth(value: string): string {
  const date = new Date(`${value}-01T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return monthFormatter.format(date);
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return dateFormatter.format(date);
}

export function formatShortDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return shortDateFormatter.format(date);
}

export function toDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function daysAgo(days: number): Date {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - days);
  return date;
}