import { formatCount, formatDate } from "@/lib/format";
import type {
  CustomerMetaDataType,
  CustomerMetaField,
  CustomerMetaInput,
  CustomerMetaScalar,
  CustomerMetaValue,
} from "@/types/api";

export type MetaValueResult = {
  value: CustomerMetaInput;
  invalid: boolean;
};

export function metaDraftFromValues(
  fields: CustomerMetaField[],
  values: CustomerMetaValue[],
): Record<string, string> {
  const byKey = new Map<string, CustomerMetaScalar | null>(
    values.map((entry) => [entry.key, entry.value]),
  );
  const draft: Record<string, string> = {};

  for (const field of fields) {
    draft[field.key] = metaScalarToDraft(
      field.data_type,
      byKey.get(field.key) ?? null,
    );
  }

  return draft;
}

export function metaScalarToDraft(
  dataType: CustomerMetaDataType,
  value: CustomerMetaScalar | null,
): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (dataType === "bool") {
    return value === true || value === "true" ? "true" : "false";
  }
  return String(value);
}

export function metaValueToInput(
  field: CustomerMetaField,
  raw: string,
): MetaValueResult {
  const trimmed = raw.trim();

  if (trimmed === "") {
    return { value: null, invalid: false };
  }

  if (field.data_type === "number") {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed)
      ? { value: parsed, invalid: false }
      : { value: null, invalid: true };
  }

  if (field.data_type === "bool") {
    if (trimmed === "true") {
      return { value: true, invalid: false };
    }
    if (trimmed === "false") {
      return { value: false, invalid: false };
    }
    return { value: null, invalid: true };
  }

  return { value: trimmed, invalid: false };
}

export function formatMetaValue(
  dataType: CustomerMetaDataType,
  value: CustomerMetaScalar | null,
): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (dataType === "bool") {
    return value === true || value === "true" ? "ใช่" : "ไม่ใช่";
  }
  if (dataType === "number" && typeof value === "number") {
    return formatCount(value);
  }
  if (dataType === "date" && typeof value === "string") {
    return formatDate(
      value.includes("T") ? value : `${value}T00:00:00`,
    );
  }
  return String(value);
}

export function isUrlMetaValue(
  dataType: CustomerMetaDataType,
  value: CustomerMetaScalar | null,
): value is string {
  return dataType === "url" && typeof value === "string" && value !== "";
}

export function mergeMetaValues(
  fields: CustomerMetaField[],
  current: CustomerMetaValue[],
  changes: Record<string, CustomerMetaInput>,
): CustomerMetaValue[] {
  const byKey = new Map(current.map((entry) => [entry.key, entry]));

  for (const field of fields) {
    if (!(field.key in changes)) {
      continue;
    }
    const value = changes[field.key];
    if (value === null) {
      byKey.delete(field.key);
      continue;
    }
    byKey.set(field.key, {
      key: field.key,
      label_th: field.label_th,
      data_type: field.data_type,
      value,
    });
  }

  return [...byKey.values()];
}