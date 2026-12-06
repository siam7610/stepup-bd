import { getDb } from "@/db/client";
import { expireStaleOrders } from "@/server/orders";

export const dynamic = "force-dynamic";

/** Cancels online orders whose payment wasn't verified within 24 hours. Called hourly by a cron trigger. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const expired = await expireStaleOrders(await getDb());
  return Response.json({ expired });
}
