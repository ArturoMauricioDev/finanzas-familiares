import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { ArrowDownCircle, ArrowUpCircle, Pencil, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";

import { FamilyActions } from "../../../../components/family/FamilyActions";
import { InviteCode } from "../../../../components/family/InviteCode";
import {
  Avatar,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorMessage,
  IconButton,
  Loading,
  Page,
  Select,
  SuccessMessage,
} from "../../../../components/ui";
import { useI18n } from "../../../../components/providers/LocaleProvider";
import { useTheme } from "../../../../components/providers/ThemeProvider";
import { api, ApiError, refreshSession } from "../../../../lib/api";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../../../lib/errors";
import {
  invitationCode,
  invitationDaysRemaining,
  invitationStatus,
} from "../../../../lib/invitation";
import { sortMembersByRole } from "../../../../lib/members";
import { applyFamilyLeft, clearSession } from "../../../../lib/session";
import type { FamilyDetail, FamilyRole, Invitation, Member } from "../../../../lib/types";
import { useAuthGuard } from "../../../../hooks/useAuthGuard";
import { useFamilyRealtime } from "../../../../hooks/useFamilyRealtime";
import type { FamilyRealtimeScope } from "../../../../lib/realtime";
import { spacing, shape } from "../../../../lib/generated/tokens";
import { typeStyle } from "../../../../lib/ui-styles";

type InviteGroup = "padre" | "madre" | "hijo" | "hija" | "otro";

const inviteGroupOptions: InviteGroup[] = ["padre", "madre", "hijo", "hija", "otro"];
const MEMBERS_FALLBACK_INTERVAL_MS = 30000;
const inviteRelationOptions: FamilyRole[] = [
  "abuelo",
  "abuela",
  "tio",
  "tia",
  "sobrino",
  "sobrina",
  "otro",
];

export default function FamilyMembersScreen() {
  const router = useRouter();
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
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
        await clearSession();
        router.replace("/auth/login");
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        const reconciled = await refreshSession();
        if (!reconciled) {
          await clearSession();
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
        await clearSession();
        router.replace("/auth/login");
        return null;
      }
      if (err instanceof ApiError && err.status === 403) {
        const reconciled = await refreshSession();
        if (!reconciled) {
          await clearSession();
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
    const timer = setInterval(() => {
      requestRefresh({ family: true, invitations: true });
    }, MEMBERS_FALLBACK_INTERVAL_MS);
    return () => clearInterval(timer);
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
      await Clipboard.setStringAsync(invitationCode(invitation));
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
      setInvitationsFeedback({ kind: "success", text: t("family.deleteInvitationCodeSuccess") });
    } catch (err) {
      const text = await resolveActionError(err);
      if (text) setInvitationsFeedback({ kind: "error", text });
    } finally {
      setCancellingId(null);
      setPendingCancellation(null);
    }
  };

  const shareInvitation = async (invitation: Invitation) => {
    try {
      await Share.share({
        message: t("family.inviteShareMessage", {
          code: invitationCode(invitation),
        }),
      });
    } catch {
      setInvitationsFeedback({ kind: "error", text: t("common.copyCodeFailed") });
    }
  };

  const leaveFamily = async () => {
    setLoadingAction("leave");
    setActionError(null);
    try {
      const data = await api.leaveFamily();
      await applyFamilyLeft(data);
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
      await applyFamilyLeft(data);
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
    family?.members.filter((member) => (member.rol_permiso ?? member.role) === "admin").length ?? 0;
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
        action={<Button title={t("common.retry")} variant="text" onPress={() => void loadFamily()} />}
      />

      {loading ? <Loading /> : null}

      {family ? (
        <Card>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderCopy}>
              <Text style={[typeStyle("titleLarge"), { color: colors.onSurface }]}>
                {t("family.membersHeading")}
              </Text>
              <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                {t("family.memberLimit")}
              </Text>
              <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                {t("family.adminLimit")}
              </Text>
            </View>
            {isAdmin ? (
              <Button
                title={t("family.inviteCta")}
                disabled={memberLimitReached}
                accessibilityHint={
                  memberLimitReached ? t("family.inviteFullHint") : undefined
                }
                onPress={() => setInviteOpen(true)}
              />
            ) : null}
          </View>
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
            orderedMembers.map((member) => (
              <View
                key={member.user_id}
                style={[styles.member, { borderBottomColor: colors.outlineVariant }]}
              >
                <View style={styles.memberIdentity}>
                  <Avatar
                    name={member.nombre_visualizacion}
                    seed={member.user_id}
                    src={member.foto_avatar}
                    size="md"
                  />
                  <View style={styles.memberCopy}>
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={[typeStyle("bodyLarge"), { color: colors.onSurface }]}
                    >
                      {member.nombre_visualizacion || t("common.noName")}
                    </Text>
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
                    >
                      {memberRelation(member)}
                      {member.user_id === session.user.id ? ` · ${t("common.you")}` : ""}
                    </Text>
                  </View>
                </View>

                <View style={styles.memberActions}>
                  {member.user_id === session.user.id ? (
                    <IconButton
                      label={t("family.editMe")}
                      tone="primary"
                      onPress={() => router.push("/profile/edit")}
                    >
                      <Pencil color={colors.primary} size={20} />
                    </IconButton>
                  ) : null}

                  {isAdmin && member.user_id !== session.user.id ? (
                    <>
                      {(member.rol_permiso ?? member.role) !== "admin" ? (
                        <IconButton
                          label={t("family.promote")}
                          hint={adminLimitReached ? t("family.adminLimitReached") : undefined}
                          tone="primary"
                          loading={
                            memberAction?.type === "promote" &&
                            memberAction.userId === member.user_id
                          }
                          disabled={Boolean(memberAction) || adminLimitReached}
                          onPress={() => void promote(member.user_id)}
                        >
                          <ArrowUpCircle color={colors.primary} size={20} />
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
                          onPress={() => setPendingRevocation(member.user_id)}
                        >
                          <ArrowDownCircle color={colors.onSurfaceVariant} size={20} />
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
                          onPress={() => setPendingRemoval(member.user_id)}
                        >
                          <X color={colors.error} size={20} />
                        </IconButton>
                      ) : null}
                    </>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </Card>
      ) : null}

      {isAdmin &&
      (invitationsError || pendingInvitations.length > 0 || invitationsFeedback !== null) ? (
        <Card>
          <Text style={[typeStyle("titleLarge"), { color: colors.onSurface }]}>
            {t("family.invitationsHeading")}
          </Text>
          <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
            {t("family.invitationsSubtitle")}
          </Text>
          {invitationsError ? (
            <ErrorMessage
              message={t("family.invitationsLoadFailed")}
              action={
                <Button
                  title={t("common.retry")}
                  variant="text"
                  onPress={() => void loadInvitations()}
                />
              }
            />
          ) : (
            <>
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
                  onShare={() => shareInvitation(pending)}
                  onCancel={() => setPendingCancellation(pending)}
                />
              ))}
            </>
          )}
        </Card>
      ) : null}

      {family ? (
        <Card>
          <Text style={[typeStyle("titleLarge"), { color: colors.onSurface }]}>
            {t("family.familyActionsHeading")}
          </Text>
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
          <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
            {t("family.inviteBody")}
          </Text>
          <Select
            label={t("family.inviteRoleLabel")}
            value={inviteGroup}
            options={groupOptions}
            onChange={(value) => {
              const next = value as InviteGroup;
              setInviteGroup(next);
              if (next !== "otro") {
                setInviteRelation("");
                setInviteRelationError(false);
              }
            }}
          />
          <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
            {t("family.inviteRoleHint")}
          </Text>
          {inviteNeedsAdminSlot ? (
            <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
              {t("family.inviteAdminFullHint")}
            </Text>
          ) : null}
          {inviteGroup === "otro" ? (
            <Select
              label={t("family.inviteRelationLabel")}
              value={inviteRelation}
              options={relationOptions}
              placeholder={t("family.inviteRelationPlaceholder")}
              error={inviteRelationError ? t("family.inviteRelationRequired") : undefined}
              onChange={(value) => {
                setInviteRelation(value as FamilyRole);
                if (inviteRelationError && value) {
                  setInviteRelationError(false);
                }
              }}
            />
          ) : null}
          <Button
            title={t("family.generateInvitation")}
            loading={generating}
            disabled={inviteNeedsAdminSlot}
            onPress={() => void generateInvitation()}
          />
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
              onShare={() => shareInvitation(createdInvitation)}
            />
          ) : null}
        </Dialog>
      ) : null}

      <Dialog
        open={pendingCancellation !== null}
        title={t("family.deleteInvitationCode")}
        onClose={() => {
          if (!cancellingId) setPendingCancellation(null);
        }}
        closeLabel={t("common.cancel")}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("family.deleteInvitationCodeConfirm", {
            role:
              (pendingCancellation && invitationRoleLabel(pendingCancellation)) ||
              t("family.memberRole"),
          })}
        </Text>
        <Button
          title={t("family.deleteInvitationCode")}
          variant="danger"
          loading={cancellingId !== null && cancellingId === pendingCancellation?.invitation_id}
          disabled={cancellingId !== null}
          onPress={() => {
            if (pendingCancellation) void cancelInvitation(pendingCancellation);
          }}
        />
      </Dialog>

      <Dialog
        open={pendingRevocation !== null}
        title={t("family.revokeAdminConfirmTitle")}
        onClose={() => {
          if (!memberAction) setPendingRevocation(null);
        }}
        closeLabel={t("common.cancel")}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("family.revokeAdminConfirmBody", {
            name:
              family?.members.find((member) => member.user_id === pendingRevocation)
                ?.nombre_visualizacion || t("common.noName"),
          })}
        </Text>
        <Button
          title={t("family.revokeAdminConfirm")}
          loading={memberAction?.type === "revoke" && memberAction.userId === pendingRevocation}
          disabled={Boolean(memberAction)}
          onPress={() => {
            if (pendingRevocation) void revokeAdmin(pendingRevocation);
          }}
        />
      </Dialog>

      <Dialog
        open={pendingRemoval !== null}
        title={t("family.removeConfirmTitle")}
        onClose={() => {
          if (!memberAction) setPendingRemoval(null);
        }}
        closeLabel={t("common.cancel")}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("family.removeConfirmBody", {
            name:
              family?.members.find((member) => member.user_id === pendingRemoval)
                ?.nombre_visualizacion || t("common.noName"),
          })}
        </Text>
        <Button
          title={t("family.removeConfirm")}
          variant="danger"
          loading={memberAction?.type === "remove" && memberAction.userId === pendingRemoval}
          disabled={Boolean(memberAction)}
          onPress={() => {
            if (pendingRemoval) void remove(pendingRemoval);
          }}
        />
      </Dialog>
    </Page>
  );
}

const styles = StyleSheet.create({
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing[3],
  },
  cardHeaderCopy: {
    flex: 1,
    gap: spacing[1],
  },
  member: {
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
    paddingVertical: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  memberIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    flex: 1,
    minWidth: 0,
  },
  memberCopy: {
    flex: 1,
    minWidth: 0,
    gap: spacing[1],
  },
  memberActions: {
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "flex-end",
    flexShrink: 0,
    marginLeft: "auto",
    gap: spacing[0],
  },
  invitation: {
    borderRadius: shape.sm,
    padding: spacing[3],
    gap: spacing[2],
  },
});
