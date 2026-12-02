
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getAdminSessionDatabase } from "@/lib/admin/session";
import { sendMpuNotifications } from "@/lib/mpu/email";
import { isValidBirthDate, isValidBirthPlace, normalizeBirthPlace } from "@/lib/mpu/birth-details";
import { isAllowedMpuRequest } from "@/lib/mpu/origin";


import {
  calculateValidatedMpuPrice,
} from "@/lib/mpu/pricing";


// ======================================================
// CONFIGURATION
// ======================================================


const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const MAX_SIGNATURE_SIZE = 512 * 1024;
const MAX_REQUEST_SIZE = 7 * 1024 * 1024;

const attempts = globalThis as typeof globalThis & { mpuAttempts?: Map<string, number[]> };
const attemptMap = attempts.mpuAttempts ??= new Map<string, number[]>();

function limitAttempts(request: NextRequest) {
  const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (attemptMap.get(key) ?? []).filter((time) => now - time < 15 * 60_000);
  if (recent.length >= 15) throw new RequestError("Zu viele Anfragen. Bitte versuchen Sie es später erneut.", 429);
  recent.push(now);
  attemptMap.set(key, recent);
  if (attemptMap.size > 10000) {
    for (const [ip, times] of attemptMap) if (times.every((time) => now - time >= 15 * 60_000)) attemptMap.delete(ip);
    if (attemptMap.size > 10000) {
      const oldest = attemptMap.keys().next().value;
      if (oldest !== undefined) attemptMap.delete(oldest);
    }
  }
}

async function readBoundedForm(request: NextRequest): Promise<FormData> {
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError("Das Formular konnte nicht gelesen werden.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_REQUEST_SIZE) {
      await reader.cancel();
      throw new RequestError("Die Anfrage ist zu groß.", 413);
    }
    chunks.push(value);
  }
  return new Response(Buffer.concat(chunks), { headers: { "content-type": request.headers.get("content-type") || "" } }).formData();
}


const ALLOWED_REASONS = [
  "ALCOHOL",
  "DRUGS",
  "POINTS",
  "TRAFFIC_VIOLATIONS",
  "DRIVING_BEHAVIOR",
  "MEDICAL_PSYCHOLOGICAL",
  "OTHER",
] as const;

type MpuReason = (typeof ALLOWED_REASONS)[number];

const ALLOWED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

// ======================================================
// ERREURS PERSONNALISÉES
// ======================================================

class RequestError extends Error {
  public readonly status: number;

  constructor(message: string, status = 400) {
    super(message);

    this.name = "RequestError";
    this.status = status;
  }
}

// ======================================================
// RÉPONSES JSON
// ======================================================

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ======================================================
// LECTURE DES CHAMPS
// ======================================================

function readText(
  formData: FormData,
  field: string
): string {
  const value = formData.get(field);

  return typeof value === "string"
    ? value.trim()
    : "";
}

function readArray(
  formData: FormData,
  field: string
): unknown[] {
  const values = formData.getAll(field);

  if (values.length > 1) {
    return values;
  }

  const value = values[0];

  if (typeof value !== "string") {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Accepte également une valeur unique.
  }

  return value ? [value] : [];
}

// ======================================================
// VALIDATION DES INFORMATIONS PERSONNELLES
// ======================================================

function validateName(
  value: string,
  label: string
): string {
  const normalized = value
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();

  if (
    normalized.length < 2 ||
    normalized.length > 100
  ) {
    throw new RequestError(
      `${label} ist ungültig.`
    );
  }

  if (
    !/^[\p{L}\p{M}\s.'’\-]+$/u.test(normalized)
  ) {
    throw new RequestError(
      `${label} enthält ungültige Zeichen.`
    );
  }

  return normalized;
}

function validateEmail(value: string): string {
  const email = value.toLowerCase().trim();

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new RequestError(
      "Bitte geben Sie eine gültige E-Mail-Adresse ein."
    );
  }

  return email;
}

function validatePhone(value: string): string {
  const phone = value.replace(/[\s().-]/g, "");

  if (!/^\+?[0-9]{7,15}$/.test(phone)) {
    throw new RequestError(
      "Bitte geben Sie eine gültige Telefonnummer ein."
    );
  }

  return phone;
}

// ======================================================
// VALIDATION DES MOTIFS MPU
// ======================================================

function validateReasons(
  values: unknown[]
): MpuReason[] {
  if (
    values.length === 0 ||
    values.length > ALLOWED_REASONS.length
  ) {
    throw new RequestError(
      "Bitte wählen Sie mindestens einen MPU-Grund aus."
    );
  }

  const result = new Set<MpuReason>();

  for (const value of values) {
    if (typeof value !== "string") {
      throw new RequestError(
        "Ungültiger MPU-Grund."
      );
    }

    const reason = value.trim().toUpperCase();

    if (
      !ALLOWED_REASONS.includes(
        reason as MpuReason
      )
    ) {
      throw new RequestError(
        "Ungültiger MPU-Grund."
      );
    }

    result.add(reason as MpuReason);
  }

  return [...result];
}

function validateOtherReason(
  value: string,
  reasons: MpuReason[]
): string | null {
  if (!reasons.includes("OTHER")) {
    return null;
  }

  if (value.length < 3 || value.length > 1000) {
    throw new RequestError(
      "Bitte beschreiben Sie den sonstigen MPU-Grund."
    );
  }

  return value;
}

// ======================================================
// VALIDATION DU CONSENTEMENT
// ======================================================

function validateConsent(
  formData: FormData
): boolean {
  const consent = readText(
    formData,
    "privacyAccepted"
  );

  if (
    consent !== "true" &&
    consent !== "on" &&
    consent !== "1"
  ) {
    throw new RequestError(
      "Bitte bestätigen Sie die Datenschutzhinweise."
    );
  }

  return true;
}

// ======================================================
// VALIDATION DES FICHIERS
// ======================================================

function isPng(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer
      .subarray(0, 8)
      .equals(
        Buffer.from([
          137, 80, 78, 71, 13, 10, 26, 10,
        ])
      )
  );
}

function isJpeg(buffer: Buffer): boolean {
  return (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  );
}

function isWebp(buffer: Buffer): boolean {
  return (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  );
}

async function validatePhoto(
  value: FormDataEntryValue | null
): Promise<void> {
  if (!(value instanceof File) || value.size === 0) {
    throw new RequestError(
      "Bitte laden Sie ein Passfoto hoch."
    );
  }

  if (value.size > MAX_PHOTO_SIZE) {
    throw new RequestError(
      "Das Passfoto darf maximal 5 MB groß sein.",
      413
    );
  }

  if (!ALLOWED_PHOTO_TYPES.includes(value.type)) {
    throw new RequestError(
      "Erlaubte Fotoformate: JPG, PNG und WEBP."
    );
  }

  const buffer = Buffer.from(
    await value.arrayBuffer()
  );

  const valid =
    (value.type === "image/png" && isPng(buffer)) ||
    (value.type === "image/jpeg" && isJpeg(buffer)) ||
    (value.type === "image/webp" && isWebp(buffer));

  if (!valid) {
    throw new RequestError(
      "Die Fotodatei ist ungültig."
    );
  }
}

async function validateSignature(
  value: FormDataEntryValue | null
): Promise<void> {
  if (!(value instanceof File) || value.size === 0) {
    throw new RequestError(
      "Bitte leisten Sie Ihre Unterschrift."
    );
  }

  if (value.size > MAX_SIGNATURE_SIZE) {
    throw new RequestError(
      "Die Unterschrift ist zu groß.",
      413
    );
  }

  if (value.type !== "image/png") {
    throw new RequestError(
      "Ungültiges Unterschriftsformat."
    );
  }

  const buffer = Buffer.from(
    await value.arrayBuffer()
  );

  if (!isPng(buffer)) {
    throw new RequestError(
      "Die Unterschriftsdatei ist ungültig."
    );
  }
}

// ======================================================
// PROTECTION ANTI-SPAM
// ======================================================

function validateHoneypot(
  formData: FormData
): void {
  const website = readText(formData, "website");

  if (website.length > 0) {
    throw new RequestError(
      "Die Anfrage konnte nicht verarbeitet werden."
    );
  }
}

// ======================================================
// ROUTE POST
// ======================================================

export async function POST(
  request: NextRequest
) {
  try {
    limitAttempts(request);
    if (!isAllowedMpuRequest(request)) {
      throw new RequestError("Diese Anfrage ist nicht erlaubt.", 403);
    }
    // --------------------------------------------------
    // Vérification du type de requête
    // --------------------------------------------------

    const contentType =
      request.headers.get("content-type") || "";

    if (
      !contentType
        .toLowerCase()
        .includes("multipart/form-data")
    ) {
      throw new RequestError(
        "Ungültiges Anfrageformat.",
        415
      );
    }

    const contentLength = Number(
      request.headers.get("content-length") || "0"
    );

    if (contentLength > MAX_REQUEST_SIZE) {
      throw new RequestError(
        "Die Anfrage ist zu groß.",
        413
      );
    }

    // --------------------------------------------------
    // Lecture du formulaire
    // --------------------------------------------------

    let formData: FormData;

    try {
      formData = await readBoundedForm(request);
    } catch (error) {
      if (error instanceof RequestError) throw error;
      throw new RequestError(
        "Das Formular konnte nicht gelesen werden."
      );
    }

    validateHoneypot(formData);

    // --------------------------------------------------
    // Informations personnelles
    // --------------------------------------------------

    const firstName = validateName(
      readText(formData, "firstName"),
      "Vorname"
    );

    const lastName = validateName(
      readText(formData, "lastName"),
      "Nachname"
    );

    const email = validateEmail(
      readText(formData, "email")
    );

    const phone = validatePhone(
      readText(formData, "phone")
    );

    const birthDate = readText(formData, "birthDate");
    const birthPlace = normalizeBirthPlace(readText(formData, "birthPlace"));
    if (!isValidBirthDate(birthDate)) throw new RequestError("Bitte geben Sie ein gültiges Geburtsdatum ein.");
    if (!isValidBirthPlace(birthPlace)) throw new RequestError("Bitte überprüfen Sie Ihren Geburtsort.");

    // --------------------------------------------------
    // Protection contre les demandes répétées
    // --------------------------------------------------



    // --------------------------------------------------
    // Calcul sécurisé du tarif
    // --------------------------------------------------


    let pricing: ReturnType<typeof calculateValidatedMpuPrice>;
    try {
      pricing = calculateValidatedMpuPrice(
        readArray(formData, "categories")
      );
    } catch {
      throw new RequestError(
        "Bitte wählen Sie gültige Führerscheinklassen aus."
      );
    }

    // --------------------------------------------------
    // Validation des motifs
    // --------------------------------------------------

    const reasons = validateReasons(
      readArray(formData, "reasons")
    );

    const otherReason = validateOtherReason(
      readText(formData, "otherReason"),
      reasons
    );

    validateConsent(formData);

    // --------------------------------------------------
    // Validation de la photo et de la signature
    // --------------------------------------------------

    const photo = formData.get("photo");
    const signature = formData.get("signature");
    await validatePhoto(photo);

    await validateSignature(
      signature
    );

    // --------------------------------------------------
    // Stockage privé
    // --------------------------------------------------
    //
    // Les pièces restent dans PostgreSQL et ne sont accessibles
    // que par les routes administrateur authentifiées.
    // --------------------------------------------------

    if (!(photo instanceof File) || !(signature instanceof File)) throw new RequestError("Dokumente fehlen.");
    const id = randomUUID();
    const reference = `MPU-${new Date().getUTCFullYear()}-${randomUUID().replaceAll("-", "").toUpperCase()}`;
    const photoId = randomUUID();
    const signatureId = randomUUID();
    const photoData = Buffer.from(await photo.arrayBuffer());
    const signatureData = Buffer.from(await signature.arrayBuffer());
    const client = await getAdminSessionDatabase().connect();
    let createdAt: Date;
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [email]);
      const count = await client.query<{ count: string }>('SELECT count(*) FROM mpu_requests WHERE "email" = $1 AND "createdAt" > NOW() - INTERVAL \'15 minutes\'', [email]);
      if (Number(count.rows[0].count) >= 3) throw new RequestError("Zu viele Anfragen. Bitte versuchen Sie es später erneut.", 429);
      const result = await client.query<{ createdAt: Date }>(
        `INSERT INTO mpu_requests ("id", "reference", "firstName", "lastName", "email", "phone", "categories", "reasons", "otherReason", "photoUrl", "signatureUrl", "totalPrice", "privacyAccepted", "updatedAt", "birthDate", "birthPlace")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,NOW(),$13,$14) RETURNING "createdAt"`,
        [id, reference, firstName, lastName, email, phone, pricing.categories, reasons, otherReason, photoId, signatureId, pricing.totalPrice, birthDate || null, birthPlace || null]
      );
      await client.query('INSERT INTO mpu_documents ("id", "requestId", "kind", "mimeType", "data") VALUES ($1,$2,$3,$4,$5),($6,$2,$7,$8,$9)', [photoId, id, "photo", photo.type, photoData, signatureId, "signature", signature.type, signatureData]);
      createdAt = result.rows[0].createdAt;
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    const clientEmailData = { reference, firstName, lastName, email, categories: pricing.categories, totalPrice: pricing.totalPrice, createdAt };
    const notifications = await sendMpuNotifications(clientEmailData, { ...clientEmailData, phone, birthDate: birthDate || null, birthPlace: birthPlace || null, reasons, otherReason, photo: { data: photoData, mimeType: photo.type }, signature: { data: signatureData, mimeType: signature.type } });
    await getAdminSessionDatabase().query('UPDATE mpu_requests SET "clientEmailSent"="clientEmailSent" OR $1, "adminEmailSent"="adminEmailSent" OR $2, "updatedAt"=NOW() WHERE id=$3', [notifications.clientEmailSent, notifications.adminEmailSent, id]).catch(() => console.error("[MPU_REQUEST] Notification status update failed"));
    return jsonResponse({ success: true, reference, totalPrice: pricing.totalPrice, clientEmailSent: notifications.clientEmailSent });
  } catch (error: unknown) {
    if (error instanceof RequestError) {
      return jsonResponse(
        {
          success: false,
          message: error.message,
        },
        error.status
      );
    }

    // Ne pas journaliser les données du formulaire.
    console.error("[MPU_REQUEST] Internal error");

    return jsonResponse(
      {
        success: false,
        message:
          "Ein technischer Fehler ist aufgetreten. Bitte versuchen Sie es später erneut.",
      },
      500
    );
  }
}
