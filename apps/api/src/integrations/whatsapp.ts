import { createHmac, timingSafeEqual } from "node:crypto";
import type { AppConfig } from "../config/env.js";
import { AppError } from "../lib/errors.js";

export interface WhatsAppMessageResult {
  configured: boolean;
  providerMessageId: string | null;
  status: "sent" | "fallback";
}

export function verifyWhatsAppSignature(rawBody: string, signature: string | undefined, appSecret: string): boolean {
  if (!appSecret || !signature?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const supplied = signature.slice("sha256=".length);
  if (supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(expected, "hex"));
}

export async function sendWhatsAppText(
  config: AppConfig,
  to: string,
  text: string,
): Promise<WhatsAppMessageResult> {
  if (!config.whatsappAccessToken || !config.whatsappPhoneNumberId) {
    return { configured: false, providerMessageId: null, status: "fallback" };
  }
  if (!/^\+[1-9][0-9]{7,14}$/.test(to)) {
    throw new AppError(400, "VALIDATION_ERROR", "WhatsApp recipient must use E.164 phone format.");
  }

  const endpoint =
    `https://graph.facebook.com/${encodeURIComponent(config.whatsappApiVersion)}/` +
    `${encodeURIComponent(config.whatsappPhoneNumberId)}/messages`;
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.whatsappAccessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: to.replace(/^\+/, ""),
        type: "text",
        text: { preview_url: false, body: text },
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new AppError(502, "WHATSAPP_UNAVAILABLE", "WhatsApp Cloud API could not be reached.");
  }
  const payload = await response.json().catch(() => null) as
    | { messages?: Array<{ id?: string }> }
    | null;
  if (!response.ok) {
    throw new AppError(502, "WHATSAPP_ERROR", "WhatsApp Cloud API rejected the message.");
  }
  const providerMessageId = payload?.messages?.[0]?.id ?? null;
  if (!providerMessageId) {
    throw new AppError(502, "WHATSAPP_ERROR", "WhatsApp Cloud API returned no message identifier.");
  }
  return { configured: true, providerMessageId, status: "sent" };
}
