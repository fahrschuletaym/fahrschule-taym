import "server-only";
import { Resend } from "resend";
import { formatMpuPrice } from "@/lib/mpu/pricing";

export interface MpuClientEmailData {
  reference: string;
  firstName: string;
  lastName: string;
  email: string;
  categories: readonly string[];
  totalPrice: number;
  createdAt: Date | string;
}

export interface MpuEmailDocument {
  data: Buffer;
  mimeType: string;
}

export interface MpuAdminEmailData extends MpuClientEmailData {
  phone: string;
  birthDate: string | null;
  birthPlace: string | null;
  reasons: readonly string[];
  otherReason: string | null;
  photo: MpuEmailDocument;
  signature: MpuEmailDocument;
}

export interface MpuEmailResult {
  success: boolean;
  messageId: string | null;
}

const REASONS: Record<string, string> = {
  ALCOHOL: "Alkohol",
  DRUGS: "Drogen",
  POINTS: "Zu viele Punkte",
  TRAFFIC_VIOLATIONS: "Schwere oder wiederholte Verkehrsverstöße",
  DRIVING_BEHAVIOR: "Auffälliges Fahrverhalten",
  MEDICAL_PSYCHOLOGICAL: "Medizinische oder psychische Gründe",
  OTHER: "Sonstiger Grund",
};

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
const formatBirthDate = (value: string | null) => value ? value.split("-").reverse().join(".") : "–";
const dateTime = (value: Date | string) => new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(value));

function emailConfig() {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = (process.env.MPU_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || process.env.TAYM_MAIL_FROM || "").trim();
  if (!key || !from || /[\r\n]/.test(from)) throw new Error("MPU_EMAIL_CONFIGURATION");
  return { resend: new Resend(key), from };
}

function adminRows(data: MpuAdminEmailData): [string, string][] {
  return [
    ["Referenz", data.reference],
    ["Eingegangen", dateTime(data.createdAt)],
    ["Vorname", data.firstName],
    ["Nachname", data.lastName],
    ["Geburtsdatum", formatBirthDate(data.birthDate)],
    ["Geburtsort", data.birthPlace || "–"],
    ["E-Mail", data.email],
    ["Telefon", data.phone],
    ["Führerscheinklassen", data.categories.join(", ")],
    ["MPU-Gründe", data.reasons.map((reason) => REASONS[reason] || reason).join(", ")],
    ...(data.otherReason ? [["Sonstiger Grund", data.otherReason] as [string, string]] : []),
    ["Gesamtpreis", formatMpuPrice(data.totalPrice)],
    ["Datenschutz", "Einwilligung erteilt"],
  ];
}

export function buildMpuAdminEmail(data: MpuAdminEmailData): string {
  return `<h1>Neue MPU-Anfrage</h1><table>${adminRows(data).map(([label, value]) => `<tr><th align="left" style="padding:5px 16px 5px 0;vertical-align:top">${escapeHtml(label)}</th><td style="padding:5px 0;white-space:pre-wrap">${escapeHtml(value)}</td></tr>`).join("")}</table><p>Foto und Unterschrift befinden sich im Anhang.</p>`;
}

export function buildMpuClientEmail(data: MpuClientEmailData): string {
  return `<p>Guten Tag ${escapeHtml(data.firstName)} ${escapeHtml(data.lastName)},</p><p>wir haben Ihre MPU-Anfrage erhalten und melden uns bei Ihnen.</p><p>Referenz: <strong>${escapeHtml(data.reference)}</strong></p><p>Ihr Fahrschule TAYM Team</p>`;
}

type SendResult = { data: { id: string } | null; error: { statusCode: number | null; name: string } | null };

async function sendWithRetry(send: () => Promise<SendResult>, kind: string): Promise<MpuEmailResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await send();
      if (result.data?.id && !result.error) return { success: true, messageId: result.data.id };
      const status = result.error?.statusCode;
      console.error(`[MPU_EMAIL] ${kind} rejected`, { status: status ?? null, code: result.error?.name ?? "unknown" });
      if (attempt === 2 || (status !== 429 && status !== 408 && (status == null || status < 500))) break;
    } catch {
      console.error(`[MPU_EMAIL] ${kind} transport failed`);
      if (attempt === 2) break;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  return { success: false, messageId: null };
}

export async function sendMpuClientConfirmation(data: MpuClientEmailData): Promise<MpuEmailResult> {
  try {
    const { resend, from } = emailConfig();
    return await sendWithRetry(() => resend.emails.send({ from, to: [data.email], subject: `Bestätigung Ihrer MPU-Anfrage – ${data.reference}`, html: buildMpuClientEmail(data), text: `Guten Tag ${data.firstName} ${data.lastName},\n\nwir haben Ihre MPU-Anfrage erhalten und melden uns bei Ihnen.\n\nReferenz: ${data.reference}\n\nIhr Fahrschule TAYM Team` }, { idempotencyKey: `mpu-client/${data.reference}` }), "client");
  } catch {
    console.error("[MPU_EMAIL] client configuration unavailable");
    return { success: false, messageId: null };
  }
}

export async function sendMpuAdminNotification(data: MpuAdminEmailData): Promise<MpuEmailResult> {
  try {
    const { resend, from } = emailConfig();
    const admin = (process.env.MPU_ADMIN_EMAIL || process.env.APPLICATION_ADMIN_EMAIL || process.env.TAYM_ADMIN_EMAIL || process.env.ADMIN_EMAIL || "info@fahrschule-taym.de").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin)) throw new Error("MPU_ADMIN_EMAIL_CONFIGURATION");
    const extension = data.photo.mimeType === "image/jpeg" ? "jpg" : data.photo.mimeType === "image/webp" ? "webp" : "png";
    return await sendWithRetry(() => resend.emails.send({ from, to: [admin], replyTo: data.email, subject: `Neue MPU-Anfrage – ${data.reference}`, html: buildMpuAdminEmail(data), text: `Neue MPU-Anfrage\n\n${adminRows(data).map(([label, value]) => `${label}: ${value}`).join("\n")}\n\nFoto und Unterschrift befinden sich im Anhang.`, attachments: [{ filename: `passfoto.${extension}`, content: data.photo.data, contentType: data.photo.mimeType }, { filename: "unterschrift.png", content: data.signature.data, contentType: data.signature.mimeType }] }, { idempotencyKey: `mpu-admin-v2/${data.reference}` }), "admin");
  } catch {
    console.error("[MPU_EMAIL] admin configuration unavailable");
    return { success: false, messageId: null };
  }
}

export async function sendMpuNotifications(clientData: MpuClientEmailData, adminData: MpuAdminEmailData) {
  const admin = await sendMpuAdminNotification(adminData);
  const client = await sendMpuClientConfirmation(clientData);
  return { clientEmailSent: client.success, adminEmailSent: admin.success, clientMessageId: client.messageId, adminMessageId: admin.messageId };
}
