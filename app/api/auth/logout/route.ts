import { endSession, handler } from "@/lib/server/auth";

export const POST = handler(async () => {
  await endSession();
  return { ok: true };
});
