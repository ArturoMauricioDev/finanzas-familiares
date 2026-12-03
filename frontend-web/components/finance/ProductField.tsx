"use client";

import { Check, Tag } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import { TextField } from "@/components/ui";
import { api } from "@/lib/api";
import { readProductsCache, writeProductsCache } from "@/lib/finance/cache";
import { getSession } from "@/lib/session";
import type { Product } from "@/lib/types";

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export interface ProductFieldProps {
  categoryId: string | null;
  value: string;
  onChange: (value: string) => void;
  onPick?: (product: Product) => void;
  disabled?: boolean;
}

/**
 * Optional product input for expenses. Suggests products already used in the
 * chosen category so the same product is reused instead of duplicated.
 */
export function ProductField({
  categoryId,
  value,
  onChange,
  onPick,
  disabled = false,
}: ProductFieldProps) {
  const { t } = useI18n();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (!categoryId) {
      setProducts([]);
      return;
    }
    setLoading(true);
    setFailed(false);
    const userId = getSession()?.user.id ?? null;
    try {
      const data = await api.listProducts(categoryId);
      setProducts(data.items);
      if (userId) writeProductsCache(userId, categoryId, data.items);
    } catch {
      const cached = userId ? readProductsCache(userId, categoryId) : null;
      if (cached && cached.length > 0) {
        setProducts(cached);
      } else {
        setFailed(true);
        setProducts([]);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    void load();
  }, [load]);

  const typed = normalize(value);
  const suggestions = useMemo(() => {
    if (!typed) return products.slice(0, 6);
    return products.filter((product) => normalize(product.nombre).includes(typed)).slice(0, 6);
  }, [products, typed]);

  const exactMatch = useMemo(
    () => products.find((product) => normalize(product.nombre) === typed) ?? null,
    [products, typed],
  );

  return (
    <div className="space-y-2">
      <TextField
        label={t("finance.new.product")}
        placeholder={t("finance.new.productPlaceholder")}
        value={value}
        maxLength={80}
        disabled={disabled || !categoryId}
        hint={!categoryId ? t("finance.new.chooseCategory") : undefined}
        onChange={(event) => onChange(event.target.value)}
      />

      {exactMatch ? (
        <p role="status" className="flex items-center gap-2 text-body-small text-on-surface-variant">
          <Check aria-hidden="true" className="h-4 w-4" />
          {t("finance.new.productReuse")}
        </p>
      ) : null}

      {!exactMatch && suggestions.length > 0 ? (
        <div>
          <p id="product-suggestions-label" className="text-label-small text-on-surface-variant">
            {t("finance.new.productSuggestions")}
          </p>
          <ul
            aria-labelledby="product-suggestions-label"
            className="mt-1 flex flex-wrap gap-1.5"
          >
            {suggestions.map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange(product.nombre);
                    onPick?.(product);
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-sm border border-outline-variant bg-surface px-3 text-label-medium text-on-surface transition-colors hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                >
                  <Tag aria-hidden="true" className="h-4 w-4" />
                  {product.nombre}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {failed ? (
        <button
          type="button"
          onClick={() => void load()}
          className="text-body-small text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("common.retry")}
        </button>
      ) : null}

      {loading ? (
        <p role="status" className="text-body-small text-on-surface-variant">
          {t("app.loading")}
        </p>
      ) : null}
    </div>
  );
}