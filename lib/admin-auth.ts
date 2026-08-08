import { getChatGPTUser, requireChatGPTUser } from "@/app/chatgpt-auth";
import { runtimeEnv } from "./platform";

function allowedEmails(): Set<string> {
  return new Set((runtimeEnv().ADMIN_EMAILS ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

export async function requireAdminPage() {
  if (runtimeEnv().ADMIN_DEV_BYPASS === "true") {
    return { userId: "local", displayName: "Local admin", email: "local@example.com", fullName: "Local admin" };
  }
  const user = await requireChatGPTUser("/admin");
  if (!allowedEmails().has(user.email.toLowerCase())) throw new Error("ADMIN_FORBIDDEN");
  return user;
}

export async function requireAdminApi(): Promise<Response | null> {
  if (runtimeEnv().ADMIN_DEV_BYPASS === "true") return null;
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  if (!allowedEmails().has(user.email.toLowerCase())) return Response.json({ error: "Administrator access required" }, { status: 403 });
  return null;
}
