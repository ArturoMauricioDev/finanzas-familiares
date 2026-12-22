import { useRouter } from "expo-router";
import { Plus, Filter } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { useI18n } from "../../../components/providers/LocaleProvider";
import { useTheme } from "../../../components/providers/ThemeProvider";
import { MonthCloseBanner } from "../../../components/finance/MonthCloseBanner";
import { MonthTotals } from "../../../components/finance/MonthTotals";
import { MovementList } from "../../../components/finance/MovementList";
import {
  Badge,
  Button,
  Chip,
  ErrorMessage,
  IconButton,
  InlineBanner,
  Loading,
  Page,
  SearchField,
} from "../../../components/ui";
import { useAuthGuard } from "../../../hooks/useAuthGuard";
import { useOfflineSync } from "../../../hooks/useOfflineSync";
import { api, ApiError, refreshSession } from "../../../lib/api";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../../lib/errors";
import { refreshCategories, refreshFamily } from "../../../lib/finance/context";
import { currentPeriod, formatPeriodLabel } from "../../../lib/finance/dates";
import { playAddSound } from "../../../lib/finance/sounds";
import { clearSession } from "../../../lib/session";
import { iconSize, spacing } from "../../../lib/generated/tokens";
import type {
  Category,
  FamilyDetail,
  MovementListResponse,
  Product,
} from "../../../lib/types";
import { typeStyle } from "../../../lib/ui-styles";

export default function MovementsScreen() {
  const router = useRouter();
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const { session, ready } = useAuthGuard(true);

  const [period] = useState(currentPeriod());
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [familyLoading, setFamilyLoading] = useState(true);
  const [familyError, setFamilyError] = useState<ErrorDescriptor | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState<string | null>(null);
  const [authorUserId, setAuthorUserId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [data, setData] = useState<MovementListResponse | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<ErrorDescriptor | null>(null);

  const handleAuthError = useCallback(
    async (err: unknown): Promise<boolean> => {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace("/auth/login");
        return true;
      }
      if (err instanceof ApiError && err.status === 403) {
        const reconciled = await refreshSession();
        if (!reconciled) {
          await clearSession();
          router.replace("/auth/login");
          return true;
        }
        if (reconciled.needs_family_setup) {
          router.replace("/family/select");
          return true;
        }
      }
      return false;
    },
    [router],
  );

  const userId = session?.user.id ?? null;
  const loadFamily = useCallback(async () => {
    setFamilyLoading(true);
    setFamilyError(null);
    try {
      setFamily(await refreshFamily(userId));
    } catch (err) {
      if (!(await handleAuthError(err))) {
        setFamilyError(toErrorDescriptor(err));
      }
    } finally {
      setFamilyLoading(false);
    }
  }, [handleAuthError, userId]);

  const loadCategories = useCallback(async () => {
    try {
      setCategories(await refreshCategories(userId));
    } catch {
      // El filtro es opcional: si falla, el historial sigue siendo usable.
      setCategories([]);
    }
  }, [userId]);

  const loadMovements = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      setData(
        await api.listMovements({
          period,
          categoryId: categoryId ?? undefined,
          productId: productId ?? undefined,
          authorUserId: authorUserId ?? undefined,
          q: query || undefined,
          limit: 100,
        }),
      );
    } catch (err) {
      if (!(await handleAuthError(err))) {
        setListError(toErrorDescriptor(err));
      }
    } finally {
      setListLoading(false);
    }
  }, [authorUserId, categoryId, handleAuthError, period, productId, query]);

  useEffect(() => {
    if (ready && userId) {
      void loadFamily();
      void loadCategories();
    }
  }, [ready, userId, loadFamily, loadCategories]);

  const { pending, orphans, syncing, flush } = useOfflineSync(loadMovements);

  useEffect(() => {
    if (ready && userId) {
      void loadMovements();
    }
  }, [ready, userId, loadMovements]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!categoryId) {
      setProducts([]);
      return;
    }
    let active = true;
    void api
      .listProducts(categoryId)
      .then((response) => {
        if (active) setProducts(response.items);
      })
      .catch(() => {
        if (active) setProducts([]);
      });
    return () => {
      active = false;
    };
  }, [categoryId]);

  if (!ready || !session) return <Loading />;

  const periodLabel = formatPeriodLabel(period, formatLocale);
  const currency = family?.family.moneda_local;
  const isAdmin = session.user.role === "admin";
  const goNew = () => {
    playAddSound();
    router.push("/movements/new");
  };
  const hasActiveFilters = Boolean(categoryId || productId || authorUserId || query);
  const filterLabel = hasActiveFilters
    ? t("finance.history.filtersActive")
    : t("finance.history.filters");

  return (
    <Page title={t("finance.history.title")}>
      {familyError ? (
        <ErrorMessage
          message={errorDescriptorText(familyError, t, t("errors.status.0"))}
          action={
            <Button title={t("common.retry")} variant="text" onPress={() => void loadFamily()} />
          }
        />
      ) : null}

      {familyLoading && !family ? <Loading message={t("app.loading")} /> : null}

      {currency ? (
        <>
          <MonthCloseBanner isAdmin={isAdmin} onClosed={() => void loadMovements()} />

          {pending > 0 || orphans > 0 ? (
            <InlineBanner
              message={t(syncing ? "finance.offline.syncRunning" : "finance.offline.pending")}
              action={
                <Button
                  title={t("common.retry")}
                  variant="text"
                  onPress={() => void flush()}
                />
              }
            />
          ) : null}

          <View style={styles.headingRow}>
            <Text style={[typeStyle("titleLarge"), styles.period, { color: colors.onSurface }]}>
              {periodLabel}
            </Text>
            {data && !data.editable ? (
              <Badge label={t("finance.months.closedBadge")} tone="neutral" />
            ) : null}
            <View style={styles.headingActions}>
              <View style={styles.filterButton}>
                <IconButton
                  label={filterLabel}
                  expanded={filtersOpen}
                  onPress={() => setFiltersOpen((open) => !open)}
                >
                  <Filter
                    color={
                      hasActiveFilters || filtersOpen
                        ? colors.primary
                        : colors.onSurfaceVariant
                    }
                    size={iconSize.md}
                  />
                </IconButton>
                {hasActiveFilters && !filtersOpen ? (
                  <View
                    pointerEvents="none"
                    style={[styles.filterDot, { backgroundColor: colors.primary }]}
                  />
                ) : null}
              </View>
              <IconButton
                label={t("finance.history.register")}
                tone="filled"
                onPress={goNew}
              >
                <Plus color={colors.onPrimary} size={iconSize.md} />
              </IconButton>
            </View>
          </View>

          {data ? (
            <MonthTotals
              totals={data.totals}
              familyTotals={data.family_totals}
              scope={data.scope}
              currency={currency}
              locale={formatLocale}
            />
          ) : null}

          {filtersOpen ? (
            <>
              {categories.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filters}
                  accessibilityRole="tablist"
                  accessibilityLabel={t("finance.history.filterCategory")}
                >
                  <Chip
                    label={t("finance.history.allCategories")}
                    selected={categoryId === null}
                    onPress={() => {
                      setCategoryId(null);
                      setProductId(null);
                    }}
                  />
                  {categories.map((category) => (
                    <Chip
                      key={category.id}
                      label={category.nombre}
                      selected={categoryId === category.id}
                      onPress={() => {
                        setCategoryId(category.id);
                        setProductId(null);
                      }}
                    />
                  ))}
                </ScrollView>
              ) : null}

              {categoryId && products.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filters}
                  accessibilityRole="tablist"
                  accessibilityLabel={t("finance.history.filterProduct")}
                >
                  <Chip
                    label={t("finance.history.allProducts")}
                    selected={productId === null}
                    onPress={() => setProductId(null)}
                  />
                  {products.map((product) => (
                    <Chip
                      key={product.id}
                      label={product.nombre}
                      selected={productId === product.id}
                      onPress={() => setProductId(product.id)}
                    />
                  ))}
                </ScrollView>
              ) : null}

              {isAdmin && (family?.members.length ?? 0) > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filters}
                  accessibilityRole="tablist"
                  accessibilityLabel={t("finance.history.filterAuthor")}
                >
                  <Chip
                    label={t("finance.history.allAuthors")}
                    selected={authorUserId === null}
                    onPress={() => setAuthorUserId(null)}
                  />
                  {(family?.members ?? []).map((member) => (
                    <Chip
                      key={member.user_id}
                      label={member.nombre_visualizacion ?? t("common.noName")}
                      selected={authorUserId === member.user_id}
                      onPress={() => setAuthorUserId(member.user_id)}
                    />
                  ))}
                </ScrollView>
              ) : null}

              <SearchField
                label={t("finance.history.search")}
                placeholder={t("finance.history.search")}
                value={searchInput}
                onChangeText={setSearchInput}
              />
            </>
          ) : null}

          {listError ? (
            <ErrorMessage
              message={errorDescriptorText(listError, t, t("errors.status.0"))}
              action={
                <Button
                  title={t("common.retry")}
                  variant="text"
                  onPress={() => void loadMovements()}
                />
              }
            />
          ) : null}

          {listLoading && !data ? <Loading message={t("app.loading")} /> : null}

          {data ? (
            <MovementList
              days={data.days}
              currency={currency}
              locale={formatLocale}
              showAuthor={data.scope === "family"}
              onSelect={(movement) => router.push(`/movements/${movement.id}`)}
              emptyTitle={t("finance.history.emptyTitle")}
              emptyDescription={t("finance.history.emptyBody")}
              emptyAction={
                <Button title={t("finance.history.emptyAction")} onPress={goNew} />
              }
            />
          ) : null}
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  headingActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
  },
  filterButton: {
    position: "relative",
  },
  filterDot: {
    position: "absolute",
    top: spacing[1],
    right: spacing[1],
    width: spacing[2],
    height: spacing[2],
    borderRadius: 9999,
  },
  period: {
    flex: 1,
    textTransform: "capitalize",
  },
  filters: {
    flexDirection: "row",
    gap: spacing[2],
    paddingVertical: spacing[1],
  },
});