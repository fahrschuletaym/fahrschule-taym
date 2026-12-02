import { connection } from "next/server";
import { getAdminSessionDatabase } from "@/lib/admin/session";

type MpuRow = {
  id: string; reference: string; firstName: string; lastName: string;
  email: string; phone: string; categories: string[]; reasons: string[];
  birthDate: string | null; birthPlace: string | null;
  otherReason: string | null; totalPrice: string; createdAt: Date;
  clientEmailSent: boolean; adminEmailSent: boolean;
};

export default async function AdminMpuPage() {
  await connection();
  const { rows } = await getAdminSessionDatabase().query<MpuRow>(
    `SELECT id, reference, "firstName", "lastName", email, phone, to_char("birthDate", 'DD.MM.YYYY') AS "birthDate", "birthPlace", categories, reasons, "otherReason", "totalPrice", "createdAt", "clientEmailSent", "adminEmailSent" FROM mpu_requests ORDER BY "createdAt" DESC LIMIT 100`
  );
  return <main className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
    <h1 className="text-2xl font-bold text-green-950">MPU-Anfragen</h1>
    <p className="text-sm text-slate-600">Die letzten 100 Anfragen. Dokumente sind nur für angemeldete Administratoren zugänglich.</p>
    {rows.length === 0 && <p>Es liegen noch keine MPU-Anfragen vor.</p>}
    {rows.map((row) => <article key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="break-all text-lg font-bold">{row.reference}</h2><time className="text-sm text-slate-500">{new Date(row.createdAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}</time></div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div><dt className="font-bold">Name</dt><dd>{row.firstName} {row.lastName}</dd></div>
        <div><dt className="font-bold">Geburt</dt><dd>{row.birthDate || "–"} · {row.birthPlace || "–"}</dd></div>
        <div><dt className="font-bold">Kontakt</dt><dd className="break-all">{row.email}</dd><dd>{row.phone}</dd></div>
        <div><dt className="font-bold">Klassen / Preis</dt><dd>{row.categories.join(", ")} · {Number(row.totalPrice).toLocaleString("de-DE", { style: "currency", currency: "EUR" })}</dd></div>
        <div><dt className="font-bold">Gründe</dt><dd>{row.reasons.join(", ")}{row.otherReason ? `: ${row.otherReason}` : ""}</dd></div>
        <div><dt className="font-bold">Benachrichtigungen</dt><dd>Kunde: {row.clientEmailSent ? "gesendet" : "ausstehend"}</dd><dd>Verwaltung: {row.adminEmailSent ? "gesendet" : "ausstehend"}</dd></div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <a className="rounded-lg border border-green-700 px-3 py-2 text-sm font-semibold text-green-800" href={`/api/admin/mpu/${row.id}/photo`}>Foto öffnen</a>
        <a className="rounded-lg border border-green-700 px-3 py-2 text-sm font-semibold text-green-800" href={`/api/admin/mpu/${row.id}/signature`}>Unterschrift öffnen</a>
        {(!row.clientEmailSent || !row.adminEmailSent) && <form action={`/api/admin/mpu/${row.id}/notifications`} method="post"><button className="rounded-lg bg-green-800 px-3 py-2 text-sm font-semibold text-white">E-Mails erneut senden</button></form>}
      </div>
    </article>)}
  </main>;
}
