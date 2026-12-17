"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { MonthSummary } from "@/components/finance/MonthSummary";
import { useI18n } from "@/components/providers/LocaleProvider";
import { Badge, Button, Card, ErrorMessage, Loading, Page } from "@/components/ui";
import { api, ApiError, refreshSession } from "@/lib/api";
import { errorDescriptorText, toErrorDescriptor, type ErrorDescriptor } from "@/lib/errors";
import { motion } from "@/lib/generated/tokens";
import { clearSession } from "@/lib/session";
import type { FamilyDetail } from "@/lib/types";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import { useFamilyRealtime } from "@/hooks/useFamilyRealtime";
import type { FamilyRealtimeScope } from "@/lib/realtime";

const SETUP_CARD_AUTO_HIDE_MS = 30_000;

interface ChecklistStep {
  id: "profile" | "family" | "invite";
  label: string;
  done: boolean;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function HomePage() {
  const router = useRouter();
  const { t } = useI18n();
  const { session, ready } = useAuthGuard(true);
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [error, setError] = useState<ErrorDescriptor | null>(null);
  const [loading, setLoading] = useState(true);

  const handleError = useCallback(
    async (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        router.replace("/auth/login");
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        const reconciled = await refreshSession();
        if (!reconciled) {
          clearSession();
          router.replace("/auth/login");
          return;
        }
        if (reconciled.needs_family_setup) {
          router.replace("/family/select");
          return;
        }
      }
      setError(toErrorDescriptor(err));
    },
    [router],
  );

  const loadFamily = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getFamily();
      setFamily(data);
    } catch (err) {
      await handleError(err);
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => {
    if (ready && session) {
      void loadFamily();
    }
  }, [ready, session, loadFamily]);

  const memberCount = family ? family.member_count || family.members.length : 0;
  const currentMember = family?.members.find((member) => member.user_id === session?.user.id);
  const isAdmin = (currentMember?.rol_permiso ?? currentMember?.role) === "admin";
  const firstName = session?.user.nombre_visualizacion?.trim().split(/\s+/)[0];

  const steps = useMemo<ChecklistStep[]>(() => {
    if (!family) return [];
    const hasInvited = memberCount > 1;
    return [
      { id: "profile", label: t("dashboard.checkProfile"), done: Boolean(firstName) },
      { id: "family", label: t("dashboard.checkFamily"), done: true },
      {
        id: "invite",
        label: hasInvited ? t("dashboard.checkInviteDone") : t("dashboard.checkInvite"),
        done: hasInvited,
      },
    ];
  }, [family, memberCount, firstName, t]);

  const completedSteps = steps.filter((step) => step.done).length;
  const invitePending = family ? memberCount <= 1 : false;
  const allStepsComplete = steps.length > 0 && completedSteps === steps.length;
  const checklistSeen = Boolean(family?.puesta_en_marcha_vista);
  const [checklistDismissed, setChecklistDismissed] = useState(false);
  const [checklistExiting, setChecklistExiting] = useState(false);
  const markedSeenFor = useRef<string | null>(null);

  const revalidateFamily = useCallback(async () => {
    try {
      const data = await api.getFamily();
      setFamily(data);
      setError(null);
      const nextMemberCount = data.member_count || data.members.length;
      if (nextMemberCount <= 1 || !data.puesta_en_marcha_vista) {
        setChecklistDismissed(false);
        setChecklistExiting(false);
        markedSeenFor.current = null;
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        await handleError(err);
      }
    }
  }, [handleError]);

  const handleRealtimeInvalidate = useCallback(
    (scope: FamilyRealtimeScope) => {
      if (scope === "family") void revalidateFamily();
    },
    [revalidateFamily],
  );

  useFamilyRealtime({
    enabled: ready && Boolean(session),
    onInvalidate: handleRealtimeInvalidate,
    onResume: revalidateFamily,
    onForbidden: revalidateFamily,
  });

  const showChecklist =
    Boolean(family) && !checklistDismissed && (!allStepsComplete || !checklistSeen);

  useEffect(() => {
    if (!family || !allStepsComplete || checklistSeen) return;
    if (markedSeenFor.current === family.family.id) return;
    markedSeenFor.current = family.family.id;
    void api.markSetupCardSeen().catch(() => {
      // Best-effort: si falla o no hay red, la marca se reintenta en la siguiente visita.
    });
  }, [family, allStepsComplete, checklistSeen]);

  useEffect(() => {
    if (!family || !allStepsComplete || checklistSeen || checklistDismissed) return;
    let exitTimer: ReturnType<typeof setTimeout> | null = null;
    const hideTimer = setTimeout(() => {
      if (prefersReducedMotion()) {
        setChecklistDismissed(true);
        return;
      }
      setChecklistExiting(true);
      exitTimer = setTimeout(() => {
        setChecklistDismissed(true);
        setChecklistExiting(false);
      }, motion.durationMedium);
    }, SETUP_CARD_AUTO_HIDE_MS);
    return () => {
      clearTimeout(hideTimer);
      if (exitTimer) clearTimeout(exitTimer);
    };
  }, [family, allStepsComplete, checklistSeen, checklistDismissed]);

  if (!ready || !session) return <Loading />;

  return (
    <Page
      title={t("dashboard.title")}
      subtitle={
        firstName ? t("dashboard.welcome", { name: firstName }) : t("dashboard.subtitle")
      }
    >
      <ErrorMessage
        message={error ? errorDescriptorText(error, t, t("dashboard.loadFailed")) : null}
        action={
          <Button size="sm" variant="text" onClick={() => void loadFamily()}>
            {t("common.retry")}
          </Button>
        }
      />

      {loading && !family ? <Loading message={t("dashboard.loading")} /> : null}

      {family ? (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-title-large text-on-surface">{t("dashboard.familyHeading")}</h2>
              <p className="mt-1 text-headline-small text-on-surface">{family.family.nombre}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="primary">
                {t("dashboard.membersCount", { count: memberCount })}
              </Badge>
              <Badge>
                {t("dashboard.currencyLabel")}: {family.family.moneda_local}
              </Badge>
            </div>
          </div>
        </Card>
      ) : null}

      {family && showChecklist ? (
        <Card
          className={`transition-all ease-[var(--md-sys-motion-easing-standard)] duration-[var(--md-sys-motion-duration-medium)] ${
            checklistExiting ? "pointer-events-none translate-y-2 opacity-0" : "opacity-100"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-title-large text-on-surface">{t("dashboard.checklistHeading")}</h2>
            <span className="text-label-large text-on-surface-variant">
              {t("dashboard.checklistProgress", {
                done: completedSteps,
                total: steps.length,
              })}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={completedSteps}
            aria-label={t("dashboard.checklistProgress", {
              done: completedSteps,
              total: steps.length,
            })}
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-container-high"
          >
            <div
              className="h-2 rounded-full bg-primary transition-all"
              style={{ width: `${(completedSteps / steps.length) * 100}%` }}
            />
          </div>
          <ul className="mt-4 space-y-3">
            {steps.map((step) => (
              <li key={step.id} className="flex items-center gap-3">
                <span aria-hidden="true" className="shrink-0">
                  {step.done ? (
                    <CheckCircle2 className="h-5 w-5 text-success" />
                  ) : (
                    <Circle className="h-5 w-5 text-on-surface-variant" />
                  )}
                </span>
                <span className="min-w-0 flex-1 text-body-medium text-on-surface">
                  {step.label}
                </span>
                <Badge tone={step.done ? "success" : "neutral"}>
                  {t(step.done ? "dashboard.statusDone" : "dashboard.statusPending")}
                </Badge>
              </li>
            ))}
          </ul>
          {invitePending && isAdmin ? (
            <div className="mt-4">
              <Button onClick={() => router.push("/family/members")}>
                {t("dashboard.inviteCta")}
              </Button>
            </div>
          ) : null}
          {invitePending && !isAdmin ? (
            <p className="mt-4 text-body-small text-on-surface-variant">
              {t("dashboard.inviteAdminHint")}
            </p>
          ) : null}
        </Card>
      ) : null}

      {family ? <MonthSummary currency={family.family.moneda_local} /> : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="tonal" onClick={() => router.push("/family/members")}>
          {t("dashboard.membersCta")}
        </Button>
        <Button variant="secondary" onClick={() => router.push("/profile/edit")}>
          {t("dashboard.profileCta")}
        </Button>
        <Button variant="text" onClick={() => router.push("/settings")}>
          {t("dashboard.settingsCta")}
        </Button>
      </div>
    </Page>
  );
}
