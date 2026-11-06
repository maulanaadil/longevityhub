import type { NotificationTarget } from "@repo/contracts";
import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { router, type Href } from "expo-router";
import { Platform } from "react-native";

import { api } from "@/services";
import { keys, queryClient } from "@/lib/query";
import { useRole } from "@/lib/session";

type Notifications = typeof import("expo-notifications");

let registeredToken: string | null = null;

/** Older dev clients lack the native module, and Metro reports a failed import even when it is caught. */
const loadNotifications = async (): Promise<Notifications | null> =>
  requireOptionalNativeModule("ExpoPushTokenManager") ? import("expo-notifications") : null;

const projectId = () =>
  (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ?? Constants.easConfig?.projectId;

export type Audience = "member" | "coach" | "staff";

export const useAudience = (): Audience => {
  const { isMember, isDoctor, isHubAdmin } = useRole();
  if (isMember) return "member";
  return isDoctor || isHubAdmin ? "staff" : "coach";
};

/** Health Coaches have no Program tab; their program notices point to the Jadwal tab. */
export const targetHref = (target: NotificationTarget | null | undefined, audience: Audience): Href | null => {
  if (!target) return null;
  if (target.kind === "PROGRAM") {
    if (audience === "member") return "/program";
    if (audience === "coach") return "/schedules";
    return { pathname: "/program/[programId]", params: { programId: target.id } };
  }
  if (audience === "member") return "/community-sessions";
  return { pathname: "/community-event/[eventId]", params: { eventId: target.id } };
};

/** Asks once after sign-in, then keeps the device token on the server and routes notification taps. */
export const startPush = async (audience: Audience) => {
  const Notifications = await loadNotifications();
  if (!Notifications) return () => undefined;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  const received = Notifications.addNotificationReceivedListener(() =>
    queryClient.invalidateQueries({ queryKey: keys.notifications }),
  );
  const tapped = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as { target?: NotificationTarget } | undefined;
    queryClient.invalidateQueries({ queryKey: keys.notifications });
    const href = targetHref(data?.target, audience);
    if (href) router.push(href);
  });
  register(Notifications).catch(() => undefined);
  return () => {
    received.remove();
    tapped.remove();
  };
};

const register = async (Notifications: Notifications) => {
  const id = projectId();
  if (!Device.isDevice || !id) return;
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("default", {
      name: "Pemberitahuan program",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted ? current.status : (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  await api.notification.v1.notifications.registerDevice({ token, platform: Platform.OS === "ios" ? "ios" : "android" });
  registeredToken = token;
};

export const unregisterPush = async (accessToken: string) => {
  if (!registeredToken) return;
  const token = registeredToken;
  registeredToken = null;
  await api.notification.v1.notifications.unregisterDevice(token, accessToken).catch(() => undefined);
};
