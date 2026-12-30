import { api } from "./api";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  created_at: string | null;
  read_at: string | null;
}

export interface NotificationsResponse {
  notifications: NotificationItem[];
  unread_count: number;
}

export async function fetchNotifications(): Promise<NotificationsResponse> {
  const res = await api.get<NotificationsResponse>("/notifications");
  return res.data;
}

export async function markAllNotificationsRead(): Promise<{ marked_read: number }> {
  const res = await api.post<{ marked_read: number }>("/notifications/read-all");
  return res.data;
}

export async function markNotificationRead(
  notificationId: string,
): Promise<{ notification: NotificationItem }> {
  const res = await api.post<{ notification: NotificationItem }>(
    `/notifications/${notificationId}/read`,
  );
  return res.data;
}
