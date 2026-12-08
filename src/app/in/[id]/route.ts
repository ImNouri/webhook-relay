import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

function verifySignature(
  secret: string,
  rawBody: string,
  signature: string | null,
): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.replace(/^sha256=/, ""), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const sb = supabaseAdmin();

  const { data: endpoint, error: epError } = await sb
    .from("endpoints")
    .select("id, secret, is_active, owner_id")
    .eq("id", id)
    .maybeSingle();

  if (epError) {
    return NextResponse.json({ error: epError.message }, { status: 500 });
  }
  if (!endpoint) {
    return NextResponse.json({ error: "Unknown endpoint" }, { status: 404 });
  }
  if (!endpoint.is_active) {
    return NextResponse.json({ error: "Endpoint paused" }, { status: 410 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-signature");

  console.log("[ingest] secretLen", endpoint.secret?.length, "sig", signature, "bodyLen", rawBody.length);
  if (!verifySignature(endpoint.secret, rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Body is not valid JSON" }, { status: 400 });
  }

  const idempotencyKey =
    request.headers.get("idempotency-key") ??
    request.headers.get("x-event-id") ??
    null;

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    if (key.toLowerCase() !== "authorization") headers[key] = value;
  });

  const { data: inserted, error: insertError } = await sb
    .from("events")
    .insert({
      endpoint_id: endpoint.id,
      idempotency_key: idempotencyKey,
      payload,
      headers,
    })
    .select("id")
    .maybeSingle();

  if (insertError) {
    // 23505 = unique violation on (endpoint_id, idempotency_key)
    if (insertError.code === "23505") {
      return NextResponse.json({ duplicate: true }, { status: 200 });
    }
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  // Create the first delivery attempt, due immediately.
  await sb.from("deliveries").insert({
    event_id: inserted!.id,
    attempt: 1,
    status: "pending",
    next_attempt_at: new Date().toISOString(),
  });

  return NextResponse.json({ received: true, eventId: inserted!.id }, { status: 202 });
}
