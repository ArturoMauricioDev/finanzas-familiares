"use client";

import { ArrowDownCircle, ArrowUpCircle, Pencil, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { FamilyActions } from "@/components/family/FamilyActions";
import { InviteCode } from "@/components/family/InviteCode";
import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorMessage,
  IconButton,
  Loading,
  Page,
  Select,
  SuccessMessage,
} from "@/components/ui";
import { api, ApiError, refreshSession } from "@/lib/api";
import { errorDescriptorText, toErrorDescriptor, type ErrorDescriptor } from "@/lib/errors";
import { invitationCode, invitationDaysRemaining, invitationStatus } from "@/lib/invitation";
import { sortMembersByRole } from "@/lib/members";
import { applyFamilyLeft, clearSession } from "@/lib/session";
import type { FamilyDetail, FamilyRole, Invitation, Member } from "@/lib/types";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import { useFamilyRealtime } from "@/hooks/useFamilyRealtime";
import type { FamilyRealtimeScope } from "@/lib/realtime";

type InviteGroup = "padre" | "madre" | "hijo" | "hija" | "otro";

const inviteGroupOptions: InviteGroup[] = ["padre", "madre", "hijo", "hija", "otro"];
const inviteRelationOptions: FamilyRole[] = [
  "abuelo",
  "abuela",
  "tio",
  "tia",
  "sobrino",
  "sobrina",
  "otro",
];

const iconLinkClass =
  "inline-flex min-h-12 min-w-12 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const MEMBERS_FALLBACK_INTERVAL_MS = 30000;

export default function FamilyMembersPage() {
  const router = useRouter();
  const { t, formatLocale } = useI18n();
  const { session, ready } = useAuthGuard(true);
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [error, setError] = useState<ErrorDescriptor | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [membersFeedback, setMembersFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteGroup, setInviteGroup] = useState<InviteGroup>("hijo");
  const [inviteRelation, setInviteRelation] = useState<FamilyRole | "">("");
  const [inviteRelationError, setInviteRelationError] = useState(false);
  const [createdInvitation, setCreatedInvitation] = useState<Invitation | null>(null);
  const [pendingInvitations, setPendingInvitations] = useState<Invitation[]>([]);
  const [pendingCancellation, setPendingCancellation] = useState<Invitation | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [invitationsError, setInvitationsError] = useState(false);
  const [invitationsFeedback, setInvitationsFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const [pendingRevocation, setPendingRevocation] = useState<string | null>(null);
  const [memberAction, setMemberAction] = useState<{
    type: "promote" | "revoke" | "remove";
    userId: string;
  } | null>(null);
  const [actionError, setActionError] = useState<ErrorDescriptor | null>(null);
  const [loadingAction, setLoadingAction] = useState<"delete" | "leave" | null>(null);

  const currentMember = family?.members.find((member) => member.user_id === session?.user.id);
  const isAdmin = (currentMember?.rol_permiso ?? currentMember?.role) === "admin";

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
        setError(toErrorDescriptor(err));
        return;
      }
      setError(toErrorDescriptor(err));
    },
    [router],
  );

  const loadFamily = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await api.getFamily();
        setFamily(data);
        setError(null);
      } catch (err) {
        if (!silent || (err instanceof ApiError && (err.status === 401 || err.status === 403))) {
          await handleError(err);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [handleError],
  );

  useEffect(() => {
    if (ready && session) {
      void loadFamily();
    }
  }, [ready, session, loadFamily]);

  const resolveActionError = useCallback(
    async (err: unknown): Promise<string | null> => {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        router.replace("/auth/login");
        return null;
      }
      if (err instanceof ApiError && err.status === 403) {
        const reconciled = await refreshSession();
        if (!reconciled) {
          clearSession();
          router.replace("/auth/login");
          return null;
        }
        if (reconciled.needs_family_setup) {
          router.replace("/family/select");
          return null;
        }
      }
      return errorDescriptorText(toErrorDescriptor(err), t, t("family.loadFailed"));
    },
    [router, t],
  );

  const loadInvitations = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) setInvitationsError(false);
    try {
      const data = await api.listInvitations();
      setInvitationsError(false);
      setPendingInvitations(data);
      if (silent) {
        setCreatedInvitation((current) =>
          current && !data.some((item) => item.invitation_id === current.invitation_id)
            ? null
            : current,
        );
        setPendingCancellation((current) =>
          current && !data.some((item) => item.invitation_id === current.invitation_id)
            ? null
            : current,
        );
      }
    } catch {
      if (!silent) setInvitationsError(true);
    }
  }, []);

  useEffect(() => {
    if (!session || !isAdmin) return;
    void loadInvitations();
  }, [session, isAdmin, loadInvitations]);

  const isAdminRef = useRef(isAdmin);
  useEffect(() => {
    isAdminRef.current = isAdmin;
  }, [isAdmin]);
  const refreshQueueRef = useRef({ family: false, invitations: false });
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshRunningRef = useRef(false);

  const flushRefresh = useCallback(
    async function flush() {
      if (refreshRunningRef.current) return;
      const queue = refreshQueueRef.current;
      refreshQueueRef.current = { family: false, invitations: false };
      const shouldInvitations = queue.invitations && isAdminRef.current;
      if (!queue.family && !shouldInvitations) return;
      refreshRunningRef.current = true;
      try {
        if (queue.family) await loadFamily({ silent: true });
        if (shouldInvitations) await loadInvitations({ silent: true });
      } finally {
        refreshRunningRef.current = false;
        const hasPending =
          refreshQueueRef.current.family ||
          (refreshQueueRef.current.invitations && isAdminRef.current);
        if (hasPending && refreshTimerRef.current === null) {
          refreshTimerRef.current = setTimeout(() => {
            refreshTimerRef.current = null;
            void flushRefresh();
          }, 0);
        }
      }
    },
    [loadFamily, loadInvitations],
  );

  const requestRefresh = useCallback(
    (scopes: { family?: boolean; invitations?: boolean }) => {
      if (scopes.family) refreshQueueRef.current.family = true;
      if (scopes.invitations && isAdminRef.current) {
        refreshQueueRef.current.invitations = true;
      }
      if (refreshTimerRef.current === null) {
        refreshTimerRef.current = setTimeout(() => {
          refreshTimerRef.current = null;
          void flushRefresh();
        }, 200);
      }
    },
    [flushRefresh],
  );

  const refreshAllFromRealtime = useCallback(() => {
    requestRefresh({ family: true, invitations: true });
  }, [requestRefresh]);

  const handleRealtimeInvalidate = useCallback(
    (scope: FamilyRealtimeScope) => {
      if (scope === "family") {
        requestRefresh({ family: true, invitations: isAdminRef.current });
      } else {
        requestRefresh({ invitations: true });
      }
    },
    [requestRefresh],
  );

  const realtime = useFamilyRealtime({
    enabled: ready && Boolean(session),
    onInvalidate: handleRealtimeInvalidate,
    onConnected: refreshAllFromRealtime,
    onResume: refreshAllFromRealtime,
    onForbidden: refreshAllFromRealtime,
  });

  useEffect(() => {
    if (!ready || !session || !realtime.active || realtime.status === "open") return;
    const timer = window.setInterval(() => {
      requestRefresh({ family: true, invitations: true });
    }, MEMBERS_FALLBACK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [ready, session, realtime.active, realtime.status, requestRefresh]);

  useEffect(
    () => () => {
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    },
    [],
  );

  const generateInvitation = async () => {
    if (inviteGroup === "otro" && !inviteRelation) {
      setInviteRelationError(true);
      return;
    }
    const role = (inviteGroup === "otro" ? inviteRelation : inviteGroup) as FamilyRole;
    setGenerating(true);
    setInviteFeedback(null);
    try {
      const data = await api.createInvitation({ rolFamiliar: role });
      setCreatedInvitation(data);
      setInviteFeedback({ kind: "success", text: t("family.invitationGenerated") });
      void loadInvitations();
    } catch (err) {
      const text = await resolveActionError(err);
      if (text) setInviteFeedback({ kind: "error", text });
    } finally {
      setGenerating(false);
    }
  };

  const closeInviteDialog = () => {
    setInviteOpen(false);
    setCreatedInvitation(null);
    setInviteFeedback(null);
    setInviteRelationError(false);
  };

  const copyCode = async (invitation: Invitation) => {
    try {
      await navigator.clipboard.writeText(invitationCode(invitation));
    } catch {
      setInvitationsFeedback({ kind: "error", text: t("common.copyCodeFailed") });
    }
  };

  const cancelInvitation = async (invitation: Invitation) => {
    setCancellingId(invitation.invitation_id);
    setInvitationsFeedback(null);
    try {
      await api.cancelInvitation(invitation.invitation_id);
      setPendingInvitations((current) =>
        current.filter((item) => item.invitation_id !== invitation.invitation_id),
      );
      setCreatedInvitation((current) =>
        current?.invitation_id === invitation.invitation_id ? null : current,
      );
      setInvitationsFeedback({ kind: "success", text: t("family.cancelInvitationSuccess") });
    } catch (err) {
      const text = await resolveActionError(err);
      if (text) setInvitationsFeedback({ kind: "error", text });
    } finally {
      setCancellingId(null);
      setPendingCancellation(null);
    }
  };

  const shareCode = async (invitation: Invitation) => {
    const text = t("family.inviteShareMessage", {
      code: invitationCode(invitation),
    });
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text });
      } else {
        await copyCode(invitation);
      }
    } catch {
      setInvitationsFeedback({ kind: "error", text: t("common.copyCodeFailed") });
    }
  };

  const leaveFamily = async () => {
    setLoadingAction("leave");
    setActionError(null);
    try {
      const data = await api.leaveFamily();
      applyFamilyLeft(data);
      router.replace("/family/select");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await handleError(err);
      } else {
        setActionError(toErrorDescriptor(err));
      }
    } finally {
      setLoadingAction(null);
    }
  };

  const deleteFamily = async () => {
    setLoadingAction("delete");
    setActionError(null);
    try {
      const data = await api.deleteFamily();
      applyFamilyLeft(data);
      router.replace("/family/select");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await handleError(err);
      } else {
        setActionError(toErrorDescriptor(err));
      }
    } finally {
      setLoadingAction(null);
    }
  };

  const promote = async (userId: string) => {
    setMemberAction({ type: "promote", userId });
    setMembersFeedback(null);
    try {
      await api.promoteMember(userId);
      setMembersFeedback({ kind: "success", text: t("family.promoteSuccess") });
      await loadFamily();
    } catch (err) {
      const text = await resolveActionError(err);
      if (text) setMembersFeedback({ kind: "error", text });
    } finally {
      setMemberAction(null);
    }
  };

  const revokeAdmin = async (userId: string) => {
    setMemberAction({ type: "revoke", userId });
    setMembersFeedback(null);
    try {
      await api.revokeAdmin(userId);
      setMembersFeedback({ kind: "success", text: t("family.revokeAdminSuccess") });
      await loadFamily();
    } catch (err) {
      const text = await resolveActionError(err);
      if (text) setMembersFeedback({ kind: "error", text });
    } finally {
      setMemberAction(null);
      setPendingRevocation(null);
    }
  };

  const remove = async (userId: string) => {
    setMemberAction({ type: "remove", userId });
    setMembersFeedback(null);
    try {
      await api.removeMember(userId);
      setMembersFeedback({ kind: "success", text: t("family.removeSuccess") });
      await loadFamily();
    } catch (err) {
      const text = await resolveActionError(err);
      if (text) setMembersFeedback({ kind: "error", text });
    } finally {
      setMemberAction(null);
      setPendingRemoval(null);
    }
  };

  if (!ready || !session) return <Loading />;

  const isParentAdmin =
    isAdmin && (currentMember?.rol_familiar === "padre" || currentMember?.rol_familiar === "madre");
  const adminCount =
    family?.members.filter((member) => (member.rol_permiso ?? member.role) === "admin").length ??
    0;
  const adminLimitReached = adminCount >= 2;
  const isParentRole = (role?: string | null) => role === "padre" || role === "madre";
  const familyRoleLabels: Record<string, string> = {
    padre: t("family.familyRolePadre"),
    madre: t("family.familyRoleMadre"),
    hijo: t("family.familyRoleHijo"),
    hija: t("family.familyRoleHija"),
    tio: t("family.familyRoleTio"),
    tia: t("family.familyRoleTia"),
    abuelo: t("family.familyRoleAbuelo"),
    abuela: t("family.familyRoleAbuela"),
    sobrino: t("family.familyRoleSobrino"),
    sobrina: t("family.familyRoleSobrina"),
    otro: t("family.familyRoleOtro"),
  };
  const familyRoleLabel = (member: Member) =>
    (member.rol_familiar && familyRoleLabels[member.rol_familiar]) || t("family.memberRole");
  const memberRelation = (member: Member) => {
    const isAdminMember = (member.rol_permiso ?? member.role) === "admin";
    const parts: string[] = [];
    if (member.rol_familiar) parts.push(familyRoleLabel(member));
    if (isAdminMember) parts.push(t("family.adminRole"));
    else if (!member.rol_familiar) parts.push(t("family.memberRole"));
    return parts.join(" · ");
  };
  const groupOptions = inviteGroupOptions.map((value) => ({
    value,
    label: familyRoleLabels[value],
  }));
  const relationOptions = inviteRelationOptions.map((value) => ({
    value,
    label: familyRoleLabels[value],
  }));
  const invitationRoleLabel = (invitation: Invitation) =>
    invitation.rol_familiar ? familyRoleLabels[invitation.rol_familiar] : undefined;
  const memberLimitReached = (family?.member_count ?? 0) >= 5;
  const inviteNeedsAdminSlot = isParentRole(inviteGroup) && adminLimitReached;
  const orderedMembers = family
    ? sortMembersByRole(family.members, formatLocale)
    : [];

  return (
    <Page
      title={family?.family.nombre ?? t("family.membersTitleFallback")}
      subtitle={
        family
          ? t("family.membersSubtitle", {
              currency: family.family.moneda_local,
              count: family.member_count,
            })
          : t("family.membersLoading")
      }
    >
      <ErrorMessage
        message={error ? errorDescriptorText(error, t, t("family.loadFailed")) : null}
        action={
          <Button size="sm" variant="text" onClick={() => void loadFamily()}>
            {t("common.retry")}
          </Button>
        }
      />

      {loading ? <Loading /> : null}

      {family ? (
        <Card variant="outlined" className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-title-large text-on-surface">{t("family.membersHeading")}</h2>
              <p id="member-limit" className="text-body-small text-on-surface-variant">
                {t("family.memberLimit")}
              </p>
              <p className="text-body-small text-on-surface-variant">
                {t("family.adminLimit")}
              </p>
            </div>
            {isAdmin ? (
              <Button
                size="sm"
                disabled={memberLimitReached}
                aria-describedby={memberLimitReached ? "invite-full-hint" : undefined}
                title={memberLimitReached ? t("family.inviteFullHint") : undefined}
                onClick={() => setInviteOpen(true)}
              >
                {t("family.inviteCta")}
              </Button>
            ) : null}
          </div>
          {isAdmin && memberLimitReached ? (
            <p id="invite-full-hint" className="sr-only">
              {t("family.inviteFullHint")}
            </p>
          ) : null}
          {membersFeedback ? (
            membersFeedback.kind === "success" ? (
              <SuccessMessage message={membersFeedback.text} />
            ) : (
              <ErrorMessage message={membersFeedback.text} />
            )
          ) : null}
          {family.members.length === 0 ? (
            <EmptyState title={t("family.membersHeading")} description={t("family.membersEmpty")} />
          ) : (
            <ul className="divide-y divide-outline-variant">
              {orderedMembers.map((member) => (
                <li key={member.user_id} className="flex items-center gap-3 py-4">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar
                      name={member.nombre_visualizacion}
                      seed={member.user_id}
                      src={member.foto_avatar}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body-large font-semibold text-on-surface">
                        {member.nombre_visualizacion || t("common.noName")}
                      </p>
                      <p className="truncate text-body-small text-on-surface-variant">
                        {memberRelation(member)}
                        {member.user_id === session.user.id ? ` · ${t("common.you")}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-nowrap items-center gap-2">
                    {member.user_id === session.user.id ? (
                      <Link
                        href="/profile/edit"
                        aria-label={t("family.editMe")}
                        className={iconLinkClass}
                      >
                        <Pencil size={20} aria-hidden="true" />
                      </Link>
                    ) : null}

                    {isAdmin && member.user_id !== session.user.id ? (
                      <>
                        {(member.rol_permiso ?? member.role) !== "admin" ? (
                          <IconButton
                            label={t("family.promote")}
                            title={adminLimitReached ? t("family.adminLimitReached") : undefined}
                            tone="primary"
                            loading={
                              memberAction?.type === "promote" &&
                              memberAction.userId === member.user_id
                            }
                            disabled={Boolean(memberAction) || adminLimitReached}
                            onClick={() => void promote(member.user_id)}
                          >
                            <ArrowUpCircle size={20} aria-hidden="true" />
                          </IconButton>
                        ) : null}
                        {isParentAdmin &&
                        (member.rol_permiso ?? member.role) === "admin" &&
                        !isParentRole(member.rol_familiar) ? (
                          <IconButton
                            label={t("family.revokeAdmin")}
                            loading={
                              memberAction?.type === "revoke" &&
                              memberAction.userId === member.user_id
                            }
                            disabled={Boolean(memberAction)}
                            onClick={() => setPendingRevocation(member.user_id)}
                          >
                            <ArrowDownCircle size={20} aria-hidden="true" />
                          </IconButton>
                        ) : null}
                        {(member.rol_permiso ?? member.role) !== "admin" ? (
                          <IconButton
                            label={t("family.remove")}
                            tone="danger"
                            loading={
                              memberAction?.type === "remove" &&
                              memberAction.userId === member.user_id
                            }
                            disabled={Boolean(memberAction)}
                            onClick={() => setPendingRemoval(member.user_id)}
                          >
                            <X size={20} aria-hidden="true" />
                          </IconButton>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {isAdmin &&
      (invitationsError || pendingInvitations.length > 0 || invitationsFeedback !== null) ? (
        <Card variant="outlined" className="space-y-3">
          <div className="space-y-1">
            <h2 className="text-title-large text-on-surface">{t("family.invitationsHeading")}</h2>
            <p className="text-body-small text-on-surface-variant">
              {t("family.invitationsSubtitle")}
            </p>
          </div>
          {invitationsError ? (
            <ErrorMessage
              message={t("family.invitationsLoadFailed")}
              action={
                <Button size="sm" variant="text" onClick={() => void loadInvitations()}>
                  {t("common.retry")}
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {invitationsFeedback ? (
                invitationsFeedback.kind === "success" ? (
                  <SuccessMessage message={invitationsFeedback.text} />
                ) : (
                  <ErrorMessage message={invitationsFeedback.text} />
                )
              ) : null}
              {pendingInvitations.map((pending) => (
                <InviteCode
                  key={pending.invitation_id}
                  code={invitationCode(pending)}
                  roleLabel={invitationRoleLabel(pending)}
                  expiresAt={pending.expira_en}
                  daysRemaining={invitationDaysRemaining(pending.expira_en)}
                  status={invitationStatus(pending)}
                  cancelLoading={cancellingId === pending.invitation_id}
                  onCopy={() => copyCode(pending)}
                  onShare={() => shareCode(pending)}
                  onCancel={() => setPendingCancellation(pending)}
                />
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {family ? (
        <Card variant="outlined" className="space-y-3">
          <h2 className="text-title-large text-on-surface">{t("family.familyActionsHeading")}</h2>
          <FamilyActions
            memberCount={family.member_count}
            familyName={family.family.nombre}
            loadingAction={loadingAction}
            error={actionError}
            onDelete={deleteFamily}
            onLeave={leaveFamily}
          />
        </Card>
      ) : null}

      {isAdmin ? (
        <Dialog
          open={inviteOpen}
          title={t("family.inviteHeading")}
          onClose={closeInviteDialog}
          closeLabel={t("common.close")}
        >
          <div className="space-y-4">
            <p className="text-body-medium text-on-surface-variant">{t("family.inviteBody")}</p>
            <Select
              label={t("family.inviteRoleLabel")}
              hint={t("family.inviteRoleHint")}
              options={groupOptions}
              value={inviteGroup}
              onChange={(event) => {
                const next = event.target.value as InviteGroup;
                setInviteGroup(next);
                if (next !== "otro") {
                  setInviteRelation("");
                  setInviteRelationError(false);
                }
              }}
            />
            {inviteNeedsAdminSlot ? (
              <p className="text-body-small text-on-surface-variant">
                {t("family.inviteAdminFullHint")}
              </p>
            ) : null}
            {inviteGroup === "otro" ? (
              <Select
                label={t("family.inviteRelationLabel")}
                hint={t("family.inviteRelationHint")}
                placeholder={t("family.inviteRelationPlaceholder")}
                options={relationOptions}
                value={inviteRelation}
                error={inviteRelationError ? t("family.inviteRelationRequired") : undefined}
                onChange={(event) => {
                  setInviteRelation(event.target.value as FamilyRole);
                  if (inviteRelationError && event.target.value) {
                    setInviteRelationError(false);
                  }
                }}
              />
            ) : null}
            <Button
              loading={generating}
              disabled={inviteNeedsAdminSlot}
              onClick={() => void generateInvitation()}
            >
              {t("family.generateInvitation")}
            </Button>
            {inviteFeedback ? (
              inviteFeedback.kind === "success" ? (
                <SuccessMessage message={inviteFeedback.text} />
              ) : (
                <ErrorMessage message={inviteFeedback.text} />
              )
            ) : null}
            {createdInvitation ? (
              <InviteCode
                code={invitationCode(createdInvitation)}
                roleLabel={invitationRoleLabel(createdInvitation)}
                expiresAt={createdInvitation.expira_en}
                daysRemaining={invitationDaysRemaining(createdInvitation.expira_en)}
                status={invitationStatus(createdInvitation)}
                loading={generating}
                onCopy={() => copyCode(createdInvitation)}
                onShare={() => shareCode(createdInvitation)}
              />
            ) : null}
          </div>
        </Dialog>
      ) : null}

      <ConfirmDialog
        open={pendingCancellation !== null}
        title={t("family.cancelInvitation")}
        description={t("family.cancelInvitationConfirm", {
          role:
            (pendingCancellation && invitationRoleLabel(pendingCancellation)) ||
            t("family.memberRole"),
        })}
        confirmLabel={t("family.cancelInvitation")}
        cancelLabel={t("common.cancel")}
        destructive
        loading={cancellingId !== null && cancellingId === pendingCancellation?.invitation_id}
        disabled={cancellingId !== null}
        onCancel={() => {
          if (!cancellingId) setPendingCancellation(null);
        }}
        onConfirm={() => {
          if (pendingCancellation) void cancelInvitation(pendingCancellation);
        }}
      />

      <ConfirmDialog
        open={pendingRevocation !== null}
        title={t("family.revokeAdminConfirmTitle")}
        description={t("family.revokeAdminConfirmBody", {
          name:
            family?.members.find((member) => member.user_id === pendingRevocation)
              ?.nombre_visualizacion || t("common.noName"),
        })}
        confirmLabel={t("family.revokeAdminConfirm")}
        cancelLabel={t("common.cancel")}
        loading={memberAction?.type === "revoke" && memberAction.userId === pendingRevocation}
        disabled={Boolean(memberAction)}
        onCancel={() => {
          if (!memberAction) setPendingRevocation(null);
        }}
        onConfirm={() => {
          if (pendingRevocation) void revokeAdmin(pendingRevocation);
        }}
      />

      <ConfirmDialog
        open={pendingRemoval !== null}
        title={t("family.removeConfirmTitle")}
        description={t("family.removeConfirmBody", {
          name:
            family?.members.find((member) => member.user_id === pendingRemoval)
              ?.nombre_visualizacion || t("common.noName"),
        })}
        confirmLabel={t("family.removeConfirm")}
        cancelLabel={t("common.cancel")}
        destructive
        loading={memberAction?.type === "remove" && memberAction.userId === pendingRemoval}
        disabled={Boolean(memberAction)}
        onCancel={() => {
          if (!memberAction) setPendingRemoval(null);
        }}
        onConfirm={() => {
          if (pendingRemoval) void remove(pendingRemoval);
        }}
      />
    </Page>
  );
}
