
import { Resend } from "resend";

import {
  formatMpuPrice,
  validateMpuCategories,
} from "@/lib/mpu/pricing";

// ======================================================
// FAHRSCHULE TAYM
// MPU-Anfrage & Vorbereitung
// Fichier : lib/mpu/email.ts
// ======================================================

// ======================================================
// CONFIGURATION
// ======================================================

const BRAND = {
  name: "Fahrschule TAYM",
  primary: "#103C24",
  secondary: "#237A36",
  accent: "#B8E634",
  background: "#F3F6F3",
  white: "#FFFFFF",
  text: "#17251C",
  muted: "#66756B",
  border: "#DFE7DF",
} as const;

// ======================================================
// TYPES
// ======================================================

export interface MpuClientEmailData {
  reference: string;
  firstName: string;
  lastName: string;
  email: string;
  categories: readonly string[];
  totalPrice: number;
  createdAt: Date | string;
}

export interface MpuAdminEmailData {
  reference: string;
  createdAt: Date | string;
}

export interface MpuEmailResult {
  success: boolean;
  messageId: string | null;
}

// ======================================================
// CONFIGURATION RESEND
// ======================================================

let resendInstance: Resend | null = null;

function getResend(): Resend {
  const apiKey = process.env.RESEND_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      "RESEND_API_KEY is not configured."
    );
  }

  if (!resendInstance) {
    resendInstance = new Resend(apiKey);
  }

  return resendInstance;
}

function getSender(): string {
  const sender = (
    process.env.MPU_FROM_EMAIL ||
    process.env.RESEND_FROM_EMAIL ||
    ""
  ).trim();

  if (!sender || /[\r\n]/.test(sender)) {
    throw new Error(
      "MPU sender email is not configured."
    );
  }

  return sender;
}

function getAdminEmail(): string {
  const email = (
    process.env.MPU_ADMIN_EMAIL ||
    process.env.APPLICATION_ADMIN_EMAIL ||
    process.env.TAYM_ADMIN_EMAIL ||
    process.env.ADMIN_EMAIL ||
    ""
  ).trim();

  if (!isValidEmail(email)) {
    throw new Error(
      "MPU administrator email is not configured."
    );
  }

  return email;
}

function getWebsiteUrl(): string {
  const value = (
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://fahrschule-taym.de"
  ).trim();

  const url = new URL(value);

  if (url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    return "https://fahrschule-taym.de";
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password
  ) {
    throw new Error("Invalid website URL.");
  }

  return url.origin;
}

// ======================================================
// OUTILS DE VALIDATION
// ======================================================

function isValidEmail(value: string): boolean {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

function validateReference(value: string): string {
  if (
    typeof value !== "string" ||
    !/^MPU-[A-Z0-9-]{1,100}$/i.test(value)
  ) {
    throw new Error("Invalid MPU reference.");
  }

  return value;
}

// Protection contre les injections HTML.

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(value: Date | string): string {
  const date =
    value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid MPU request date.");
  }

  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Berlin",
  }).format(date);
}

// ======================================================
// COMPOSANTS HTML INTERNES
// ======================================================

function createInformationRow(
  label: string,
  value: unknown
): string {
  return `
    <tr>
      <td
        style="
          padding:12px 14px;
          color:${BRAND.muted};
          font-size:13px;
          border-bottom:1px solid ${BRAND.border};
          word-break:break-word;
        "
      >
        ${escapeHtml(label)}
      </td>

      <td
        align="right"
        style="
          padding:12px 14px;
          color:${BRAND.text};
          font-size:14px;
          font-weight:600;
          border-bottom:1px solid ${BRAND.border};
          word-break:break-word;
        "
      >
        ${escapeHtml(value)}
      </td>
    </tr>
  `;
}

function createInformationTable(
  rows: string
): string {
  return `
    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      style="
        width:100%;
        border:1px solid ${BRAND.border};
        border-radius:12px;
        background:#F8FAF8;
      "
    >
      ${rows}
    </table>
  `;
}

function createPriceBox(
  totalPrice: number
): string {
  return `
    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      style="
        margin-top:20px;
        background:#EEF7E9;
        border:1px solid #D5E8CD;
        border-radius:12px;
      "
    >
      <tr>
        <td style="padding:22px;">

          <p style="
            margin:0 0 8px;
            color:${BRAND.secondary};
            font-size:13px;
            font-weight:600;
          ">
            Gesamtpreis der Vorbereitungsleistung
          </p>

          <p style="
            margin:0;
            color:${BRAND.primary};
            font-size:30px;
            line-height:38px;
            font-weight:700;
          ">
            ${escapeHtml(formatMpuPrice(totalPrice))}
          </p>

          <p style="
            margin:10px 0 0;
            color:${BRAND.muted};
            font-size:12px;
            line-height:19px;
          ">
            Preis für die angebotene Vorbereitung und
            Begleitung. Amtliche Untersuchungsgebühren
            sind davon zu unterscheiden.
          </p>

        </td>
      </tr>
    </table>
  `;
}

function createButton(
  label: string,
  href: string
): string {
  return `
    <table
      role="presentation"
      cellspacing="0"
      cellpadding="0"
      width="100%"
      style="margin-top:26px;"
    >
      <tr>
        <td align="center">

          <a
            href="${escapeHtml(href)}"
            style="
              display:inline-block;
              background:${BRAND.secondary};
              color:${BRAND.white};
              padding:15px 28px;
              border-radius:8px;
              font-size:14px;
              font-weight:700;
              text-decoration:none;
              line-height:22px;
            "
          >
            ${escapeHtml(label)}
          </a>

        </td>
      </tr>
    </table>
  `;
}

// ======================================================
// STRUCTURE HTML COMMUNE
// ======================================================

interface EmailLayoutOptions {
  title: string;
  subtitle: string;
  preheader: string;
  content: string;
}

function createEmailLayout({
  title,
  subtitle,
  preheader,
  content,
}: EmailLayoutOptions): string {
  const websiteUrl = getWebsiteUrl();

  return `
<!DOCTYPE html>
<html lang="de">

<head>

  <meta charset="UTF-8" />

  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0"
  />

  <meta name="color-scheme" content="light" />

  <title>${escapeHtml(title)}</title>

  <style>

    body {
      margin: 0;
      padding: 0;
      background: ${BRAND.background};
      font-family: Arial, Helvetica, sans-serif;
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }

    table {
      border-spacing: 0;
    }

    a {
      color: ${BRAND.secondary};
    }

    @media only screen and (max-width: 600px) {

      .outer-padding {
        padding: 12px 8px !important;
      }

      .email-container {
        width: 100% !important;
      }

      .header-padding {
        padding: 26px 20px !important;
      }

      .content-padding {
        padding: 24px 18px !important;
      }

      .email-title {
        font-size: 24px !important;
        line-height: 32px !important;
      }

      .footer-padding {
        padding: 20px 16px !important;
      }

    }

  </style>

</head>

<body>

  <div style="
    display:none;
    max-height:0;
    max-width:0;
    opacity:0;
    overflow:hidden;
    mso-hide:all;
  ">
    ${escapeHtml(preheader)}
  </div>

  <table
    role="presentation"
    width="100%"
    cellspacing="0"
    cellpadding="0"
    bgcolor="${BRAND.background}"
  >

    <tr>

      <td
        align="center"
        class="outer-padding"
        style="padding:36px 16px;"
      >

        <table
          role="presentation"
          width="600"
          cellspacing="0"
          cellpadding="0"
          class="email-container"
          style="
            width:100%;
            max-width:600px;
            background:${BRAND.white};
            border:1px solid ${BRAND.border};
            border-radius:14px;
            overflow:hidden;
          "
        >

          <!-- EN-TÊTE -->

          <tr>

            <td
              bgcolor="${BRAND.primary}"
              class="header-padding"
              style="
                padding:34px 32px;
                background:${BRAND.primary};
                color:${BRAND.white};
              "
            >

              <p style="
                font-size:24px;
                font-weight:700;
                margin:0;
                letter-spacing:-0.5px;
              ">
                Fahrschule
                <span style="color:${BRAND.accent};">
                  TAYM
                </span>
              </p>

              <p style="
                font-size:13px;
                color:#D5E9D7;
                margin:8px 0 0;
              ">
                MPU-Anfrage &amp; Vorbereitung
              </p>

            </td>

          </tr>

          <!-- BANDE VERTE -->

          <tr>
            <td
              height="5"
              bgcolor="${BRAND.accent}"
              style="
                height:5px;
                background:${BRAND.accent};
              "
            ></td>
          </tr>

          <!-- CONTENU -->

          <tr>

            <td
              class="content-padding"
              style="
                padding:34px 32px;
                color:${BRAND.text};
                font-size:15px;
                line-height:24px;
              "
            >

              <h1
                class="email-title"
                style="
                  margin:0 0 12px;
                  color:${BRAND.primary};
                  font-size:28px;
                  line-height:36px;
                  font-weight:700;
                "
              >
                ${escapeHtml(title)}
              </h1>

              <p style="
                margin:0 0 24px;
                color:${BRAND.muted};
                font-size:14px;
                line-height:22px;
              ">
                ${escapeHtml(subtitle)}
              </p>

              ${content}

            </td>

          </tr>

          <!-- PIED DE PAGE -->

          <tr>

            <td
              class="footer-padding"
              bgcolor="#F7F9F7"
              style="
                padding:24px 30px;
                border-top:1px solid ${BRAND.border};
                text-align:center;
              "
            >

              <p style="
                margin:0 0 8px;
                color:${BRAND.primary};
                font-size:15px;
                font-weight:700;
              ">
                Fahrschule TAYM
              </p>

              <p style="
                margin:0 0 12px;
                color:${BRAND.muted};
                font-size:12px;
                line-height:19px;
              ">
                MPU-Vorbereitung und Begleitung
              </p>

              <a
                href="${escapeHtml(websiteUrl)}"
                style="
                  color:${BRAND.secondary};
                  font-size:13px;
                  text-decoration:none;
                "
              >
                ${escapeHtml(
                  new URL(websiteUrl).hostname
                )}
              </a>

              <p style="
                margin:16px 0 0;
                color:${BRAND.muted};
                font-size:11px;
                line-height:18px;
              ">
                Diese Nachricht wurde automatisch
                erstellt.
              </p>

              <p style="
                margin:8px 0 0;
                color:${BRAND.muted};
                font-size:11px;
              ">
                &copy; ${new Date().getFullYear()}
                Fahrschule TAYM
              </p>

            </td>

          </tr>

        </table>

      </td>

    </tr>

  </table>

</body>

</html>
  `;
}

// ======================================================
// MODÈLE EMAIL CLIENT
// ======================================================

export function buildMpuClientEmail(
  data: MpuClientEmailData
): string {
  const reference = validateReference(data.reference);

  const categories = validateMpuCategories(
    data.categories
  );

  const fullName =
    `${data.firstName} ${data.lastName}`.trim();

  const informationRows = [
    createInformationRow(
      "Antragsnummer",
      reference
    ),

    createInformationRow(
      "Führerscheinklassen",
      categories.join(", ")
    ),

    createInformationRow(
      "Eingangsdatum",
      formatDate(data.createdAt)
    ),

    createInformationRow(
      "Status",
      "Eingegangen"
    ),
  ].join("");

  const content = `

    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      style="
        margin-bottom:24px;
        background:#EDF7E9;
        border:1px solid #D5E8CD;
        border-radius:10px;
      "
    >

      <tr>

        <td style="padding:18px;">

          <p style="
            margin:0;
            color:${BRAND.secondary};
            font-weight:700;
            font-size:15px;
          ">
            &#10003; Anfrage erfolgreich eingegangen
          </p>

        </td>

      </tr>

    </table>

    <p style="margin:0 0 16px;">
      Guten Tag
      <strong>${escapeHtml(fullName)}</strong>,
    </p>

    <p style="margin:0 0 18px;">
      vielen Dank für Ihre Anfrage zur
      MPU-Vorbereitung bei Fahrschule TAYM.
      Wir haben Ihre Anfrage erhalten.
    </p>

    <p style="margin:0 0 24px;">
      Unser Team wird Ihre Anfrage prüfen
      und sich bezüglich der weiteren Schritte
      mit Ihnen in Verbindung setzen.
    </p>

    <h2 style="
      font-size:17px;
      color:${BRAND.primary};
      margin:0 0 14px;
    ">
      Zusammenfassung Ihrer Anfrage
    </h2>

    ${createInformationTable(informationRows)}

    ${createPriceBox(data.totalPrice)}

    <h2 style="
      font-size:17px;
      color:${BRAND.primary};
      margin:28px 0 12px;
    ">
      Wie geht es weiter?
    </h2>

    <p style="margin:0 0 10px;">
      1. Unser Team prüft Ihre Anfrage.
    </p>

    <p style="margin:0 0 10px;">
      2. Wir kontaktieren Sie zur Beratung.
    </p>

    <p style="margin:0 0 20px;">
      3. Die nächsten Schritte werden individuell
      mit Ihnen abgestimmt.
    </p>

    <p style="
      font-size:12px;
      line-height:20px;
      color:${BRAND.muted};
    ">
      Diese Bestätigung betrifft ausschließlich
      den Eingang Ihrer Anfrage bei Fahrschule TAYM.
      Sie stellt weder eine amtliche MPU-Bestätigung
      noch eine Zusage über das Untersuchungsergebnis
      oder die Erteilung eines Führerscheins dar.
    </p>

    ${createButton(
      "Zur Website",
      getWebsiteUrl()
    )}

    <p style="margin:28px 0 0;">
      Mit freundlichen Grüßen,<br />
      <strong>Ihr Fahrschule TAYM Team</strong>
    </p>

  `;

  return createEmailLayout({
    title: "Vielen Dank für Ihre Anfrage!",
    subtitle:
      "Bestätigung Ihrer MPU-Vorbereitungsanfrage",
    preheader:
      "Ihre Anfrage wurde erfolgreich empfangen.",
    content,
  });
}

// ======================================================
// MODÈLE EMAIL ADMINISTRATEUR
// ======================================================

export function buildMpuAdminEmail(
  data: MpuAdminEmailData
): string {
  const reference = validateReference(
    data.reference
  );

  const informationRows = [
    createInformationRow(
      "Antragsnummer",
      reference
    ),

    createInformationRow(
      "Eingangsdatum",
      formatDate(data.createdAt)
    ),

    createInformationRow(
      "Anfragetyp",
      "MPU-Vorbereitung"
    ),

    createInformationRow(
      "Status",
      "Neue Anfrage"
    ),
  ].join("");

  const content = `

    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      style="
        background:#EEF7E9;
        border:1px solid #D5E8CD;
        border-radius:10px;
        margin-bottom:24px;
      "
    >

      <tr>

        <td style="padding:18px;">

          <p style="
            color:${BRAND.secondary};
            font-weight:700;
            margin:0;
          ">
            Neue MPU-Anfrage eingegangen
          </p>

        </td>

      </tr>

    </table>

    <p style="margin:0 0 18px;">
      Guten Tag,
    </p>

    <p style="margin:0 0 24px;">
      über die Website von Fahrschule TAYM
      wurde eine neue Anfrage zur MPU-Vorbereitung
      eingereicht.
    </p>

    ${createInformationTable(informationRows)}

    <h2 style="
      font-size:17px;
      color:${BRAND.primary};
      margin:28px 0 12px;
    ">
      Nächste Schritte
    </h2>

    <p style="margin:0 0 12px;">
      Bitte prüfen Sie die Anfrage im geschützten
      Verwaltungssystem und bearbeiten Sie diese
      entsprechend dem internen Ablauf.
    </p>

    <table
      role="presentation"
      width="100%"
      cellspacing="0"
      cellpadding="0"
      style="
        background:#F5F7F5;
        border:1px solid ${BRAND.border};
        border-radius:10px;
        margin-top:20px;
      "
    >

      <tr>

        <td style="padding:18px;">

          <p style="
            margin:0 0 8px;
            font-size:14px;
            font-weight:700;
            color:${BRAND.primary};
          ">
            Datenschutz
          </p>

          <p style="
            margin:0;
            font-size:13px;
            line-height:21px;
            color:${BRAND.muted};
          ">
            Personenbezogene Angaben, Fotos,
            Unterschriften und sensible Informationen
            werden aus Sicherheitsgründen nicht
            über diese E-Mail übermittelt.
          </p>

        </td>

      </tr>

    </table>

    <p style="margin:28px 0 0;">
      Mit freundlichen Grüßen,<br />
      <strong>Fahrschule TAYM System</strong>
    </p>

  `;

  return createEmailLayout({
    title: "Neue MPU-Anfrage",
    subtitle:
      "Automatische Benachrichtigung für die Verwaltung",
    preheader:
      "Eine neue MPU-Vorbereitungsanfrage ist eingegangen.",
    content,
  });
}

// ======================================================
// VERSION TEXTE CLIENT
// ======================================================

function buildClientPlainText(
  data: MpuClientEmailData
): string {
  return [
    "FAHRSCHULE TAYM",
    "MPU-Anfrage & Vorbereitung",
    "",
    `Guten Tag ${data.firstName} ${data.lastName},`,
    "",
    "Vielen Dank für Ihre Anfrage.",
    "Wir haben Ihre MPU-Vorbereitungsanfrage erhalten.",
    "",
    `Antragsnummer: ${data.reference}`,
    `Führerscheinklassen: ${data.categories.join(", ")}`,
    `Gesamtpreis: ${formatMpuPrice(data.totalPrice)}`,
    `Eingangsdatum: ${formatDate(data.createdAt)}`,
    "Status: Eingegangen",
    "",
    "Unser Team wird Ihre Anfrage prüfen.",
    "",
    "Der Preis betrifft die Vorbereitungsleistung.",
    "Amtliche Untersuchungsgebühren sind davon zu unterscheiden.",
    "",
    "Diese Nachricht ist keine amtliche MPU-Bestätigung.",
    "",
    getWebsiteUrl(),
    "",
    "Mit freundlichen Grüßen",
    "Ihr Fahrschule TAYM Team",
  ].join("\n");
}

// ======================================================
// VERSION TEXTE ADMINISTRATEUR
// ======================================================

function buildAdminPlainText(
  data: MpuAdminEmailData
): string {
  return [
    "FAHRSCHULE TAYM",
    "Neue MPU-Anfrage",
    "",
    `Antragsnummer: ${data.reference}`,
    `Eingangsdatum: ${formatDate(data.createdAt)}`,
    "Status: Neue Anfrage",
    "",
    "Bitte prüfen Sie die Anfrage im geschützten Verwaltungssystem.",
    "",
    "Sensible Daten werden nicht per E-Mail übermittelt.",
    "",
    "Fahrschule TAYM System",
  ].join("\n");
}

// ======================================================
// ENVOI EMAIL CLIENT AVEC RESEND
// ======================================================

export async function sendMpuClientConfirmation(
  data: MpuClientEmailData
): Promise<MpuEmailResult> {
  try {
    const reference = validateReference(
      data.reference
    );

    const recipient = data.email.trim();

    if (!isValidEmail(recipient)) {
      throw new Error("Invalid recipient email.");
    }

    const resend = getResend();

    const result = await resend.emails.send(
      {
        from: getSender(),
        to: [recipient],

        subject:
          `Bestätigung Ihrer MPU-Anfrage – ${reference}`,

        html: buildMpuClientEmail(data),

        text: buildClientPlainText(data),

        tags: [
          {
            name: "type",
            value: "mpu_client_confirmation",
          },
        ],
      },
      {
        idempotencyKey:
          `mpu-client/${reference}`,
      }
    );

    if (result.error || !result.data?.id) {
      console.error(
        "[MPU_EMAIL] Client email rejected."
      );

      return {
        success: false,
        messageId: null,
      };
    }

    return {
      success: true,
      messageId: result.data.id,
    };

  } catch {
    console.error(
      "[MPU_EMAIL] Client confirmation failed."
    );

    return {
      success: false,
      messageId: null,
    };
  }
}

// ======================================================
// ENVOI EMAIL ADMINISTRATEUR AVEC RESEND
// ======================================================

export async function sendMpuAdminNotification(
  data: MpuAdminEmailData
): Promise<MpuEmailResult> {
  try {
    const reference = validateReference(
      data.reference
    );

    const resend = getResend();

    const result = await resend.emails.send(
      {
        from: getSender(),

        to: [getAdminEmail()],

        subject:
          `Neue MPU-Anfrage – ${reference}`,

        html: buildMpuAdminEmail(data),

        text: buildAdminPlainText(data),

        tags: [
          {
            name: "type",
            value: "mpu_admin_notification",
          },
        ],
      },
      {
        idempotencyKey:
          `mpu-admin/${reference}`,
      }
    );

    if (result.error || !result.data?.id) {
      console.error(
        "[MPU_EMAIL] Admin email rejected."
      );

      return {
        success: false,
        messageId: null,
      };
    }

    return {
      success: true,
      messageId: result.data.id,
    };

  } catch {
    console.error(
      "[MPU_EMAIL] Admin notification failed."
    );

    return {
      success: false,
      messageId: null,
    };
  }
}

// ======================================================
// ENVOI SIMULTANÉ DES DEUX NOTIFICATIONS
// ======================================================

export interface MpuNotificationResult {
  clientEmailSent: boolean;
  adminEmailSent: boolean;

  clientMessageId: string | null;
  adminMessageId: string | null;
}

export async function sendMpuNotifications(
  clientData: MpuClientEmailData,
  adminData: MpuAdminEmailData
): Promise<MpuNotificationResult> {
  const [clientResult, adminResult] =
    await Promise.all([
      sendMpuClientConfirmation(clientData),
      sendMpuAdminNotification(adminData),
    ]);

  return {
    clientEmailSent: clientResult.success,

    adminEmailSent: adminResult.success,

    clientMessageId: clientResult.messageId,

    adminMessageId: adminResult.messageId,
  };
}
