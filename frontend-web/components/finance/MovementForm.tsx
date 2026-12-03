"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Button,
  Card,
  ErrorMessage,
  InlineBanner,
  SuccessMessage,
  Tabs,
  TextField,
} from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { track } from "@/lib/analytics";
import { errorText } from "@/lib/errors";
import { readCategoriesCache, writeCategoriesCache } from "@/lib/finance/cache";
import { enqueue, type QueuePayload } from "@/lib/finance/offline-queue";
import { evaluateExpression, isAmountValid, toApiAmount } from "@/lib/finance/money";
import { getSession } from "@/lib/session";
import type { Category, Movement, MovementInput, MovementType } from "@/lib/types";
import { AmountKeypad } from "./AmountKeypad";
import { CategoryGrid } from "./CategoryGrid";
import { ProductField } from "./ProductField";

export interface MovementDraft {
  tipo: MovementType;
  monto: string;
  fecha: string;
  nota?: string | null;
  productName?: string | null;
}

interface PickedProduct {
  id: string;
  nombre: string;
  category_id?: string;
}

export interface MovementFormProps {
  currency: string;
  initial?: Movement | null;
  draft?: MovementDraft | null;
  readOnly?: boolean;
  onSaved?: (movement?: Movement) => void;
  onCancel?: () => void;
}

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function initialExpression(movement?: Movement | null): string {
  if (!movement) return "";
  return movement.monto;
}

export function MovementForm({
  currency,
  initial = null,
  draft = null,
  readOnly = false,
  onSaved,
  onCancel,
}: MovementFormProps) {
  const { t, formatLocale } = useI18n();

  const [tipo, setTipo] = useState<MovementType>(initial?.tipo ?? draft?.tipo ?? "expense");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    initial?.category.id ?? null,
  );
  const [expression, setExpression] = useState(initialExpression(initial) || (draft?.monto ?? ""));
  const [fecha, setFecha] = useState(initial?.fecha ?? draft?.fecha ?? todayIso());
  const [nota, setNota] = useState(initial?.nota ?? draft?.nota ?? "");
  const [productName, setProductName] = useState(
    initial?.product?.nombre ?? draft?.productName ?? "",
  );
  const [pickedProduct, setPickedProduct] = useState<PickedProduct | null>(initial?.product ?? null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const trackedSave = useRef(false);
  const hasAmount = useRef(false);
  hasAmount.current = expression.length > 0;

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);
    setCategoriesError(null);
    const userId = getSession()?.user.id ?? null;
    try {
      const data = await api.listCategories();
      setCategories(data.items);
      if (userId) writeCategoriesCache(userId, data.items);
    } catch (error) {
      const cached = userId ? readCategoriesCache(userId) : null;
      if (cached && cached.length > 0) {
        setCategories(cached);
      } else {
        setCategoriesError(errorText(error, t, t("common.errorUnexpected")));
      }
    } finally {
      setLoadingCategories(false);
    }
  }, [t]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const initialTipo = useRef(tipo);
  useEffect(() => {
    if (initial) return;
    track("movement_entry_start", { platform: "web", tipo: initialTipo.current });
    return () => {
      if (!trackedSave.current) {
        track("movement_entry_abandon", {
          platform: "web",
          has_amount: hasAmount.current,
        });
      }
    };
    // Entry/abandon are measured once per visit, not per state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleCategories = useMemo(
    () => categories.filter((category) => category.tipo === tipo),
    [categories, tipo],
  );

  useEffect(() => {
    setPickedProduct((current) =>
      current && current.category_id && current.category_id !== selectedCategoryId ? null : current,
    );
  }, [selectedCategoryId]);

  const handleTipoChange = (next: string) => {
    const nextTipo = next === "income" ? "income" : "expense";
    setTipo(nextTipo);
    setSuccess(null);
    setFormError(null);
    setDuplicate(false);
    setSelectedCategoryId((current) => {
      const category = categories.find((item) => item.id === current);
      return category && category.tipo === nextTipo ? current : null;
    });
  };

  const validate = (): boolean => {
    let valid = true;
    const amount = evaluateExpression(expression);
    if (!isAmountValid(amount)) {
      setAmountError(t("finance.new.validation.positive"));
      valid = false;
    } else {
      setAmountError(null);
    }
    if (!selectedCategoryId) {
      setCategoryError(t("finance.new.validation.category"));
      valid = false;
    } else {
      setCategoryError(null);
    }
    if (fecha > todayIso()) {
      setFormError(t("finance.new.validation.future"));
      valid = false;
    }
    return valid;
  };

  const queueOffline = (payload: QueuePayload): boolean => {
    const userId = getSession()?.user.id;
    if (!userId) return false;
    enqueue(userId, payload);
    trackedSave.current = true;
    track("movement_entry_success", {
      platform: "web",
      tipo: payload.tipo,
      used_product: Boolean(payload.product_id),
      used_calculator: /[+-]/.test(expression),
    });
    setDuplicate(false);
    setSuccess(t("finance.offline.savedLocally"));
    onSaved?.();
    return true;
  };

  const submit = async (allowDuplicate: boolean) => {
    if (readOnly) return;
    setFormError(null);
    setSuccess(null);
    if (!validate()) return;

    const offline = typeof navigator !== "undefined" && navigator.onLine === false;

    const offlinePayload: QueuePayload = {
      tipo,
      monto: toApiAmount(evaluateExpression(expression)),
      category_id: selectedCategoryId as string,
      product_id: tipo === "expense" ? (pickedProduct?.id ?? null) : null,
      category_nombre: categories.find((category) => category.id === selectedCategoryId)?.nombre ?? null,
      product_nombre: tipo === "expense" ? (productName.trim() || null) : null,
      fecha,
      nota: nota.trim() || null,
      allow_duplicate: allowDuplicate,
    };

    setSaving(true);
    try {
      if (offline && !initial) {
        queueOffline(offlinePayload);
        return;
      }

      let productId: string | null = tipo === "expense" ? (pickedProduct?.id ?? null) : null;
      if (tipo === "expense" && productName.trim() && selectedCategoryId && !productId) {
        const product = await api.createProduct(selectedCategoryId, productName.trim());
        productId = product.id;
      }

      const payload: MovementInput = {
        tipo,
        monto: toApiAmount(evaluateExpression(expression)),
        category_id: selectedCategoryId as string,
        product_id: productId,
        fecha,
        nota: nota.trim() || null,
        allow_duplicate: allowDuplicate,
      };

      const movement = initial
        ? await api.updateMovement(initial.id, payload)
        : await api.createMovement(payload);

      trackedSave.current = true;
      track("movement_entry_success", {
        platform: "web",
        tipo,
        used_product: Boolean(productId),
        used_calculator: /[+-]/.test(expression),
      });
      setDuplicate(false);
      setSuccess(t("finance.new.saved"));
      onSaved?.(movement);
    } catch (error) {
      if (
        !initial &&
        error instanceof ApiError &&
        error.status === 0 &&
        queueOffline(offlinePayload)
      ) {
        // Queued locally; the sync hook will retry when the network returns.
      } else if (
        !allowDuplicate &&
        error instanceof ApiError &&
        error.messageKey === "errors.details.duplicateMovement"
      ) {
        setDuplicate(true);
      } else {
        setFormError(errorText(error, t, t("common.errorUnexpected")));
      }
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: "expense", label: t("finance.tabs.expense") },
    { id: "income", label: t("finance.tabs.income") },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <Tabs
          items={tabs}
          activeId={tipo}
          onChange={handleTipoChange}
          label={t("finance.tabs.label")}
        />

        <div className="mt-4">
          <ErrorMessage
            message={categoriesError}
            action={
              categoriesError ? (
                <Button size="sm" variant="text" onClick={() => void loadCategories()}>
                  {t("common.retry")}
                </Button>
              ) : null
            }
          />

          {loadingCategories ? (
            <p role="status" className="py-6 text-center text-body-medium text-on-surface-variant">
              {t("app.loading")}
            </p>
          ) : (
            <CategoryGrid
              categories={visibleCategories}
              selectedId={selectedCategoryId}
              onSelect={(id) => {
                setSelectedCategoryId(id);
                setCategoryError(null);
              }}
              label={t("finance.new.chooseCategory")}
              emptyLabel={t("finance.categories.empty")}
            />
          )}
          {categoryError ? (
            <p role="alert" className="mt-2 text-body-small text-error">
              {categoryError}
            </p>
          ) : null}
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-title-large text-on-surface">{t("finance.new.amount")}</h2>
        <AmountKeypad
          expression={expression}
          onChange={(next) => {
            setExpression(next);
            setAmountError(null);
            setSuccess(null);
          }}
          onConfirm={() => {
            if (!isAmountValid(evaluateExpression(expression))) {
              setAmountError(t("finance.new.validation.positive"));
              return;
            }
            setAmountError(null);
            void submit(false);
          }}
          currency={currency}
          locale={formatLocale}
          label={t("finance.new.calculator.label")}
          equalsLabel={t("finance.new.calculator.equals")}
          confirmLabel={t("finance.new.calculator.confirm")}
          clearLabel={t("finance.new.calculator.clear")}
          disabled={readOnly}
          confirmDisabled={!isAmountValid(evaluateExpression(expression))}
        />
        {amountError ? (
          <p role="alert" className="mt-2 text-body-small text-error">
            {amountError}
          </p>
        ) : null}
      </Card>

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <TextField
                label={t("finance.new.date")}
                type="date"
                value={fecha}
                max={todayIso()}
                disabled={readOnly}
                onChange={(event) => setFecha(event.target.value)}
              />
            </div>
            <Button
              variant="tonal"
              onClick={() => setFecha(todayIso())}
              disabled={readOnly}
            >
              {t("finance.new.today")}
            </Button>
          </div>

          {tipo === "expense" ? (
            <ProductField
              categoryId={selectedCategoryId}
              value={productName}
              disabled={readOnly}
              onChange={(next) => {
                setProductName(next);
                setPickedProduct((current) =>
                  current && next.trim() === current.nombre ? current : null,
                );
              }}
              onPick={setPickedProduct}
            />
          ) : null}
        </div>

        <div className="mt-4">
          <TextField
            label={t("finance.new.note")}
            placeholder={t("finance.new.notePlaceholder")}
            value={nota}
            maxLength={280}
            disabled={readOnly}
            onChange={(event) => setNota(event.target.value)}
          />
        </div>
      </Card>

      <SuccessMessage message={success} />
      <ErrorMessage message={formError} />

      {duplicate ? (
        <InlineBanner
          tone="info"
          action={
            <div className="flex gap-2">
              <Button variant="text" size="sm" onClick={() => setDuplicate(false)}>
                {t("finance.new.duplicate.cancel")}
              </Button>
              <Button variant="tonal" size="sm" onClick={() => void submit(true)}>
                {t("finance.new.duplicate.continue")}
              </Button>
            </div>
          }
        >
          <strong className="block text-label-large">{t("finance.new.duplicate.title")}</strong>
          {t("finance.new.duplicate.body")}
        </InlineBanner>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void submit(false)} loading={saving} disabled={readOnly}>
          {t("finance.new.save")}
        </Button>
        {onCancel ? (
          <Button variant="text" onClick={onCancel} disabled={saving}>
            {t("common.cancel")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}