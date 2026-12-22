"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import { IconButton, Stepper } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { track } from "@/lib/analytics";
import { errorText } from "@/lib/errors";
import { peekCategories, refreshCategories } from "@/lib/finance/context";
import { enqueue, type QueuePayload } from "@/lib/finance/offline-queue";
import { evaluateExpression, isAmountValid, toApiAmount } from "@/lib/finance/money";
import { mark } from "@/lib/perf";
import { getSession } from "@/lib/session";
import type { Category, Movement, MovementInput, MovementType, Product } from "@/lib/types";

import { CategoryManagerDialog } from "./CategoryManagerDialog";
import { MovementStepAmount } from "./MovementStepAmount";
import { MovementStepCategory } from "./MovementStepCategory";
import { MovementStepDetails } from "./MovementStepDetails";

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
  /**
   * Petición de catálogo ya iniciada por la pantalla que abre el wizard. Se
   * consume una sola vez para no repetir `GET /categories` al montar.
   */
  prefetchedCategories?: Promise<Category[]> | null;
  onSaved?: (movement?: Movement) => void;
  onCancel?: () => void;
}

type WizardStep = 1 | 2 | 3;

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function initialExpression(movement?: Movement | null): string {
  if (!movement) return "";
  return movement.monto;
}

function readCachedCategories(): Category[] | null {
  const userId = getSession()?.user.id ?? null;
  if (!userId) return null;
  const cached = peekCategories(userId);
  return cached && cached.length > 0 ? cached : null;
}

export function MovementForm({
  currency,
  initial = null,
  draft = null,
  readOnly = false,
  prefetchedCategories = null,
  onSaved,
  onCancel,
}: MovementFormProps) {
  const { t, formatLocale } = useI18n();

  const [step, setStep] = useState<WizardStep>(1);
  const [tipo, setTipo] = useState<MovementType>(initial?.tipo ?? draft?.tipo ?? "expense");
  const [cachedCategories] = useState<Category[] | null>(readCachedCategories);
  const initialCategoriesRequest = useRef<Promise<Category[]> | null>(prefetchedCategories);
  const [categories, setCategories] = useState<Category[]>(cachedCategories ?? []);
  const [loadingCategories, setLoadingCategories] = useState(!cachedCategories);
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
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [categoryScreen, setCategoryScreen] = useState<"create" | "settings" | null>(null);
  const [categoryScreenTipo, setCategoryScreenTipo] = useState<MovementType>("expense");
  const trackedSave = useRef(false);
  const hasAmount = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  const step1Marked = useRef(false);
  hasAmount.current = expression.length > 0;

  const loadCategories = useCallback(async () => {
    const userId = getSession()?.user.id ?? null;
    const cached = (userId ? peekCategories(userId) : null) ?? cachedCategories;
    if (cached && cached.length > 0) {
      setCategories(cached);
      setLoadingCategories(false);
    } else {
      setLoadingCategories(true);
    }
    setCategoriesError(null);
    const request = initialCategoriesRequest.current ?? refreshCategories(userId);
    initialCategoriesRequest.current = null;
    try {
      const items = await request;
      setCategories(items);
    } catch (error) {
      const authFailure = error instanceof ApiError && (error.status === 401 || error.status === 403);
      const fallback = !authFailure ? ((userId ? peekCategories(userId) : null) ?? cached) : null;
      if (fallback && fallback.length > 0) {
        setCategories(fallback);
      } else {
        setCategoriesError(errorText(error, t, t("common.errorUnexpected")));
      }
    } finally {
      setLoadingCategories(false);
    }
  }, [cachedCategories, t]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (step !== 1 || loadingCategories || step1Marked.current) return;
    step1Marked.current = true;
    mark("kitho:wizard:step1-ready");
  }, [step, loadingCategories]);

  useEffect(() => {
    setIsAdmin(getSession()?.user.role === "admin");
  }, []);

  const openCategoryScreen = (screen: "create" | "settings") => {
    if (!isAdmin || readOnly) return;
    setCategoryScreenTipo(tipo);
    setCategoryScreen(screen);
  };

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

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

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    setDetailsError(null);
    setSuccess(null);
    setStep(2);
  };

  const handleDetailsContinue = () => {
    if (fecha > todayIso()) {
      setDetailsError(t("finance.new.validation.future"));
      return;
    }
    if (!selectedCategoryId) {
      setDetailsError(t("finance.new.validation.category"));
      return;
    }
    setDetailsError(null);
    setFormError(null);
    setStep(3);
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
      setFormError(t("finance.new.validation.category"));
      valid = false;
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

  const handleAmountConfirm = () => {
    if (!isAmountValid(evaluateExpression(expression))) {
      setAmountError(t("finance.new.validation.positive"));
      return;
    }
    setAmountError(null);
    void submit(false);
  };

  const stepTitles = [
    t("finance.new.steps.category"),
    t("finance.new.steps.details"),
    t("finance.new.steps.amount"),
  ];
  const progressLabel = t("finance.new.progress", { current: step, total: 3 });

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Stepper
            current={step}
            total={3}
            titles={stepTitles}
            progressLabel={progressLabel}
            announce={`${progressLabel}: ${stepTitles[step - 1]}`}
          />
        </div>
        <IconButton
          label={t("common.cancel")}
          onClick={onCancel}
          disabled={saving}
          className="h-11 w-11 shrink-0"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </IconButton>
      </div>

      {step === 1 ? (
        <MovementStepCategory
          tipo={tipo}
          categories={categories}
          loading={loadingCategories}
          error={categoriesError}
          selectedId={selectedCategoryId}
          readOnly={readOnly}
          showContinue={readOnly || Boolean(initial)}
          isAdmin={isAdmin}
          onCreateCategory={() => openCategoryScreen("create")}
          onOpenSettings={() => openCategoryScreen("settings")}
          headingRef={headingRef}
          onTipoChange={handleTipoChange}
          onSelect={handleCategorySelect}
          onRetry={() => void loadCategories()}
          onContinue={() => setStep(2)}
        />
      ) : null}

      {step === 2 ? (
        <MovementStepDetails
          tipo={tipo}
          categoryId={selectedCategoryId}
          fecha={fecha}
          today={todayIso()}
          productName={productName}
          nota={nota}
          readOnly={readOnly}
          error={detailsError}
          headingRef={headingRef}
          onFechaChange={(value) => {
            setFecha(value);
            setDetailsError(null);
          }}
          onProductChange={(value) => {
            setProductName(value);
            setPickedProduct((current) =>
              current && value.trim() === current.nombre ? current : null,
            );
          }}
          onPickProduct={(product: Product | null) => setPickedProduct(product)}
          onNotaChange={setNota}
          onBack={() => setStep(1)}
          onContinue={handleDetailsContinue}
        />
      ) : null}

      {step === 3 ? (
        <MovementStepAmount
          expression={expression}
          currency={currency}
          locale={formatLocale}
          amountError={amountError}
          saveError={formError}
          success={success}
          duplicate={duplicate}
          saving={saving}
          readOnly={readOnly}
          headingRef={headingRef}
          onChange={(next) => {
            setExpression(next);
            setAmountError(null);
            setSuccess(null);
          }}
          onConfirm={handleAmountConfirm}
          onBack={() => setStep(2)}
          onDuplicateCancel={() => setDuplicate(false)}
          onDuplicateContinue={() => void submit(true)}
        />
      ) : null}

      <CategoryManagerDialog
        open={categoryScreen !== null}
        mode={categoryScreen ?? "settings"}
        tipo={categoryScreenTipo}
        onClose={() => setCategoryScreen(null)}
        onChanged={() => void loadCategories()}
      />
    </div>
  );
}