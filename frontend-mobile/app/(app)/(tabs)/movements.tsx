import { useRouter } from "expo-router";
import { Plus } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { useI18n } from "../../../components/providers/LocaleProvider";
import { useTheme } from "../../../components/providers/ThemeProvider";
import { MonthTotals } from "../../../components/finance/MonthTotals";
import { MovementList } from "../../../components/finance/MovementList";
import {
  Button,
  Chip,
  ErrorMessage,
  IconButton,
  Loading,
  Page,
  SearchField,
} from "../../../components/ui";
import { useAuthGuard } from "../../../hooks/useAuthGuard";
import { api, ApiError, refreshSession } from "../../../lib/api";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../../lib/errors";
import { currentPeriod, formatPeriodLabel } from "../../../lib/finance/dates";
import { clearSession } from "../../../lib/session";
import { spacing } from "../../../lib/generated/tokens";
import type {
  Category,
  FamilyDetail,
  MovementListResponse,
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
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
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

  const loadFamily = useCallback(async () => {
    setFamilyLoading(true);
    setFamilyError(null);
    try {
      setFamily(await api.getFamily());
    } catch (err) {
      if (!(await handleAuthError(err))) {
        setFamilyError(toErrorDescriptor(err));
      }
    } finally {
      setFamilyLoading(false);
    }
  }, [handleAuthError]);

  const loadCategories = useCallback(async () => {
    try {
      const response = await api.listCategories();
      setCategories(response.items);
    } catch {
      // El filtro es opcional: si falla, el historial sigue siendo usable.
      setCategories([]);
    }
  }, []);

  const loadMovements = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      setData(
        await api.listMovements({
          period,
          categoryId: categoryId ?? undefined,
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
  }, [categoryId, handleAuthError, period, query]);

  useEffect(() => {
    if (ready && session) {
      void loadFamily();
      void loadCategories();
    }
  }, [ready, session, loadFamily, loadCategories]);

  useEffect(() => {
    if (ready && session) {
      void loadMovements();
    }
  }, [ready, session, loadMovements]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  if (!ready || !session) return <Loading />;

  const periodLabel = formatPeriodLabel(period, formatLocale);
  const currency = family?.family.moneda_local;
  const goNew = () => router.push("/movements/new");

  return (
    <Page title={t("finance.history.title")} subtitle={periodLabel}>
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
          <View style={styles.headingRow}>
            <Text style={[typeStyle("titleLarge"), styles.period, { color: colors.onSurface }]}>
              {periodLabel}
            </Text>
            <IconButton label={t("finance.history.emptyAction")} tone="primary" onPress={goNew}>
              <Plus color={colors.primary} size={24} />
            </IconButton>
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
                onPress={() => setCategoryId(null)}
              />
              {categories.map((category) => (
                <Chip
                  key={category.id}
                  label={category.nombre}
                  selected={categoryId === category.id}
                  onPress={() => setCategoryId(category.id)}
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