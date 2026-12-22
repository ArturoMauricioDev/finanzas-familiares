import { X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Button, IconButton, Stepper } from "../ui";
import { ApiError, api } from "../../lib/api";
import { track } from "../../lib/analytics";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../lib/errors";
import { isOnline } from "../../lib/finance/connectivity";
import {
  getMemoryCategories,
  peekCategories,
  refreshCategories,
} from "../../lib/finance/context";
import { enqueue, type QueuePayload } from "../../lib/finance/offline-queue";
import { playConfirmSound } from "../../lib/finance/sounds";
import {
  evaluateExpression,
  hasPendingOperation,
  isAmountValid,
  toApiAmount,
} from "../../lib/finance/money";
import { todayISO } from "../../lib/finance/dates";
import { spacing } from "../../lib/generated/tokens";
import { mark } from "../../lib/perf";
import { getSession } from "../../lib/session";
import type { Category, Movement, MovementInput, MovementType, Product } from "../../lib/types";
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
  locale?: string;
  initial?: Movement | null;
  draft?: MovementDraft | null;
  readOnly?: boolean;
  /**
   * Petición de catálogo ya iniciada por la pantalla que abre el wizard. Se
   * consume una sola vez para no repetir `GET /categories` al montar.
   */
  prefetchedCategories?: Promise<Category[]> | null;
  onSaved?: (movement: Movement) => void;
  onDone?: () => void;
  onCancel?: () => void;
}

type WizardStep = 1 | 2 | 3;

export function MovementForm({
  currency,
  locale,
  initial = null,
  draft = null,
  readOnly = false,
  prefetchedCategories = null,
  onSaved,
  onDone,
  onCancel,
}: MovementFormProps) {
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const resolvedLocale = locale ?? formatLocale;

  const [step, setStep] = useState<WizardStep>(1);
  const [tipo, setTipo] = useState<MovementType>(initial?.tipo ?? draft?.tipo ?? "expense");
  const initialCategoriesRequest = useRef<Promise<Category[]> | null>(prefetchedCategories);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<ErrorDescriptor | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    initial?.category.id ?? null,
  );
  const [expression, setExpression] = useState(initial?.monto ?? draft?.monto ?? "");
  const [fecha, setFecha] = useState(initial?.fecha ?? draft?.fecha ?? todayISO());
  const [product, setProduct] = useState(initial?.product?.nombre ?? draft?.productName ?? "");
  const [pickedProduct, setPickedProduct] = useState<PickedProduct | null>(initial?.product ?? null);
  const [note, setNote] = useState(initial?.nota ?? draft?.nota ?? "");
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<ErrorDescriptor | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [categoryScreen, setCategoryScreen] = useState<"create" | "settings" | null>(null);
  const [categoryScreenTipo, setCategoryScreenTipo] = useState<MovementType>("expense");

  const trackedSave = useRef(false);
  const hasAmount = useRef(false);
  const initialTipo = useRef(tipo);
  const announced = useRef(false);
  const step1Marked = useRef(false);

  useEffect(() => {
    hasAmount.current = expression.length > 0;
  }, [expression]);

  useEffect(() => {
    if (initial) return;
    track("movement_entry_start", { platform: "mobile", tipo: initialTipo.current });
    return () => {
      if (!trackedSave.current) {
        track("movement_entry_abandon", {
          platform: "mobile",
          has_amount: hasAmount.current,
        });
      }
    };
    // Entry/abandon are measured once per visit, not per state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadCategories = useCallback(async () => {
    setCategoriesError(null);
    const session = await getSession();
    const userId = session?.user.id ?? null;
    const cached = getMemoryCategories(userId) ?? (userId ? await peekCategories(userId) : null);
    if (cached && cached.length > 0) {
      setCategories(cached);
      setLoadingCategories(false);
    } else {
      setLoadingCategories(true);
    }
    const request = initialCategoriesRequest.current ?? refreshCategories(userId);
    initialCategoriesRequest.current = null;
    try {
      const items = await request;
      setCategories(items);
    } catch (err) {
      const authFailure = err instanceof ApiError && (err.status === 401 || err.status === 403);
      const fallback = !authFailure
        ? ((userId ? await peekCategories(userId) : null) ?? cached)
        : null;
      if (fallback && fallback.length > 0) {
        setCategories(fallback);
      } else {
        setCategoriesError(toErrorDescriptor(err));
        setCategories([]);
      }
    } finally {
      setLoadingCategories(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (step !== 1 || loadingCategories || step1Marked.current) return;
    step1Marked.current = true;
    mark("kitho:wizard:step1-ready");
  }, [step, loadingCategories]);

  useEffect(() => {
    let active = true;
    void getSession().then((session) => {
      if (active) setIsAdmin(session?.user.role === "admin");
    });
    return () => {
      active = false;
    };
  }, []);

  const openCategoryScreen = (screen: "create" | "settings") => {
    if (!isAdmin || readOnly) return;
    setCategoryScreenTipo(tipo);
    setCategoryScreen(screen);
  };

  const amountValue = evaluateExpression(expression);
  const amountValid = isAmountValid(amountValue);
  const pendingOperation = hasPendingOperation(expression);

  const stepTitles = [
    t("finance.new.steps.category"),
    t("finance.new.steps.details"),
    t("finance.new.steps.amount"),
  ];
  const progressLabel = t("finance.new.progress", { current: step, total: 3 });

  useEffect(() => {
    if (!announced.current) {
      announced.current = true;
      return;
    }
    AccessibilityInfo.announceForAccessibility(progressLabel);
  }, [progressLabel]);

  useEffect(() => {
    setPickedProduct((current) =>
      current && current.category_id && current.category_id !== selectedCategoryId ? null : current,
    );
  }, [selectedCategoryId]);

  const queueOffline = async (payload: QueuePayload): Promise<boolean> => {
    const session = await getSession();
    if (!session?.user.id) return false;
    await enqueue(session.user.id, payload);
    trackedSave.current = true;
    track("movement_entry_success", {
      platform: "mobile",
      tipo: payload.tipo,
      used_product: Boolean(payload.product_id),
      used_calculator: /[+-]/.test(expression),
    });
    setDuplicateOpen(false);
    setSavedMessage(t("finance.offline.savedLocally"));
    playConfirmSound();
    return true;
  };

  const save = async (allowDuplicate: boolean) => {
    if (readOnly) return;
    if (!amountValid) {
      setAmountError(t("finance.new.validation.positive"));
      return;
    }
    if (!selectedCategoryId) {
      setDetailsError(t("finance.new.validation.category"));
      setStep(1);
      return;
    }

    setAmountError(null);
    setSaveError(null);
    setSavedMessage(null);

    const base = {
      tipo,
      monto: toApiAmount(amountValue),
      category_id: selectedCategoryId,
      fecha,
      nota: note.trim() || null,
      allow_duplicate: allowDuplicate || undefined,
    };
    const trimmedProduct = product.trim();
    const productId = tipo === "expense" ? (pickedProduct?.id ?? null) : null;
    const queuePayload: QueuePayload = {
      ...base,
      product_id: productId,
      category_nombre: categories.find((category) => category.id === selectedCategoryId)?.nombre ?? null,
      product_nombre: tipo === "expense" ? trimmedProduct || null : null,
    };

    setSaving(true);
    try {
      const online = await isOnline();
      if (!online && !initial) {
        await queueOffline(queuePayload);
        return;
      }

      let resolvedProductId = productId;
      if (tipo === "expense" && trimmedProduct && selectedCategoryId && !resolvedProductId) {
        const created = await api.createProduct(selectedCategoryId, trimmedProduct);
        resolvedProductId = created.id;
      }

      const payload: MovementInput = { ...base, product_id: resolvedProductId };
      const movement = initial
        ? await api.updateMovement(initial.id, payload)
        : await api.createMovement(payload);

      trackedSave.current = true;
      track("movement_entry_success", {
        platform: "mobile",
        tipo,
        used_product: Boolean(resolvedProductId),
        used_calculator: /[+-]/.test(expression),
      });
      setDuplicateOpen(false);
      setSavedMessage(t("finance.new.saved"));
      playConfirmSound();
      onSaved?.(movement);
    } catch (err) {
      const networkFailure = err instanceof ApiError && err.status === 0;
      if (!initial && networkFailure && (await queueOffline(queuePayload))) {
        return;
      }
      const duplicate =
        !allowDuplicate &&
        err instanceof ApiError &&
        (err.code === "duplicate_movement" ||
          err.messageKey === "errors.details.duplicateMovement");
      if (duplicate) {
        setDuplicateOpen(true);
      } else {
        setSaveError(toErrorDescriptor(err));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAmount = () => {
    if (pendingOperation) return;
    if (!amountValid) {
      setAmountError(t("finance.new.validation.positive"));
      return;
    }
    setAmountError(null);
    void save(false);
  };

  const handleTipoChange = (next: string) => {
    if (readOnly) return;
    const nextTipo = next as MovementType;
    if (nextTipo === tipo) return;
    setTipo(nextTipo);
    setSelectedCategoryId(null);
    setExpression("");
    setDetailsError(null);
    setAmountError(null);
    setSaveError(null);
    setSavedMessage(null);
    if (nextTipo === "income") setProduct("");
  };

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    setDetailsError(null);
    setSavedMessage(null);
    setStep(2);
  };

  const handleDetailsContinue = () => {
    if (fecha > todayISO()) {
      setDetailsError(t("finance.new.validation.future"));
      return;
    }
    if (!selectedCategoryId) {
      setDetailsError(t("finance.new.validation.category"));
      return;
    }
    setDetailsError(null);
    setStep(3);
  };

  return (
    <View style={{ gap: spacing[4] }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          gap: spacing[2],
        }}
      >
        <View style={{ flex: 1 }}>
          <Stepper
            current={step}
            total={3}
            titles={stepTitles}
            progressLabel={progressLabel}
            announce={`${progressLabel}: ${stepTitles[step - 1]}`}
          />
        </View>
        <IconButton
          label={t("common.cancel")}
          onPress={onCancel}
          disabled={saving}
        >
          <X aria-hidden color={colors.onSurfaceVariant} size={20} />
        </IconButton>
      </View>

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
          productName={product}
          nota={note}
          locale={resolvedLocale}
          readOnly={readOnly}
          error={detailsError}
          onFechaChange={(value) => {
            setFecha(value);
            setDetailsError(null);
          }}
          onProductChange={(value) => {
            setProduct(value);
            setPickedProduct((current) =>
              current && value.trim() === current.nombre ? current : null,
            );
          }}
          onPickProduct={(next: Product | null) => setPickedProduct(next)}
          onNotaChange={setNote}
          onBack={() => setStep(1)}
          onContinue={handleDetailsContinue}
        />
      ) : null}

      {step === 3 ? (
        <MovementStepAmount
          expression={expression}
          currency={currency}
          locale={resolvedLocale}
          amountError={amountError}
          saveError={saveError ? errorDescriptorText(saveError, t, t("errors.status.0")) : null}
          success={savedMessage}
          duplicate={duplicateOpen}
          saving={saving}
          readOnly={readOnly}
          onChange={(next) => {
            setExpression(next);
            setAmountError(null);
            setSavedMessage(null);
          }}
          onConfirm={handleConfirmAmount}
          onBack={() => setStep(2)}
          onDuplicateCancel={() => setDuplicateOpen(false)}
          onDuplicateContinue={() => void save(true)}
        />
      ) : null}

      {savedMessage && onDone && step === 3 ? (
        <Button title={t("finance.home.seeAll")} variant="secondary" onPress={onDone} />
      ) : null}

      <CategoryManagerDialog
        open={categoryScreen !== null}
        mode={categoryScreen ?? "settings"}
        tipo={categoryScreenTipo}
        onClose={() => setCategoryScreen(null)}
        onChanged={() => void loadCategories()}
      />
    </View>
  );
}