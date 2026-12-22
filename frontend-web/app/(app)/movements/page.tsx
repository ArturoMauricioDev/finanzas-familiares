"use client";

import { Filter, Lock, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { MovementList } from "@/components/finance/MovementList";
import { MonthCloseBanner } from "@/components/finance/MonthCloseBanner";
import { MonthTotals } from "@/components/finance/MonthTotals";
import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  IconButton,
  InlineBanner,
  Loading,
  Page,
  SearchField,
  Select,
} from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { refreshCategories, refreshFamily } from "@/lib/finance/context";
import { formatDate } from "@/lib/format";
import type { Category, FamilyDetail, MovementListResponse, Product } from "@/lib/types";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import { useOfflineSync } from "@/hooks/useOfflineSync";

function currentPeriod(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 7);
}

function shiftPeriod(period: string, delta: number): string {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export default function MovementsPage() {
  const router = useRouter();
  const { t, formatLocale } = useI18n();
  const { session, ready } = useAuthGuard(true);

  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [period, setPeriod] = useState(currentPeriod);
  const [categoryId, setCategoryId] = useState("");
  const [productId, setProductId] = useState("");
  const [authorUserId, setAuthorUserId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [data, setData] = useState<MovementListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = session?.user.role === "admin";

  const loadContext = useCallback(async () => {
    if (!session?.user.id) return;
    try {
      const [familyData, categoryItems] = await Promise.all([
        refreshFamily(session.user.id),
        refreshCategories(session.user.id),
      ]);
      setFamily(familyData);
      setCategories(categoryItems);
    } catch {
      // The list itself surfaces the actionable error; context is best-effort.
    }
  }, [session?.user.id]);

  useEffect(() => {
    if (!ready || !session) return;
    // Warm the route and the shared bootstrap data before the user taps.
    router.prefetch("/movements/new");
  }, [ready, session, router]);

  useEffect(() => {
    let cancelled = false;
    if (!categoryId) {
      setProducts([]);
      setProductId("");
      return;
    }
    void api
      .listProducts(categoryId)
      .then((result) => {
        if (!cancelled) setProducts(result.items);
      })
      .catch(() => {
        if (!cancelled) setProducts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [categoryId]);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.listMovements({
        period,
        categoryId: categoryId || undefined,
        productId: productId || undefined,
        authorUserId: authorUserId || undefined,
        q: query || undefined,
        limit,
      });
      setData(result);
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setLoading(false);
    }
  }, [period, categoryId, productId, authorUserId, query, limit, t]);

  useEffect(() => {
    if (ready && session) void loadContext();
  }, [ready, session, loadContext]);

  const { pending, orphans, syncing, flush } = useOfflineSync(loadMovements);

  useEffect(() => {
    if (ready && session) void loadMovements();
  }, [ready, session, loadMovements]);

  const categoryOptions = useMemo(
    () => [
      { value: "", label: t("finance.history.allCategories") },
      ...categories.map((category) => ({ value: category.id, label: category.nombre })),
    ],
    [categories, t],
  );

  const productOptions = useMemo(
    () => [
      { value: "", label: t("finance.history.allProducts") },
      ...products.map((product) => ({ value: product.id, label: product.nombre })),
    ],
    [products, t],
  );

  const authorOptions = useMemo(
    () => [
      { value: "", label: t("finance.history.allAuthors") },
      ...(family?.members ?? []).map((member) => ({
        value: member.user_id,
        label: member.nombre_visualizacion ?? t("common.noName"),
      })),
    ],
    [family, t],
  );

  if (!ready || !session) return <Loading />;

  const currency = family?.family.moneda_local ?? "MXN";
  const periodLabel = formatDate(`${period}-01T00:00:00`, formatLocale, {
    month: "long",
    year: "numeric",
  });
  const isEmpty = data !== null && data.days.length === 0;
  const hasActiveFilters = Boolean(categoryId || productId || authorUserId || query);
  const filterLabel = hasActiveFilters
    ? t("finance.history.filtersActive")
    : t("finance.history.filters");

  return (
    <Page
      title={t("finance.history.title")}
      subtitle={t("finance.history.subtitle")}
      actions={
        <>
          <IconButton
            label={filterLabel}
            aria-expanded={filtersOpen}
            aria-controls={filtersOpen ? "movement-filters" : undefined}
            onClick={() => setFiltersOpen((open) => !open)}
            className="relative"
          >
            <Filter aria-hidden="true" className="h-5 w-5" />
            {hasActiveFilters && !filtersOpen ? (
              <span
                aria-hidden="true"
                className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary"
              />
            ) : null}
          </IconButton>
          <Button onClick={() => router.push("/movements/new")}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            {t("finance.new.title")}
          </Button>
        </>
      }
    >
      <MonthCloseBanner
        isAdmin={isAdmin}
        onClosed={() => {
          void loadMovements();
        }}
      />

      {pending > 0 || orphans > 0 ? (
        <InlineBanner
          action={
            <Button size="sm" variant="text" onClick={() => void flush()}>
              {t("common.retry")}
            </Button>
          }
        >
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={syncing ? "primary" : "warning"}>
              {t(syncing ? "finance.offline.syncRunning" : "finance.offline.pending")}: {pending}
            </Badge>
            {orphans > 0 ? (
              <Badge tone="warning">
                {t("finance.offline.orphanTitle")}: {orphans}
              </Badge>
            ) : null}
          </span>
        </InlineBanner>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="text" size="sm" onClick={() => setPeriod(shiftPeriod(period, -1))}>
            ‹ {formatDate(`${shiftPeriod(period, -1)}-01T00:00:00`, formatLocale, { month: "long" })}
          </Button>
          <div className="flex items-center gap-2">
            <h2 className="text-title-large capitalize text-on-surface">{periodLabel}</h2>
            {data && !data.editable ? <Badge tone="neutral">{t("finance.months.closedBadge")}</Badge> : null}
          </div>
          <Button
            variant="text"
            size="sm"
            onClick={() => setPeriod(shiftPeriod(period, 1))}
            disabled={period >= currentPeriod()}
          >
            {formatDate(`${shiftPeriod(period, 1)}-01T00:00:00`, formatLocale, { month: "long" })} ›
          </Button>
        </div>

        {filtersOpen ? (
          <div
            id="movement-filters"
            className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            <Select
              label={t("finance.history.filterCategory")}
              value={categoryId}
              options={categoryOptions}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setProductId("");
                setLimit(50);
              }}
            />
            <Select
              label={t("finance.history.filterProduct")}
              value={productId}
              options={productOptions}
              disabled={!categoryId}
              hint={!categoryId ? t("finance.history.filterCategory") : undefined}
              onChange={(event) => {
                setProductId(event.target.value);
                setLimit(50);
              }}
            />
            {isAdmin ? (
              <Select
                label={t("finance.history.filterAuthor")}
                value={authorUserId}
                options={authorOptions}
                onChange={(event) => {
                  setAuthorUserId(event.target.value);
                  setLimit(50);
                }}
              />
            ) : null}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setQuery(searchInput.trim());
                setLimit(50);
              }}
            >
              <SearchField
                label={t("finance.history.search")}
                placeholder={t("finance.history.search")}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </form>
          </div>
        ) : null}
      </Card>

      <ErrorMessage
        message={error}
        action={
          <Button size="sm" variant="text" onClick={() => void loadMovements()}>
            {t("common.retry")}
          </Button>
        }
      />

      {data && !data.editable ? (
        <InlineBanner>
          <span className="flex items-center gap-2">
            <Lock aria-hidden="true" className="h-4 w-4" />
            {t("finance.edit.readOnlyBody")}
          </span>
        </InlineBanner>
      ) : null}

      {loading && !data ? <Loading message={t("app.loading")} /> : null}

      {data && !isEmpty ? (
        <>
          <MonthTotals
            totals={data.totals}
            familyTotals={data.family_totals}
            scope={data.scope}
            currency={currency}
            locale={formatLocale}
            labels={{
              income: t("finance.history.income"),
              expense: t("finance.history.expense"),
              balance: t("finance.history.balance"),
              ownTotals: t("finance.history.ownTotals"),
              familyTotals: t("finance.history.familyTotals"),
            }}
          />
          <Card>
            <MovementList
              days={data.days}
              currency={currency}
              locale={formatLocale}
              dayTotalLabel={t("finance.history.dayTotal")}
              onSelect={(movement) => router.push(`/movements/${movement.id}`)}
            />
            {data.has_more ? (
              <div className="mt-4">
                <Button variant="tonal" onClick={() => setLimit((value) => value + 50)}>
                  {t("finance.history.loadMore")}
                </Button>
              </div>
            ) : null}
          </Card>
        </>
      ) : null}

      {data && isEmpty ? (
        <EmptyState
          title={t("finance.history.emptyTitle")}
          description={t("finance.history.emptyBody")}
          action={
            <Button onClick={() => router.push("/movements/new")}>
              {t("finance.history.emptyAction")}
            </Button>
          }
        />
      ) : null}
    </Page>
  );
}