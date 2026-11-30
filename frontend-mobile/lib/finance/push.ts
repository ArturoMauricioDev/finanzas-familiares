import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import { api } from "../api";
import type { PushToken } from "../types";

function platform(): "web" | "ios" | "android" {
  if (Platform.OS === "ios") return "ios";
  if (Platform.OS === "android") return "android";
  return "web";
}

/** Shows incoming notifications while the app is foregrounded. */
export function configureForegroundNotifications(): void {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Notifications are an enhancement; a failure must not break the app.
  }
}

/** Requests permission and returns the Expo push token, if one is available. */
export async function getPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: AndroidImportance.DEFAULT,
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== "granted") return null;
    const token = await Notifications.getExpoPushTokenAsync();
    return token.data ?? null;
  } catch {
    return null;
  }
}

/**
 * Registers the device token with the backend. Best-effort: failures stay
 * silent so a missing push service never blocks the inbox.
 */
export async function registerForPushNotifications(): Promise<PushToken | null> {
  const token = await getPushToken();
  if (!token) return null;
  try {
    return await api.registerPushToken({ token, platform: platform() });
  } catch {
    return null;
  }
}

function movementIdFromResponse(response: Notifications.NotificationResponse): string | null {
  const data = response.notification.request.content.data as
    | { movement_id?: unknown }
    | null
    | undefined;
  return typeof data?.movement_id === "string" ? data.movement_id : null;
}

/**
 * Subscribes to notification taps. The caller decides where to navigate, so
 * tests and the router stay decoupled from this module.
 */
export function addNotificationTapListener(
  navigate: (movementId: string | null) => void,
): () => void {
  let subscription: { remove: () => void } | null = null;
  try {
    subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      navigate(movementIdFromResponse(response));
    });
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) navigate(movementIdFromResponse(response));
    });
  } catch {
    subscription = null;
  }
  return () => subscription?.remove();
}