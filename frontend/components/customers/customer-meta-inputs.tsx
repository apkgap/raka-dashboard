"use client";

import type { CustomerMetaField } from "@/types/api";
import { CustomerField } from "@/components/customers/customer-field";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { Input } from "@/components/ui/input";
import { ProvinceSelect } from "@/components/ui/province-select";
import { Textarea } from "@/components/ui/textarea";

const boolOptions = [
  { value: "true", label: "ใช่" },
  { value: "false", label: "ไม่ใช่" },
];

export function CustomerMetaInputs({
  fields,
  draft,
  onChange,
  errors,
  idPrefix,
  disabled,
}: {
  fields: CustomerMetaField[];
  draft: Record<string, string>;
  onChange: (key: string, value: string) => void;
  errors?: Record<string, string>;
  idPrefix: string;
  disabled?: boolean;
}) {
  if (fields.length === 0) {
    return null;
  }

  return (
    <div id="customers-customer-meta-inputs-div-1" data-testid="customers-customer-meta-inputs-div-1" className="grid gap-4 sm:grid-cols-2">
      {fields.map((field) => {
        const id = `${idPrefix}-${field.key}`;
        const error = errors?.[`meta.${field.key}`];
        const value = draft[field.key] ?? "";
        const label = field.is_required
          ? `${field.label_th} *`
          : field.label_th;
        const className =
          field.data_type === "long_text"
            ? "space-y-1.5 sm:col-span-2"
            : "space-y-1.5";

        return (
          <CustomerField
            key={field.key}
            label={label}
            htmlFor={id}
            hint={field.description ?? undefined}
            error={error}
            className={className}
          >
            {field.data_type === "long_text" ? (
              <Textarea data-testid="customers-customer-meta-inputs-Textarea-1" className="customers-customer-meta-inputs-Textarea-1"
                id={id}
                rows={3}
                value={value}
                onChange={(event) => onChange(field.key, event.target.value)}
                disabled={disabled}
                aria-invalid={!!error}
              />
            ) : field.data_type === "bool" ? (
              <FilterSelect
                id={id}
                value={value}
                onChange={(next) => onChange(field.key, next)}
                options={boolOptions}
                placeholder="ยังไม่ระบุ"
                disabled={disabled}
                className="h-9 w-full"
              />
            ) : field.data_type === "select" ? (
              <FilterSelect
                id={id}
                value={value}
                onChange={(next) => onChange(field.key, next)}
                options={field.options.map((option) => ({
                  value: option,
                  label: option,
                }))}
                placeholder="ยังไม่ระบุ"
                disabled={disabled}
                className="h-9 w-full"
              />
            ) : field.key === "province" ? (
              <ProvinceSelect
                id={id}
                value={value}
                onChange={(next) => onChange(field.key, next)}
                disabled={disabled}
                invalid={!!error}
              />
            ) : (
              <Input data-testid="customers-customer-meta-inputs-Input-1" className="customers-customer-meta-inputs-Input-1"
                id={id}
                type={
                  field.data_type === "number"
                    ? "number"
                    : field.data_type === "date"
                      ? "date"
                      : field.data_type === "url"
                        ? "url"
                        : "text"
                }
                inputMode={field.data_type === "number" ? "decimal" : undefined}
                step={field.data_type === "number" ? "any" : undefined}
                value={value}
                onChange={(event) => onChange(field.key, event.target.value)}
                disabled={disabled}
                placeholder={field.data_type === "url" ? "https://" : undefined}
                aria-invalid={!!error}
              />
            )}
          </CustomerField>
        );
      })}
    </div>
  );
}