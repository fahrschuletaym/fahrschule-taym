import { NextRequest, NextResponse } from "next/server";
import { getAdminSession, getAdminSessionDatabase } from "@/lib/admin/session";
import { sendMpuClientConfirmation, sendMpuAdminNotification } from "@/lib/mpu/email";
import { isAllowedMpuRequest } from "@/lib/mpu/origin";

type Params = { params: Promise<{ id: string; kind: string }> };
const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

export async function GET(_request: NextRequest, { params }: Params) {
  if (!await getAdminSession()) return new NextResponse(null, { status: 401 });
  const { id, kind } = await params;
  if (!validId(id) || !["photo", "signature"].includes(kind)) return new NextResponse(null, { status: 404 });
  const result = await getAdminSessionDatabase().query<{ data: Buffer; mimeType: string }>('SELECT data, "mimeType" FROM mpu_documents WHERE "requestId"=$1 AND kind=$2', [id, kind]);
  const document = result.rows[0];
  if (!document) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(document.data), { headers: { "Content-Type": document.mimeType, "Content-Disposition": `attachment; filename="mpu-${kind}.${document.mimeType === "image/jpeg" ? "jpg" : document.mimeType === "image/webp" ? "webp" : "png"}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function POST(request: NextRequest, { params }: Params) {
  if (!await getAdminSession()) return new NextResponse(null, { status: 401 });
  if (!isAllowedMpuRequest(request)) return new NextResponse(null, { status: 403 });
  const { id, kind } = await params;
  if (!validId(id) || kind !== "notifications") return new NextResponse(null, { status: 404 });
  const pool = getAdminSessionDatabase();
  const result = await pool.query(`SELECT *, to_char("birthDate", 'YYYY-MM-DD') AS "birthDateText" FROM mpu_requests WHERE id=$1`, [id]);
  const row = result.rows[0];
  if (!row) return new NextResponse(null, { status: 404 });
  const data = { reference: row.reference, firstName: row.firstName, lastName: row.lastName, email: row.email, categories: row.categories, totalPrice: Number(row.totalPrice), createdAt: row.createdAt };
  let admin = null;
  if (!row.adminEmailSent) {
    const documents = await pool.query<{ kind: string; data: Buffer; mimeType: string }>('SELECT kind, data, "mimeType" FROM mpu_documents WHERE "requestId"=$1', [id]);
    const photo = documents.rows.find((document) => document.kind === "photo");
    const signature = documents.rows.find((document) => document.kind === "signature");
    if (photo && signature) admin = await sendMpuAdminNotification({ ...data, phone: row.phone, birthDate: row.birthDateText, birthPlace: row.birthPlace, reasons: row.reasons, otherReason: row.otherReason, photo, signature });
    else console.error("[MPU_EMAIL] admin retry documents unavailable");
  }
  const client = row.clientEmailSent ? null : await sendMpuClientConfirmation(data);
  await pool.query('UPDATE mpu_requests SET "clientEmailSent" = "clientEmailSent" OR $1, "adminEmailSent" = "adminEmailSent" OR $2, "updatedAt" = NOW() WHERE id=$3', [client?.success ?? false, admin?.success ?? false, id]);
  return NextResponse.redirect(new URL("/admin/mpu", request.url), 303);
}
