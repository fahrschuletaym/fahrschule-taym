
"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type {
  ChangeEvent,
  FormEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

import Image from "next/image";
import Link from "next/link";

import {
  MPU_CATEGORIES,
  MPU_CATEGORY_OPTIONS,
  calculateMpuPrice,
  toggleMpuCategory,
  formatMpuPrice,
} from "@/lib/mpu/pricing";

import type {
  MpuCategory,
} from "@/lib/mpu/pricing";
import { isValidBirthDate, isValidBirthPlace, normalizeBirthPlace } from "@/lib/mpu/birth-details";

// ======================================================
// FAHRSCHULE TAYM
// MPU-ANFRAGE & VORBEREITUNG
// ======================================================

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

const ALLOWED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const SIGNATURE_WIDTH = 1000;
const SIGNATURE_HEIGHT = 300;

// ======================================================
// MOTIFS MPU
// ======================================================

const MPU_REASONS = [
  {
    value: "ALCOHOL",
    label: "Alkohol",
  },
  {
    value: "DRUGS",
    label: "Drogen",
  },
  {
    value: "POINTS",
    label: "Zu viele Punkte",
  },
  {
    value: "TRAFFIC_VIOLATIONS",
    label: "Schwere oder wiederholte Verkehrsverstöße",
  },
  {
    value: "DRIVING_BEHAVIOR",
    label: "Auffälliges Fahrverhalten",
  },
  {
    value: "MEDICAL_PSYCHOLOGICAL",
    label: "Medizinische oder psychische Gründe",
  },
  {
    value: "OTHER",
    label: "Sonstiger Grund",
  },
] as const;

type MpuReason =
  (typeof MPU_REASONS)[number]["value"];

// ======================================================
// TYPES
// ======================================================

interface PersonalInformation {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  birthDate: string;
  birthPlace: string;
}

interface ApiResponse {
  success?: boolean;
  message?: string;
  reference?: string;
  totalPrice?: number;
  clientEmailSent?: boolean;

  data?: {
    reference?: string;
    totalPrice?: number;
    clientEmailSent?: boolean;
  };
}

interface SuccessInformation {
  reference: string;
  totalPrice: number;
  clientEmailSent: boolean;
}

type IconName =
  | "shield"
  | "user"
  | "car"
  | "alert"
  | "upload"
  | "signature"
  | "trash"
  | "check"
  | "send"
  | "mail"
  | "lock"
  | "info"
  | "close"
  | "image"
  | "arrow";

// ======================================================
// ICÔNES SVG
// AUCUNE DÉPENDANCE SUPPLÉMENTAIRE
// ======================================================

function Icon({
  name,
  size = 22,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const paths: Record<IconName, React.ReactNode> = {
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),

    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 22v-3a8 8 0 0 1 16 0v3" />
      </>
    ),

    car: (
      <>
        <path d="m5 11 2-6h10l2 6" />
        <rect x="3" y="11" width="18" height="8" rx="2" />
        <path d="M5 19v2M19 19v2M7 15h1M16 15h1" />
      </>
    ),

    alert: (
      <>
        <path d="M10.3 3.9 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),

    upload: (
      <>
        <path d="M12 16V3m-5 5 5-5 5 5" />
        <path d="M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
      </>
    ),

    signature: (
      <>
        <path d="m13 7 4 4M4 20l4-1 12-12-4-4L4 15z" />
        <path d="M12 21h9" />
      </>
    ),

    trash: (
      <>
        <path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
      </>
    ),

    check: <path d="m5 12 4 4L19 6" />,

    send: (
      <>
        <path d="m22 2-7 20-4-9-9-4 20-7z" />
        <path d="M22 2 11 13" />
      </>
    ),

    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),

    lock: (
      <>
        <rect x="5" y="10" width="14" height="12" rx="2" />
        <path d="M8 10V6a4 4 0 0 1 8 0v4M12 15v3" />
      </>
    ),

    info: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 11v6M12 7h.01" />
      </>
    ),

    close: <path d="m6 6 12 12M18 6 6 18" />,

    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8" cy="8" r="2" />
        <path d="m3 17 5-5 4 4 4-5 5 6" />
      </>
    ),

    arrow: <path d="M5 12h14m-7-7 7 7-7 7" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

// ======================================================
// TITRE DE SECTION
// ======================================================

function SectionTitle({
  icon,
  title,
  description,
}: {
  icon: IconName;
  title: string;
  description?: string;
}) {
  return (
    <div className="mpu-section-heading">
      <div className="mpu-section-icon">
        <Icon name={icon} size={22} />
      </div>

      <div>
        <h2>{title}</h2>

        {description && (
          <p>{description}</p>
        )}
      </div>
    </div>
  );
}

// ======================================================
// PAGE PRINCIPALE
// ======================================================

export default function MpuRequestPage() {
  // ----------------------------------------------------
  // INFORMATIONS PERSONNELLES
  // ----------------------------------------------------

  const [personal, setPersonal] =
    useState<PersonalInformation>({
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      birthDate: "",
      birthPlace: "",
    });

  // ----------------------------------------------------
  // CATÉGORIES ET MOTIFS
  // ----------------------------------------------------

  const [categories, setCategories] =
    useState<MpuCategory[]>([]);

  const [reasons, setReasons] =
    useState<MpuReason[]>([]);

  const [otherReason, setOtherReason] =
    useState("");

  // ----------------------------------------------------
  // PHOTO
  // ----------------------------------------------------

  const [photo, setPhoto] =
    useState<File | null>(null);

  const [photoPreview, setPhotoPreview] =
    useState<string | null>(null);

  const photoInputRef =
    useRef<HTMLInputElement>(null);

  // ----------------------------------------------------
  // SIGNATURE
  // ----------------------------------------------------

  const canvasRef =
    useRef<HTMLCanvasElement>(null);

  const activePointerRef =
    useRef<number | null>(null);

  const signatureInkRef = useRef(false);

  const [hasSignature, setHasSignature] =
    useState(false);

  // ----------------------------------------------------
  // CONSENTEMENT ET ANTI-SPAM
  // ----------------------------------------------------

  const [privacyAccepted, setPrivacyAccepted] =
    useState(false);

  const [website, setWebsite] =
    useState("");

  // ----------------------------------------------------
  // ÉTATS DE SOUMISSION
  // ----------------------------------------------------

  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const submittingRef = useRef(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState<SuccessInformation | null>(null);

  const errorRef =
    useRef<HTMLDivElement>(null);

  const successRef =
    useRef<HTMLDivElement>(null);

  // ----------------------------------------------------
  // CALCUL AUTOMATIQUE DU PRIX
  // ----------------------------------------------------

  const pricing = useMemo(
    () => calculateMpuPrice(categories),
    [categories]
  );

  // ----------------------------------------------------
  // CONFIGURATION DU CANVAS
  // ----------------------------------------------------

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    context.lineWidth = 3.5;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#173A81";
  }, [success]);

  // ----------------------------------------------------
  // PRÉVISUALISATION DE LA PHOTO
  // ----------------------------------------------------

  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  // ----------------------------------------------------
  // AFFICHAGE DES ERREURS
  // ----------------------------------------------------

  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.focus();
      errorRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [error]);

  // ----------------------------------------------------
  // AFFICHAGE DE LA CONFIRMATION
  // ----------------------------------------------------

  useEffect(() => {
    if (success && successRef.current) {
      successRef.current.focus();
      successRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [success]);

  // ====================================================
  // INFORMATIONS PERSONNELLES
  // ====================================================

  function updatePersonal(
    field: keyof PersonalInformation,
    value: string
  ) {
    setPersonal((previous) => ({
      ...previous,
      [field]: value,
    }));

    setError("");
  }

  // ====================================================
  // GESTION DES CATÉGORIES
  // ====================================================

  function handleCategory(
    category: MpuCategory
  ) {
    setCategories((previous) =>
      toggleMpuCategory(previous, category)
    );

    setError("");
  }

  function handleSelectAll() {
    setCategories((previous) =>
      previous.length === MPU_CATEGORIES.length
        ? []
        : [...MPU_CATEGORIES]
    );

    setError("");
  }

  // ====================================================
  // GESTION DES MOTIFS
  // ====================================================

  function handleReason(reason: MpuReason) {
    setReasons((previous) =>
      previous.includes(reason)
        ? previous.filter((item) => item !== reason)
        : [...previous, reason]
    );

    setError("");
  }

  // ====================================================
  // GESTION DE LA PHOTO
  // ====================================================

  function handlePhoto(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setError(
        "Bitte wählen Sie ein Bild im JPG-, PNG- oder WEBP-Format."
      );

      event.target.value = "";
      return;
    }

    if (file.size === 0) {
      setError("Die ausgewählte Datei ist leer.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_SIZE) {
      setError(
        "Das Passfoto darf maximal 5 MB groß sein."
      );

      event.target.value = "";
      return;
    }

    setPhotoPreview(URL.createObjectURL(file));
    setPhoto(file);
    setError("");

    event.target.value = "";
  }

  function removePhoto() {
    setPhoto(null);
    setPhotoPreview(null);

    if (photoInputRef.current) {
      photoInputRef.current.value = "";
    }
  }

  // ====================================================
  // COORDONNÉES DE LA SIGNATURE
  // ====================================================

  function getCanvasPosition(
    event: ReactPointerEvent<HTMLCanvasElement>
  ) {
    const canvas = event.currentTarget;

    const rect =
      canvas.getBoundingClientRect();

    return {
      x:
        (event.clientX - rect.left) *
        (canvas.width / rect.width),

      y:
        (event.clientY - rect.top) *
        (canvas.height / rect.height),
    };
  }

  // ====================================================
  // COMMENCER À SIGNER
  // ====================================================

  function startSignature(
    event: ReactPointerEvent<HTMLCanvasElement>
  ) {
    if (isSubmitting) return;

    if (activePointerRef.current !== null) {
      return;
    }

    if (
      event.pointerType === "mouse" &&
      event.button !== 0
    ) {
      return;
    }

    event.preventDefault();

    const canvas = event.currentTarget;

    const context = canvas.getContext("2d");

    if (!context) return;

    const position =
      getCanvasPosition(event);

    canvas.setPointerCapture(event.pointerId);

    activePointerRef.current = event.pointerId;

    context.beginPath();
    context.moveTo(position.x, position.y);
  }

  // ====================================================
  // DESSINER LA SIGNATURE
  // ====================================================

  function drawSignature(
    event: ReactPointerEvent<HTMLCanvasElement>
  ) {
    if (
      activePointerRef.current !== event.pointerId
    ) {
      return;
    }

    event.preventDefault();

    const context =
      event.currentTarget.getContext("2d");

    if (!context) return;

    const position =
      getCanvasPosition(event);

    context.lineTo(position.x, position.y);
    context.stroke();

    if (!signatureInkRef.current) {
      signatureInkRef.current = true;
      setHasSignature(true);
    }
  }

  // ====================================================
  // TERMINER LA SIGNATURE
  // ====================================================

  function finishSignature(
    event: ReactPointerEvent<HTMLCanvasElement>
  ) {
    if (
      activePointerRef.current !== event.pointerId
    ) {
      return;
    }

    activePointerRef.current = null;

    const canvas = event.currentTarget;

    const context = canvas.getContext("2d");

    context?.closePath();

    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  }

  // ====================================================
  // EFFACER LA SIGNATURE
  // ====================================================

  function clearSignature() {
    const canvas = canvasRef.current;

    if (!canvas) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    context.clearRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    context.beginPath();

    signatureInkRef.current = false;
    activePointerRef.current = null;

    setHasSignature(false);
  }

  // ====================================================
  // CONVERTIR LA SIGNATURE EN PNG
  // ====================================================

  function getSignatureFile(): Promise<File> {
    return new Promise((resolve, reject) => {
      const canvas = canvasRef.current;

      if (!canvas || !signatureInkRef.current) {
        reject(
          new Error(
            "Bitte leisten Sie Ihre Unterschrift."
          )
        );

        return;
      }

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(
              new Error(
                "Die Unterschrift konnte nicht gespeichert werden."
              )
            );

            return;
          }

          if (blob.size > 512 * 1024) {
            reject(
              new Error(
                "Die Unterschrift ist zu groß."
              )
            );

            return;
          }

          resolve(
            new File(
              [blob],
              "signature.png",
              {
                type: "image/png",
              }
            )
          );
        },
        "image/png"
      );
    });
  }

  // ====================================================
  // VALIDATION DU FORMULAIRE
  // ====================================================

  function validateForm(): string | null {
    const firstName = personal.firstName.trim();
    const lastName = personal.lastName.trim();

    if (
      firstName.length < 2 ||
      firstName.length > 100
    ) {
      return "Bitte geben Sie Ihren Vornamen ein.";
    }

    if (
      lastName.length < 2 ||
      lastName.length > 100
    ) {
      return "Bitte geben Sie Ihren Nachnamen ein.";
    }

    const namePattern =
      /^[\p{L}\p{M}\s.'’\-]+$/u;

    if (
      !namePattern.test(firstName) ||
      !namePattern.test(lastName)
    ) {
      return "Bitte überprüfen Sie Ihren Namen.";
    }

    if (
      personal.email.trim().length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        personal.email.trim()
      )
    ) {
      return "Bitte geben Sie eine gültige E-Mail-Adresse ein.";
    }

    const phone =
      personal.phone.replace(/[\s().-]/g, "");

    if (!/^\+?[0-9]{7,15}$/.test(phone)) {
      return "Bitte geben Sie eine gültige Telefonnummer ein.";
    }

    if (!isValidBirthDate(personal.birthDate)) {
      return "Bitte geben Sie ein gültiges Geburtsdatum ein.";
    }
    if (!isValidBirthPlace(normalizeBirthPlace(personal.birthPlace))) {
      return "Bitte überprüfen Sie Ihren Geburtsort.";
    }

    if (categories.length === 0) {
      return "Bitte wählen Sie mindestens eine Führerscheinklasse aus.";
    }

    if (reasons.length === 0) {
      return "Bitte wählen Sie mindestens einen MPU-Grund aus.";
    }

    if (
      reasons.includes("OTHER") &&
      otherReason.trim().length < 3
    ) {
      return "Bitte beschreiben Sie den sonstigen MPU-Grund.";
    }

    if (otherReason.length > 1000) {
      return "Ihre Beschreibung ist zu lang.";
    }

    if (!photo) {
      return "Bitte laden Sie Ihr Passfoto hoch.";
    }

    if (!signatureInkRef.current) {
      return "Bitte leisten Sie Ihre Unterschrift.";
    }

    if (!privacyAccepted) {
      return "Bitte bestätigen Sie die Datenschutzhinweise.";
    }

    return null;
  }

  // ====================================================
  // ENVOI DU FORMULAIRE
  // ====================================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (submittingRef.current) return;

    setError("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    if (!photo) return;

    submittingRef.current = true;
    setIsSubmitting(true);

    let timeoutId:
      | ReturnType<typeof setTimeout>
      | undefined;

    try {
      const signatureFile =
        await getSignatureFile();

      const formData = new FormData();

      formData.append(
        "firstName",
        personal.firstName.trim()
      );

      formData.append(
        "lastName",
        personal.lastName.trim()
      );

      formData.append(
        "email",
        personal.email.trim().toLowerCase()
      );

      formData.append(
        "phone",
        personal.phone.trim()
      );

      formData.append("birthDate", personal.birthDate);
      formData.append("birthPlace", normalizeBirthPlace(personal.birthPlace));

      formData.append(
        "categories",
        JSON.stringify(categories)
      );

      formData.append(
        "reasons",
        JSON.stringify(reasons)
      );

      formData.append(
        "otherReason",
        reasons.includes("OTHER")
          ? otherReason.trim()
          : ""
      );

      formData.append(
        "photo",
        photo
      );

      formData.append(
        "signature",
        signatureFile
      );

      formData.append(
        "privacyAccepted",
        String(privacyAccepted)
      );

      formData.append(
        "website",
        website
      );

      const controller =
        new AbortController();

      timeoutId = setTimeout(() => {
        controller.abort();
      }, 45000);

      const response = await fetch(
        "/api/mpu/request",
        {
          method: "POST",
          body: formData,
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        }
      );

      let result: ApiResponse;

      try {
        result = await response.json();
      } catch {
        throw new Error(
          "Der Server konnte Ihre Anfrage nicht bestätigen."
        );
      }

      if (
        !response.ok ||
        result.success !== true
      ) {
        throw new Error(
          result.message ||
            "Ihre Anfrage konnte nicht übermittelt werden."
        );
      }

      const reference =
        result.data?.reference ??
        result.reference;

      const totalPrice =
        result.data?.totalPrice ??
        result.totalPrice;

      if (
        typeof reference !== "string" ||
        !reference.trim() ||
        typeof totalPrice !== "number" ||
        !Number.isFinite(totalPrice) ||
        totalPrice < 0
      ) {
        throw new Error(
          "Die Serverbestätigung ist unvollständig. Bitte kontaktieren Sie uns, bevor Sie die Anfrage erneut senden."
        );
      }

      setSuccess({
        reference,

        totalPrice,

        clientEmailSent:
          result.data?.clientEmailSent ??
          result.clientEmailSent ??
          false,
      });

      setPhoto(null);
      setPhotoPreview(null);

      signatureInkRef.current = false;

      setHasSignature(false);

    } catch (submissionError: unknown) {
      if (
        submissionError instanceof Error &&
        submissionError.name === "AbortError"
      ) {
        setError(
          "Die Anfrage konnte nicht rechtzeitig bestätigt werden. Bitte kontaktieren Sie uns, bevor Sie sie erneut senden."
        );
      } else {
        setError(
          submissionError instanceof Error
            ? submissionError.message
            : "Ein technischer Fehler ist aufgetreten."
        );
      }

    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }

      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  // ====================================================
  // NOUVELLE DEMANDE
  // ====================================================

  function resetForm() {
    setPersonal({
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      birthDate: "",
      birthPlace: "",
    });

    setCategories([]);
    setReasons([]);
    setOtherReason("");

    setPhoto(null);
    setPhotoPreview(null);

    setPrivacyAccepted(false);
    setWebsite("");

    signatureInkRef.current = false;
    activePointerRef.current = null;

    setHasSignature(false);

    setError("");
    setSuccess(null);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  // ====================================================
  // INTERFACE
  // ====================================================

  return (
    <main className="mpu-page" lang="de">

      {/* ============================================= */}
      {/* BANNIÈRE PRINCIPALE                           */}
      {/* ============================================= */}

      <section className="mpu-hero">
        <div className="mpu-container mpu-hero-inner">

          <div className="mpu-hero-badge">
            <Icon name="shield" size={17} />
            MPU-Vorbereitung in Deutschland
          </div>

          <h1>
            MPU-Anfrage
            <span> &amp; Vorbereitung</span>
          </h1>

          <p className="mpu-hero-description">
            Professionelle Beratung und individuelle
            Vorbereitung auf Ihre medizinisch-psychologische
            Untersuchung.
          </p>

          <div className="mpu-hero-features">

            <span>
              <Icon name="check" size={18} />
              Individuelle Beratung
            </span>

            <span>
              <Icon name="check" size={18} />
              Online-Anfrage
            </span>

            <span>
              <Icon name="check" size={18} />
              Ohne Registrierung
            </span>

          </div>

        </div>
      </section>

      {/* ============================================= */}
      {/* ORGANISMES D'EXAMEN                           */}
      {/* ============================================= */}

      <div className="mpu-container">

        <section
          className="mpu-organizations"
          aria-label="Untersuchungsstellen"
        >

          <p>
            Bekannte MPU-Untersuchungsstellen
          </p>

          <div className="mpu-organization-logos">

            <div className="mpu-organization-logo">
              <Image
                src="/partners/tuv-sud.png"
                alt="TÜV SÜD"
                width={140}
                height={80}
                style={{
                  objectFit: "contain",
                }}
              />
            </div>

            <div
              className="mpu-logo-divider"
              aria-hidden="true"
            />

            <div className="mpu-organization-logo">
              <Image
                src="/partners/dekra.png"
                alt="DEKRA"
                width={160}
                height={70}
                style={{
                  objectFit: "contain",
                }}
              />
            </div>

          </div>

          <small>
            Die MPU wird von anerkannten
            Begutachtungsstellen durchgeführt.
            Diese Anfrage betrifft unsere
            Vorbereitungsleistung.
          </small>

        </section>

      </div>

      {/* ============================================= */}
      {/* CONTENU PRINCIPAL                            */}
      {/* ============================================= */}

      <div className="mpu-container mpu-content">

        {success ? (

          /* ========================================= */
          /* CONFIRMATION DE LA DEMANDE                */
          /* ========================================= */

          <div
            ref={successRef}
            tabIndex={-1}
            className="mpu-success-card"
            role="status"
          >

            <div className="mpu-success-icon">
              <Icon name="check" size={42} />
            </div>

            <span className="mpu-success-label">
              Anfrage eingegangen
            </span>

            <h2>
              Vielen Dank für Ihre MPU-Anfrage!
            </h2>

            <p>
              Ihre Anfrage zur MPU-Vorbereitung wurde
              erfolgreich entgegengenommen.
              Unser Team wird Ihre Angaben prüfen.
            </p>

            <div className="mpu-success-summary">

              <div>
                <span>Antragsnummer</span>
                <strong>
                  {success.reference}
                </strong>
              </div>

              <div>
                <span>Führerscheinklassen</span>
                <strong>
                  {categories.join(", ")}
                </strong>
              </div>

              <div>
                <span>Gesamtpreis</span>
                <strong className="mpu-green-text">
                  {formatMpuPrice(
                    success.totalPrice
                  )}
                </strong>
              </div>

              <div>
                <span>Status</span>
                <strong className="mpu-green-text">
                  Eingegangen
                </strong>
              </div>

            </div>

            <div className="mpu-email-notice">

              <Icon name="mail" size={25} />

              <div>

                <strong>
                  E-Mail-Bestätigung
                </strong>

                <p>
                  {success.clientEmailSent
                    ? `Eine Bestätigung wurde zum Versand an ${personal.email} übergeben.`
                    : "Ihre Anfrage wurde gespeichert. Der E-Mail-Versand konnte noch nicht bestätigt werden."}
                </p>

              </div>

            </div>

            <p className="mpu-small-print">
              Diese Bestätigung ist keine amtliche
              MPU-Bescheinigung und keine Zusage
              über das Untersuchungsergebnis.
            </p>

            <div className="mpu-success-actions">

              <Link
                href="/"
                className="mpu-primary-button"
              >
                Zur Startseite
                <Icon name="arrow" size={19} />
              </Link>

              <button
                type="button"
                className="mpu-secondary-button"
                onClick={resetForm}
              >
                Neue Anfrage
              </button>

            </div>

          </div>

        ) : (

          /* ========================================= */
          /* FORMULAIRE MPU                            */
          /* ========================================= */

          <section className="mpu-form-card">

            <div className="mpu-form-introduction">

              <h2>MPU-Anfrage</h2>

              <span className="mpu-required-note">
                * Pflichtfelder
              </span>

            </div>

            {error && (
              <div
                ref={errorRef}
                tabIndex={-1}
                className="mpu-error-message"
                role="alert"
              >

                <Icon name="alert" size={23} />

                <span>{error}</span>

                <button
                  type="button"
                  onClick={() => setError("")}
                  aria-label="Fehlermeldung schließen"
                >
                  <Icon name="close" size={19} />
                </button>

              </div>
            )}

            <form
              onSubmit={handleSubmit}
              noValidate
              aria-busy={isSubmitting}
            >

              <fieldset
                disabled={isSubmitting}
                className="mpu-main-fieldset"
              >

                {/* ================================= */}
                {/* CHAMP ANTI-SPAM                   */}
                {/* ================================= */}

                <div
                  className="mpu-honeypot"
                  aria-hidden="true"
                >
                  <label htmlFor="mpu-website">
                    Website
                  </label>

                  <input
                    id="mpu-website"
                    type="text"
                    name="website"
                    value={website}
                    tabIndex={-1}
                    autoComplete="off"
                    onChange={(event) =>
                      setWebsite(event.target.value)
                    }
                  />
                </div>

                {/* ================================= */}
                {/* INFORMATIONS PERSONNELLES         */}
                {/* ================================= */}

                <section className="mpu-section">

                  <SectionTitle
                    icon="user"
                    title="Persönliche Angaben"
                    description="Bitte geben Sie Ihre Kontaktdaten ein."
                  />

                  <div className="mpu-fields-grid">

                    <div className="mpu-field">

                      <label htmlFor="mpu-first-name">
                        Vorname *
                      </label>

                      <input
                        id="mpu-first-name"
                        name="firstName"
                        type="text"
                        autoComplete="given-name"
                        placeholder="Ihr Vorname"
                        maxLength={100}
                        required
                        value={personal.firstName}
                        onChange={(event) =>
                          updatePersonal(
                            "firstName",
                            event.target.value
                          )
                        }
                      />

                    </div>

                    <div className="mpu-field">

                      <label htmlFor="mpu-last-name">
                        Nachname *
                      </label>

                      <input
                        id="mpu-last-name"
                        name="lastName"
                        type="text"
                        autoComplete="family-name"
                        placeholder="Ihr Nachname"
                        maxLength={100}
                        required
                        value={personal.lastName}
                        onChange={(event) =>
                          updatePersonal(
                            "lastName",
                            event.target.value
                          )
                        }
                      />

                    </div>

                    <div className="mpu-field">

                      <label htmlFor="mpu-birth-date">Geburtsdatum</label>
                      <input id="mpu-birth-date" name="birthDate" type="date" autoComplete="bday" value={personal.birthDate} onChange={(event) => updatePersonal("birthDate", event.target.value)} />

                    </div>

                    <div className="mpu-field">

                      <label htmlFor="mpu-birth-place">Geburtsort</label>
                      <input id="mpu-birth-place" name="birthPlace" type="text" autoComplete="off" placeholder="Ihr Geburtsort" maxLength={100} value={personal.birthPlace} onChange={(event) => updatePersonal("birthPlace", event.target.value)} />

                    </div>

                    <div className="mpu-field">

                      <label htmlFor="mpu-email">
                        E-Mail-Adresse *
                      </label>

                      <input
                        id="mpu-email"
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="beispiel@email.de"
                        maxLength={254}
                        required
                        value={personal.email}
                        onChange={(event) =>
                          updatePersonal(
                            "email",
                            event.target.value
                          )
                        }
                      />

                    </div>

                    <div className="mpu-field">

                      <label htmlFor="mpu-phone">
                        Telefonnummer *
                      </label>

                      <input
                        id="mpu-phone"
                        name="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="+49 170 1234567"
                        maxLength={30}
                        required
                        value={personal.phone}
                        onChange={(event) =>
                          updatePersonal(
                            "phone",
                            event.target.value
                          )
                        }
                      />

                    </div>

                  </div>

                </section>

                {/* ================================= */}
                {/* CATÉGORIES ET MOTIFS              */}
                {/* ================================= */}

                <div className="mpu-selection-grid">

                  {/* CATÉGORIES */}

                  <section className="mpu-section">

                    <SectionTitle
                      icon="car"
                      title="Führerscheinklassen *"
                      description="Wählen Sie die zutreffenden Klassen."
                    />

                    <div className="mpu-selection-toolbar">

                      <span>
                        {categories.length} von{" "}
                        {MPU_CATEGORIES.length} ausgewählt
                      </span>

                      <button
                        type="button"
                        onClick={handleSelectAll}
                        className="mpu-text-button"
                      >
                        {categories.length ===
                        MPU_CATEGORIES.length
                          ? "Auswahl aufheben"
                          : "Alle auswählen"}
                      </button>

                    </div>

                    <div className="mpu-category-grid">

                      {MPU_CATEGORY_OPTIONS.map(
                        (category) => {

                          const selected =
                            categories.includes(
                              category.code
                            );

                          return (
                            <label
                              key={category.code}
                              className={
                                `mpu-category-option ${
                                  selected
                                    ? "mpu-category-selected"
                                    : ""
                                }`
                              }
                              title={
                                category.description
                              }
                            >

                              <input
                                type="checkbox"
                                name="categories"
                                value={category.code}
                                checked={selected}
                                onChange={() =>
                                  handleCategory(
                                    category.code
                                  )
                                }
                              />

                              <span>
                                {category.code}
                              </span>

                            </label>
                          );
                        }
                      )}

                    </div>

                  </section>

                  {/* MOTIFS */}

                  <section className="mpu-section">

                    <SectionTitle
                      icon="alert"
                      title="Grund der MPU-Anforderung *"
                    />

                    <div className="mpu-reasons-list">

                      {MPU_REASONS.map((reason) => {

                        const selected =
                          reasons.includes(
                            reason.value
                          );

                        return (
                          <label
                            key={reason.value}
                            className={
                              `mpu-reason-option ${
                                selected
                                  ? "mpu-reason-selected"
                                  : ""
                              }`
                            }
                          >

                            <input
                              type="checkbox"
                              name="reasons"
                              value={reason.value}
                              checked={selected}
                              onChange={() =>
                                handleReason(
                                  reason.value
                                )
                              }
                            />

                            <span>
                              {reason.label}
                            </span>

                          </label>
                        );
                      })}

                    </div>

                    {reasons.includes("OTHER") && (

                      <div className="mpu-field mpu-other-reason">

                        <label htmlFor="mpu-other-reason">
                          Sonstiger Grund *
                        </label>

                        <textarea
                          id="mpu-other-reason"
                          name="otherReason"
                          rows={4}
                          maxLength={1000}
                          placeholder="Bitte beschreiben Sie Ihren MPU-Grund."
                          value={otherReason}
                          required
                          onChange={(event) =>
                            setOtherReason(
                              event.target.value
                            )
                          }
                        />

                        <small>
                          {otherReason.length}/1000
                        </small>

                      </div>

                    )}

                  </section>

                </div>

                {/* ================================= */}
                {/* PHOTO ET SIGNATURE                */}
                {/* ================================= */}

                <div className="mpu-documents-grid">

                  {/* PHOTO */}

                  <section className="mpu-section">

                    <SectionTitle
                      icon="image"
                      title="Passfoto (biometrisch) *"
                      description="Laden Sie ein aktuelles Passfoto hoch."
                    />

                    <input
                      ref={photoInputRef}
                      id="mpu-photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="mpu-hidden-file"
                      onChange={handlePhoto}
                    />

                    {photo && photoPreview ? (

                      <div className="mpu-photo-preview">

                        <div className="mpu-photo-frame">

                          {/* Aperçu local uniquement */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photoPreview}
                            alt="Vorschau Ihres Passfotos"
                          />

                        </div>

                        <div className="mpu-photo-information">

                          <span className="mpu-file-success">
                            <Icon name="check" size={17} />
                            Foto ausgewählt
                          </span>

                          <strong>{photo.name}</strong>

                          <small>
                            {(photo.size / 1024).toFixed(0)} KB
                          </small>

                          <div className="mpu-photo-actions">

                            <button
                              type="button"
                              className="mpu-text-button"
                              onClick={() =>
                                photoInputRef.current?.click()
                              }
                            >
                              Ändern
                            </button>

                            <button
                              type="button"
                              className="mpu-remove-button"
                              onClick={removePhoto}
                            >
                              <Icon
                                name="trash"
                                size={16}
                              />

                              Entfernen
                            </button>

                          </div>

                        </div>

                      </div>

                    ) : (

                      <button
                        type="button"
                        className="mpu-upload-area"
                        onClick={() =>
                          photoInputRef.current?.click()
                        }
                      >

                        <div className="mpu-upload-icon">
                          <Icon name="upload" size={30} />
                        </div>

                        <strong>
                          Passfoto hochladen
                        </strong>

                        <span>
                          Datei auswählen
                        </span>

                        <small>
                          JPG, PNG, WEBP – max. 5 MB
                        </small>

                      </button>

                    )}

                    <p className="mpu-document-hint">
                      <Icon name="lock" size={16} />
                      Ihre Dokumente sind nicht öffentlich.
                    </p>

                  </section>

                  {/* SIGNATURE */}

                  <section className="mpu-section">

                    <SectionTitle
                      icon="signature"
                      title="Unterschrift *"
                      description="Bestätigen Sie Ihre Angaben mit Ihrer Unterschrift."
                    />

                    <div className="mpu-signature-box">

                      {!hasSignature && (
                        <div className="mpu-signature-placeholder">
                          Hier unterschreiben
                        </div>
                      )}

                      <canvas
                        ref={canvasRef}
                        width={SIGNATURE_WIDTH}
                        height={SIGNATURE_HEIGHT}
                        className="mpu-signature-canvas"
                        aria-label="Feld für Ihre handschriftliche Unterschrift"
                        onPointerDown={startSignature}
                        onPointerMove={drawSignature}
                        onPointerUp={finishSignature}
                        onPointerCancel={finishSignature}
                        onLostPointerCapture={
                          finishSignature
                        }
                      />

                      <div className="mpu-signature-line" />

                    </div>

                    <div className="mpu-signature-toolbar">

                      <span>
                        {hasSignature
                          ? "Unterschrift erfasst"
                          : "Mit Finger oder Maus unterschreiben"}
                      </span>

                      <button
                        type="button"
                        className="mpu-remove-button"
                        onClick={clearSignature}
                        disabled={!hasSignature}
                      >
                        <Icon name="trash" size={16} />
                        Löschen
                      </button>

                    </div>

                  </section>

                </div>

                {/* ================================= */}
                {/* CALCUL DU PRIX                    */}
                {/* ================================= */}

                {categories.length > 0 && (
                <section className="mpu-price-section">

                  <div className="mpu-price-top">

                    <div>

                      <h2>Preisübersicht</h2>

                      <p>
                        MPU-Vorbereitung und Begleitung
                      </p>

                    </div>

                    <div className="mpu-price-class-count">
                      {categories.length} Klassen
                    </div>

                  </div>

                  <div className="mpu-price-details">

                    <div className="mpu-price-row">

                      <span>Grundpreis</span>

                      <strong>
                        {pricing.formattedBasePrice}
                      </strong>

                    </div>

                    <div className="mpu-price-row">

                      <span>
                        Ausgewählte Führerscheinklassen
                      </span>

                      <strong>
                        {pricing.formattedCategoriesPrice}
                      </strong>

                    </div>

                    {pricing.discount > 0 && (
                      <div className="mpu-price-row">

                        <span>Preisnachlass</span>

                        <strong>
                          − {formatMpuPrice(
                            pricing.discount
                          )}
                        </strong>

                      </div>
                    )}

                  </div>

                  {categories.length > 0 && (
                    <div className="mpu-selected-summary">

                      {pricing.categories.map(
                        (category) => (
                          <span key={category}>
                            {category}
                          </span>
                        )
                      )}

                    </div>
                  )}

                  <div
                    className="mpu-price-total"
                    aria-live="polite"
                    aria-atomic="true"
                  >

                    <div>

                      <strong>Gesamtpreis</strong>

                      <small>
                        Unverbindliche Anfrage
                      </small>

                    </div>

                    <div className="mpu-total-amount">

                      {pricing.formattedTotal}

                    </div>

                  </div>

                </section>
                )}

                {/* ================================= */}
                {/* CONSENTEMENT                      */}
                {/* ================================= */}

                <div className="mpu-consent-section">

                  <label className="mpu-consent-label">

                    <input
                      type="checkbox"
                      name="privacyAccepted"
                      checked={privacyAccepted}
                      required
                      onChange={(event) =>
                        setPrivacyAccepted(
                          event.target.checked
                        )
                      }
                    />

                    <span>
                      Ich bestätige, dass meine Angaben
                      richtig sind, und willige ausdrücklich
                      in die Verarbeitung meiner angegebenen
                      personenbezogenen Daten einschließlich
                      gegebenenfalls enthaltener Gesundheitsdaten,
                      meines Fotos und meiner Unterschrift
                      zur Bearbeitung dieser Anfrage ein.
                      *
                    </span>

                  </label>

                  <p>
                    Weitere Informationen finden Sie in
                    unseren{" "}
                    <Link
                      href="/datenschutzerklaerung"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Datenschutzhinweisen
                    </Link>
                    . Sie können Ihre Einwilligung jederzeit
                    mit Wirkung für die Zukunft widerrufen.
                  </p>

                </div>

                {/* ================================= */}
                {/* BOUTON D'ENVOI                    */}
                {/* ================================= */}

                <div className="mpu-submit-section">

                  <button
                    type="submit"
                    className="mpu-submit-button"
                    disabled={isSubmitting}
                  >

                    {isSubmitting ? (

                      <>
                        <span className="mpu-spinner" />

                        Anfrage wird gesendet ...
                      </>

                    ) : (

                      <>
                        <Icon name="send" size={22} />

                        MPU-Anfrage senden
                      </>

                    )}

                  </button>

                  <div className="mpu-submit-security">

                    <Icon name="lock" size={16} />

                    <span>
                      Keine Registrierung erforderlich.
                    </span>

                  </div>

                </div>

              </fieldset>

            </form>

          </section>

        )}

      </div>

      {/* ============================================= */}
      {/* INFORMATION IMPORTANTE                        */}
      {/* ============================================= */}

      <div className="mpu-container mpu-bottom-container">

        <div className="mpu-bottom-information">

          <div className="mpu-bottom-icon">
            <Icon name="shield" size={27} />
          </div>

          <div>

            <h3>
              Individuelle MPU-Vorbereitung
            </h3>

            <p>
              Fahrschule TAYM bietet Beratung und
              Vorbereitung an. Die medizinisch-psychologische
              Untersuchung und die Entscheidung über die
              Fahrerlaubnis erfolgen durch die jeweils
              zuständigen Stellen.
            </p>

          </div>

        </div>

      </div>

      {/* ============================================= */}
      {/* STYLES SPÉCIFIQUES À LA PAGE MPU              */}
      {/* ============================================= */}

      <style>{`

        .mpu-page {
          --mpu-primary: #103c24;
          --mpu-green: #237a36;
          --mpu-lime: #b8e634;
          --mpu-text: #17251c;
          --mpu-muted: #68756e;
          --mpu-border: #dfe7df;
          --mpu-background: #f5f7f5;

          width: 100%;
          min-height: 100vh;
          background: var(--mpu-background);
          color: var(--mpu-text);
          overflow-x: hidden;
        }

        .mpu-page,
        .mpu-page * {
          box-sizing: border-box;
        }

        .mpu-page button,
        .mpu-page input,
        .mpu-page textarea {
          font: inherit;
        }

        .mpu-page button {
          cursor: pointer;
        }

        .mpu-page button:disabled {
          cursor: not-allowed;
        }

        .mpu-page button,
        .mpu-page a,
        .mpu-page input,
        .mpu-page textarea {
          -webkit-tap-highlight-color: transparent;
        }

        .mpu-page :focus-visible {
          outline: 3px solid #79b83b;
          outline-offset: 3px;
        }

        .mpu-container {
          width: min(1120px, calc(100% - 48px));
          margin-right: auto;
          margin-left: auto;
        }

        /* =========================================== */
        /* HERO                                        */
        /* =========================================== */

        .mpu-hero {
          position: relative;
          padding: 58px 0 100px;
          background:
            radial-gradient(
              ellipse at 90% 0%,
              rgba(184, 230, 52, 0.18),
              transparent 45%
            ),
            linear-gradient(
              125deg,
              #082a19,
              #104c2a 70%,
              #237a36
            );
          color: #ffffff;
        }

        .mpu-hero-inner {
          position: relative;
          text-align: center;
        }

        .mpu-hero-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 9px 15px;
          background: rgba(184, 230, 52, 0.12);
          border: 1px solid rgba(184, 230, 52, 0.35);
          border-radius: 30px;
          color: #e0f4ae;
          font-size: 12px;
          font-weight: 600;
        }

        .mpu-hero h1 {
          margin: 23px 0 17px;
          color: #ffffff;
          font-size: clamp(30px, 4.4vw, 49px);
          line-height: 1.16;
          font-weight: 800;
          letter-spacing: -1.5px;
        }

        .mpu-hero h1 span {
          color: var(--mpu-lime);
        }

        .mpu-hero-description {
          max-width: 650px;
          margin: 0 auto;
          color: #e2ece3;
          font-size: 16px;
          line-height: 1.75;
        }

        .mpu-hero-features {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-wrap: wrap;
          gap: 14px 26px;
          margin-top: 25px;
        }

        .mpu-hero-features span {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #eef6e9;
          font-size: 13px;
          font-weight: 500;
        }

        .mpu-hero-features svg {
          color: var(--mpu-lime);
          flex-shrink: 0;
        }

        /* =========================================== */
        /* LOGOS                                       */
        /* =========================================== */

        .mpu-organizations {
          position: relative;
          z-index: 1;
          margin-top: -55px;
          padding: 20px 25px;
          border: 1px solid var(--mpu-border);
          border-radius: 16px;
          background: #ffffff;
          box-shadow: 0 8px 28px rgba(16, 60, 36, 0.06);
          text-align: center;
        }

        .mpu-organizations > p {
          margin: 0 0 9px;
          color: var(--mpu-muted);
          font-size: 12px;
          font-weight: 700;
        }

        .mpu-organization-logos {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 36px;
          min-height: 75px;
        }

        .mpu-organization-logo {
          display: flex;
          align-items: center;
          justify-content: center;
          min-width: 0;
        }

        .mpu-organization-logo img {
          display: block;
          width: auto;
          max-width: 150px;
          height: 62px;
          object-fit: contain;
        }

        .mpu-logo-divider {
          width: 1px;
          height: 45px;
          background: var(--mpu-border);
        }

        .mpu-organizations small {
          display: block;
          margin-top: 8px;
          color: var(--mpu-muted);
          font-size: 11px;
          line-height: 1.6;
        }

        /* =========================================== */
        /* FORMULAIRE                                  */
        /* =========================================== */

        .mpu-content {
          padding-top: 30px;
          padding-bottom: 26px;
        }

        .mpu-form-card {
          padding: 36px;
          background: #ffffff;
          border: 1px solid var(--mpu-border);
          border-radius: 18px;
          box-shadow: 0 5px 24px rgba(16, 60, 36, 0.04);
        }

        .mpu-form-introduction {
          position: relative;
          margin-bottom: 32px;
          padding-bottom: 24px;
          border-bottom: 1px solid var(--mpu-border);
        }

        .mpu-form-introduction h2 {
          margin: 0 0 8px;
          color: var(--mpu-primary);
          font-size: 27px;
          font-weight: 800;
          letter-spacing: -0.5px;
        }

        .mpu-required-note {
          display: inline-block;
          margin-top: 9px;
          color: var(--mpu-muted);
          font-size: 11px;
        }

        .mpu-main-fieldset {
          width: 100%;
          min-width: 0;
          margin: 0;
          padding: 0;
          border: 0;
        }

        .mpu-main-fieldset:disabled {
          opacity: 0.8;
        }

        .mpu-section {
          min-width: 0;
        }

        .mpu-section-heading {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 22px;
        }

        .mpu-section-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          width: 43px;
          height: 43px;
          border-radius: 11px;
          background: #edf6e9;
          color: var(--mpu-green);
        }

        .mpu-section-heading h2 {
          margin: 2px 0 5px;
          color: var(--mpu-primary);
          font-size: 17px;
          font-weight: 750;
          line-height: 1.4;
        }

        .mpu-section-heading p {
          margin: 0;
          color: var(--mpu-muted);
          font-size: 12px;
          line-height: 1.5;
        }

        .mpu-fields-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 22px;
        }

        .mpu-field {
          display: flex;
          flex-direction: column;
          gap: 8px;
          min-width: 0;
        }

        .mpu-field label {
          color: var(--mpu-text);
          font-size: 13px;
          font-weight: 650;
        }

        .mpu-field input,
        .mpu-field textarea {
          display: block;
          width: 100%;
          min-width: 0;
          border: 1px solid #d7e0d8;
          border-radius: 9px;
          background: #ffffff;
          color: var(--mpu-text);
          font-size: 15px;
          transition:
            border-color 160ms ease,
            box-shadow 160ms ease;
        }

        .mpu-field input {
          height: 49px;
          padding: 0 14px;
        }

        .mpu-field textarea {
          min-height: 100px;
          padding: 12px 14px;
          resize: vertical;
        }

        .mpu-field input::placeholder,
        .mpu-field textarea::placeholder {
          color: #929e95;
        }

        .mpu-field input:focus,
        .mpu-field textarea:focus {
          outline: none;
          border-color: var(--mpu-green);
          box-shadow: 0 0 0 3px rgba(35, 122, 54, 0.1);
        }

        .mpu-field small {
          color: var(--mpu-muted);
          font-size: 11px;
          text-align: right;
        }

        /* =========================================== */
        /* CATÉGORIES ET MOTIFS                        */
        /* =========================================== */

        .mpu-selection-grid,
        .mpu-documents-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 34px;
          margin-top: 30px;
          padding-top: 28px;
          border-top: 1px solid var(--mpu-border);
        }

        .mpu-selection-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 7px;
          margin-bottom: 13px;
        }

        .mpu-selection-toolbar > span {
          color: var(--mpu-muted);
          font-size: 12px;
        }

        .mpu-text-button {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 0;
          border: 0;
          background: transparent;
          color: var(--mpu-green);
          font-size: 12px;
          font-weight: 700;
        }

        .mpu-text-button:hover {
          text-decoration: underline;
        }

        .mpu-category-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }

        .mpu-category-option {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 48px;
          padding: 8px 5px;
          border: 1px solid var(--mpu-border);
          border-radius: 8px;
          background: #ffffff;
          cursor: pointer;
          transition:
            border-color 150ms ease,
            background 150ms ease;
        }

        .mpu-category-option:hover {
          border-color: #8cbf74;
          background: #f8fcf5;
        }

        .mpu-category-selected {
          border-color: #529340;
          background: #eef7e8;
        }

        .mpu-category-option span {
          font-size: 13px;
          font-weight: 700;
          white-space: nowrap;
        }

        .mpu-page input[type="checkbox"] {
          flex-shrink: 0;
          width: 17px;
          height: 17px;
          margin: 0;
          accent-color: var(--mpu-green);
          cursor: pointer;
        }

        .mpu-reasons-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .mpu-reason-option {
          display: flex;
          align-items: center;
          gap: 11px;
          min-height: 42px;
          padding: 10px 13px;
          border: 1px solid var(--mpu-border);
          border-radius: 8px;
          background: #fafbfa;
          cursor: pointer;
        }

        .mpu-reason-option span {
          font-size: 13px;
          line-height: 1.5;
        }

        .mpu-reason-option:hover {
          border-color: #8cbf74;
        }

        .mpu-reason-selected {
          background: #eef7e8;
          border-color: #78ac63;
        }

        .mpu-other-reason {
          margin-top: 14px;
        }

        /* =========================================== */
        /* PHOTO                                       */
        /* =========================================== */

        .mpu-hidden-file {
          display: none;
        }

        .mpu-upload-area {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 9px;
          width: 100%;
          min-height: 215px;
          padding: 22px 15px;
          border: 2px dashed #c4d6bf;
          border-radius: 12px;
          background: #f8fbf7;
          color: var(--mpu-text);
          text-align: center;
          transition:
            border-color 150ms ease,
            background 150ms ease;
        }

        .mpu-upload-area:hover {
          border-color: var(--mpu-green);
          background: #f0f8ed;
        }

        .mpu-upload-icon {
          display: flex;
          justify-content: center;
          align-items: center;
          width: 54px;
          height: 54px;
          border-radius: 50%;
          background: #e6f1e0;
          color: var(--mpu-green);
          margin-bottom: 3px;
        }

        .mpu-upload-area strong {
          color: var(--mpu-primary);
          font-size: 14px;
        }

        .mpu-upload-area > span {
          color: var(--mpu-green);
          font-size: 12px;
          font-weight: 600;
        }

        .mpu-upload-area small {
          color: var(--mpu-muted);
          font-size: 11px;
        }

        .mpu-photo-preview {
          display: flex;
          align-items: center;
          gap: 20px;
          min-height: 215px;
          padding: 20px;
          border: 1px solid var(--mpu-border);
          border-radius: 12px;
          background: #f9fbf8;
        }

        .mpu-photo-frame {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          width: 105px;
          aspect-ratio: 35 / 45;
          border: 1px solid #d3dbd3;
          border-radius: 6px;
          overflow: hidden;
          background: #ffffff;
        }

        .mpu-photo-frame img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }

        .mpu-photo-information {
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 0;
        }

        .mpu-photo-information strong {
          overflow-wrap: anywhere;
          font-size: 13px;
        }

        .mpu-photo-information small {
          color: var(--mpu-muted);
          font-size: 11px;
        }

        .mpu-file-success {
          display: flex;
          align-items: center;
          gap: 5px;
          color: var(--mpu-green);
          font-size: 12px;
          font-weight: 700;
        }

        .mpu-photo-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px 15px;
        }

        .mpu-document-hint {
          display: flex;
          align-items: center;
          gap: 6px;
          margin: 12px 0 0;
          color: var(--mpu-muted);
          font-size: 11px;
          line-height: 1.5;
        }

        /* =========================================== */
        /* SIGNATURE                                   */
        /* =========================================== */

        .mpu-signature-box {
          position: relative;
          height: 215px;
          border: 1px solid #cdd8cf;
          border-radius: 12px;
          background: #fcfdfc;
          overflow: hidden;
        }

        .mpu-signature-canvas {
          position: relative;
          z-index: 2;
          display: block;
          width: 100%;
          height: 100%;
          cursor: crosshair;
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
        }

        .mpu-signature-placeholder {
          position: absolute;
          top: 43%;
          left: 0;
          right: 0;
          color: #9aa79d;
          font-size: 13px;
          text-align: center;
          pointer-events: none;
        }

        .mpu-signature-line {
          position: absolute;
          right: 20px;
          bottom: 35px;
          left: 20px;
          border-bottom: 1px dashed #cbd5cc;
          pointer-events: none;
        }

        .mpu-signature-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 12px;
        }

        .mpu-signature-toolbar > span {
          color: var(--mpu-muted);
          font-size: 11px;
        }

        .mpu-remove-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 7px 10px;
          border: 1px solid #e4d6d6;
          border-radius: 6px;
          background: #ffffff;
          color: #a53a3a;
          font-size: 11px;
          font-weight: 600;
        }

        .mpu-remove-button:hover {
          background: #fff3f3;
        }

        .mpu-remove-button:disabled {
          opacity: 0.4;
        }

        /* =========================================== */
        /* PRIX                                        */
        /* =========================================== */

        .mpu-price-section {
          margin-top: 32px;
          padding: 25px;
          border: 1px solid #cce0c5;
          border-radius: 13px;
          background: #f3f8ef;
        }

        .mpu-price-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
        }

        .mpu-price-top h2 {
          margin: 0 0 5px;
          color: var(--mpu-primary);
          font-size: 19px;
          font-weight: 750;
        }

        .mpu-price-top p {
          margin: 0;
          color: var(--mpu-muted);
          font-size: 12px;
        }

        .mpu-price-class-count {
          padding: 7px 12px;
          border-radius: 7px;
          background: #e3efd9;
          color: var(--mpu-primary);
          font-size: 12px;
          font-weight: 700;
        }

        .mpu-price-details {
          display: flex;
          flex-direction: column;
          gap: 14px;
          margin-top: 23px;
        }

        .mpu-price-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          font-size: 13px;
        }

        .mpu-price-row span {
          color: var(--mpu-muted);
        }

        .mpu-price-row strong {
          flex-shrink: 0;
          color: var(--mpu-primary);
          font-weight: 650;
          font-variant-numeric: tabular-nums;
        }

        .mpu-selected-summary {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 17px;
        }

        .mpu-selected-summary span {
          padding: 5px 9px;
          border: 1px solid #c9dfc0;
          border-radius: 5px;
          background: #ffffff;
          color: var(--mpu-green);
          font-size: 11px;
          font-weight: 700;
        }

        .mpu-price-total {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          margin-top: 20px;
          padding-top: 21px;
          border-top: 1px solid #cddfc6;
        }

        .mpu-price-total > div:first-child {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .mpu-price-total strong {
          color: var(--mpu-primary);
          font-size: 17px;
          font-weight: 750;
        }

        .mpu-price-total small {
          color: var(--mpu-muted);
          font-size: 11px;
        }

        .mpu-total-amount {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          justify-content: flex-end;
          gap: 7px;
          color: var(--mpu-green);
          font-size: clamp(24px, 3.5vw, 34px);
          font-weight: 800;
          letter-spacing: -0.8px;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }

        .mpu-total-amount small {
          font-size: 13px;
          letter-spacing: 0;
        }

        /* =========================================== */
        /* CONSENTEMENT                                */
        /* =========================================== */

        .mpu-consent-section {
          margin-top: 25px;
        }

        .mpu-consent-label {
          display: flex;
          align-items: flex-start;
          gap: 11px;
          cursor: pointer;
        }

        .mpu-consent-label input {
          margin-top: 3px !important;
        }

        .mpu-consent-label span {
          color: #48564c;
          font-size: 12px;
          line-height: 1.8;
        }

        .mpu-consent-section > p {
          margin: 8px 0 0 28px;
          color: var(--mpu-muted);
          font-size: 11px;
          line-height: 1.7;
        }

        .mpu-consent-section a {
          color: var(--mpu-green);
          font-weight: 700;
          text-decoration: underline;
        }

        /* =========================================== */
        /* SOUMISSION                                  */
        /* =========================================== */

        .mpu-submit-section {
          margin-top: 26px;
        }

        .mpu-submit-button {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 11px;
          width: 100%;
          min-height: 57px;
          padding: 16px 20px;
          border: 0;
          border-radius: 10px;
          background: linear-gradient(
            110deg,
            #14591d,
            #348d12
          );
          color: #ffffff;
          cursor: pointer;
          font-size: 16px;
          font-weight: 750;
          box-shadow: 0 5px 15px rgba(35, 122, 54, 0.17);
          transition:
            box-shadow 160ms ease,
            background 160ms ease;
        }

        .mpu-submit-button:hover:not(:disabled) {
          background: linear-gradient(
            110deg,
            #104b23,
            #267729
          );
          box-shadow: 0 7px 20px rgba(35, 122, 54, 0.23);
        }

        .mpu-submit-button:disabled {
          opacity: 0.75;
        }

        .mpu-submit-security {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          margin-top: 16px;
          color: var(--mpu-muted);
          font-size: 11px;
          text-align: center;
        }

        .mpu-spinner {
          display: inline-block;
          flex-shrink: 0;
          width: 21px;
          height: 21px;
          border: 2px solid rgba(255, 255, 255, 0.35);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: mpu-spin 0.8s linear infinite;
        }

        @keyframes mpu-spin {
          to {
            transform: rotate(360deg);
          }
        }

        /* =========================================== */
        /* ERREURS                                     */
        /* =========================================== */

        .mpu-error-message {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 24px;
          padding: 16px;
          border: 1px solid #efc5c5;
          border-radius: 9px;
          background: #fff3f3;
          color: #a52d2d;
          font-size: 13px;
          line-height: 1.6;
        }

        .mpu-error-message > svg {
          flex-shrink: 0;
        }

        .mpu-error-message > span {
          flex: 1;
          overflow-wrap: anywhere;
        }

        .mpu-error-message button {
          flex-shrink: 0;
          padding: 0;
          border: 0;
          background: transparent;
          color: inherit;
        }

        /* =========================================== */
        /* CONFIRMATION                                */
        /* =========================================== */

        .mpu-success-card {
          max-width: 760px;
          margin: 0 auto;
          padding: 42px;
          border: 1px solid var(--mpu-border);
          border-radius: 18px;
          background: #ffffff;
          text-align: center;
          box-shadow: 0 8px 30px rgba(16, 60, 36, 0.06);
        }

        .mpu-success-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 88px;
          height: 88px;
          margin: 0 auto 20px;
          border: 6px solid #f1f8ec;
          border-radius: 50%;
          background: #dfefd7;
          color: var(--mpu-green);
        }

        .mpu-success-label {
          display: inline-block;
          color: var(--mpu-green);
          font-size: 12px;
          font-weight: 700;
        }

        .mpu-success-card > h2 {
          margin: 13px 0 14px;
          color: var(--mpu-primary);
          font-size: clamp(23px, 3vw, 32px);
          line-height: 1.3;
          font-weight: 800;
        }

        .mpu-success-card > p {
          color: var(--mpu-muted);
          font-size: 14px;
          line-height: 1.8;
        }

        .mpu-success-summary {
          display: flex;
          flex-direction: column;
          gap: 0;
          margin-top: 24px;
          padding: 7px 20px;
          background: #f6f9f4;
          border: 1px solid var(--mpu-border);
          border-radius: 10px;
        }

        .mpu-success-summary > div {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 15px;
          padding: 14px 0;
          border-bottom: 1px solid var(--mpu-border);
          font-size: 13px;
          text-align: left;
        }

        .mpu-success-summary > div:last-child {
          border-bottom: 0;
        }

        .mpu-success-summary span {
          flex-shrink: 0;
          color: var(--mpu-muted);
        }

        .mpu-success-summary strong {
          min-width: 0;
          text-align: right;
          overflow-wrap: anywhere;
        }

        .mpu-green-text {
          color: var(--mpu-green);
        }

        .mpu-email-notice {
          display: flex;
          align-items: flex-start;
          gap: 13px;
          margin-top: 20px;
          padding: 18px;
          border-radius: 9px;
          background: #edf6e9;
          color: var(--mpu-green);
          text-align: left;
        }

        .mpu-email-notice svg {
          flex-shrink: 0;
        }

        .mpu-email-notice strong {
          font-size: 13px;
        }

        .mpu-email-notice p {
          margin: 5px 0 0;
          font-size: 12px;
          line-height: 1.7;
          overflow-wrap: anywhere;
        }

        .mpu-success-card .mpu-small-print {
          font-size: 11px;
          margin-top: 20px;
        }

        .mpu-success-actions {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 12px;
          margin-top: 27px;
        }

        .mpu-primary-button,
        .mpu-secondary-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          min-height: 47px;
          padding: 12px 21px;
          border: 1px solid var(--mpu-green);
          border-radius: 8px;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
        }

        .mpu-primary-button {
          background: var(--mpu-green);
          color: #ffffff;
        }

        .mpu-secondary-button {
          background: #ffffff;
          color: var(--mpu-green);
        }

        /* =========================================== */
        /* INFORMATION INFÉRIEURE                      */
        /* =========================================== */

        .mpu-bottom-container {
          padding-bottom: 45px;
        }

        .mpu-bottom-information {
          display: flex;
          align-items: flex-start;
          gap: 15px;
          padding: 22px;
          border: 1px solid var(--mpu-border);
          border-radius: 12px;
          background: #ffffff;
        }

        .mpu-bottom-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          width: 45px;
          height: 45px;
          border-radius: 10px;
          background: #edf6e9;
          color: var(--mpu-green);
        }

        .mpu-bottom-information h3 {
          margin: 2px 0 6px;
          color: var(--mpu-primary);
          font-size: 14px;
          font-weight: 700;
        }

        .mpu-bottom-information p {
          margin: 0;
          color: var(--mpu-muted);
          font-size: 12px;
          line-height: 1.7;
        }

        .mpu-honeypot {
          position: absolute;
          left: -10000px;
          top: auto;
          width: 1px;
          height: 1px;
          overflow: hidden;
          opacity: 0;
        }

        /* =========================================== */
        /* TABLETTES                                   */
        /* =========================================== */

        @media (max-width: 900px) {

          .mpu-container {
            width: calc(100% - 36px);
          }

          .mpu-form-card {
            padding: 26px;
          }

          .mpu-selection-grid,
          .mpu-documents-grid {
            gap: 22px;
          }

          .mpu-category-grid {
            gap: 7px;
          }

          .mpu-category-option {
            gap: 5px;
          }

        }

        /* =========================================== */
        /* MOBILES                                     */
        /* =========================================== */

        @media (max-width: 680px) {

          .mpu-container {
            width: calc(100% - 28px);
          }

          .mpu-hero {
            padding: 35px 0 76px;
          }

          .mpu-hero h1 {
            margin-top: 19px;
            margin-bottom: 15px;
            font-size: 32px;
            line-height: 1.2;
            letter-spacing: -0.8px;
          }

          .mpu-hero h1 span {
            display: block;
          }

          .mpu-hero-badge {
            padding: 8px 12px;
            font-size: 10px;
          }

          .mpu-hero-description {
            font-size: 13px;
            line-height: 1.75;
          }

          .mpu-hero-features {
            gap: 9px 14px;
            margin-top: 19px;
          }

          .mpu-hero-features span {
            font-size: 10px;
            gap: 4px;
          }

          .mpu-hero-features svg {
            width: 14px;
            height: 14px;
          }

          .mpu-organizations {
            margin-top: -40px;
            padding: 15px 13px;
            border-radius: 12px;
          }

          .mpu-organization-logos {
            gap: 20px;
            min-height: 55px;
          }

          .mpu-organization-logo img {
            max-width: 110px;
            height: 48px;
          }

          .mpu-logo-divider {
            height: 33px;
          }

          .mpu-organizations small {
            font-size: 10px;
          }

          .mpu-content {
            padding-top: 20px;
            padding-bottom: 18px;
          }

          .mpu-form-card {
            padding: 19px 16px;
            border-radius: 13px;
          }

          .mpu-form-introduction {
            margin-bottom: 24px;
            padding-bottom: 18px;
          }

          .mpu-form-introduction h2 {
            font-size: 23px;
          }

          .mpu-section-heading {
            gap: 9px;
            margin-bottom: 17px;
          }

          .mpu-section-icon {
            width: 36px;
            height: 36px;
            border-radius: 8px;
          }

          .mpu-section-icon svg {
            width: 19px;
            height: 19px;
          }

          .mpu-section-heading h2 {
            font-size: 15px;
          }

          .mpu-section-heading p {
            font-size: 11px;
          }

          .mpu-fields-grid {
            grid-template-columns: 1fr;
            gap: 16px;
          }

          .mpu-field input,
          .mpu-field textarea {
            font-size: 16px;
          }

          .mpu-field input {
            height: 48px;
          }

          .mpu-field label {
            font-size: 12px;
          }

          .mpu-selection-grid,
          .mpu-documents-grid {
            grid-template-columns: 1fr;
            gap: 25px;
            margin-top: 24px;
            padding-top: 24px;
          }

          .mpu-selection-grid > section + section,
          .mpu-documents-grid > section + section {
            padding-top: 23px;
            border-top: 1px solid var(--mpu-border);
          }

          .mpu-category-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 8px;
          }

          .mpu-category-option {
            min-height: 45px;
            padding: 7px 4px;
            gap: 5px;
          }

          .mpu-category-option span {
            font-size: 12px;
          }

          .mpu-page input[type="checkbox"] {
            width: 16px;
            height: 16px;
          }

          .mpu-reason-option {
            min-height: 45px;
            padding: 10px;
          }

          .mpu-reason-option span {
            font-size: 12px;
          }

          .mpu-upload-area,
          .mpu-photo-preview {
            min-height: 190px;
          }

          .mpu-photo-preview {
            gap: 13px;
            padding: 14px;
          }

          .mpu-photo-frame {
            width: 90px;
          }

          .mpu-signature-box {
            height: 180px;
          }

          .mpu-signature-toolbar {
            gap: 6px;
          }

          .mpu-signature-toolbar > span {
            font-size: 10px;
          }

          .mpu-price-section {
            margin-top: 25px;
            padding: 18px 14px;
          }

          .mpu-price-top h2 {
            font-size: 17px;
          }

          .mpu-price-row {
            font-size: 12px;
          }

          .mpu-price-total {
            align-items: flex-start;
          }

          .mpu-price-total strong {
            font-size: 15px;
          }

          .mpu-total-amount {
            font-size: 25px;
          }

          .mpu-price-total small {
            font-size: 10px;
          }

          .mpu-submit-button {
            min-height: 54px;
            font-size: 14px;
            padding: 14px 12px;
          }

          .mpu-success-card {
            padding: 28px 17px;
          }

          .mpu-success-summary {
            padding: 5px 12px;
          }

          .mpu-success-summary > div {
            font-size: 12px;
          }

          .mpu-success-actions {
            flex-direction: column;
          }

          .mpu-bottom-container {
            padding-bottom: 30px;
          }

          .mpu-bottom-information {
            padding: 16px;
            gap: 10px;
          }

          .mpu-bottom-icon {
            width: 36px;
            height: 36px;
          }

          .mpu-bottom-icon svg {
            width: 22px;
            height: 22px;
          }

        }

        /* =========================================== */
        /* PETITS SMARTPHONES                          */
        /* =========================================== */

        @media (max-width: 360px) {

          .mpu-container {
            width: calc(100% - 18px);
          }

          .mpu-form-card {
            padding: 15px 12px;
          }

          .mpu-hero h1 {
            font-size: 27px;
          }

          .mpu-category-grid {
            gap: 5px;
          }

          .mpu-category-option {
            gap: 3px;
          }

          .mpu-category-option span {
            font-size: 11px;
          }

          .mpu-total-amount {
            font-size: 23px;
          }

          .mpu-success-summary > div {
            flex-direction: column;
            gap: 7px;
          }

          .mpu-success-summary strong {
            text-align: left;
          }

        }

        @media (prefers-reduced-motion: reduce) {

          .mpu-page *,
          .mpu-page *::before,
          .mpu-page *::after {
            animation-duration: 0.01ms !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }

        }

      `}</style>

    </main>
  );
}
