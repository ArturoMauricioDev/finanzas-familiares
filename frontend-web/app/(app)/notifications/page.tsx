import { redirect } from "next/navigation";

export default function NotificationsPage() {
  redirect("/profile?tab=notifications");
}
