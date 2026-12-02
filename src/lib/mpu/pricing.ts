
/**
 * FAHRSCHULE TAYM
 * MPU-Anfrage & Vorbereitung
 *
 * Fichier : lib/mpu/pricing.ts
 *
 * Calcul centralisé des tarifs de préparation au MPU.
 * Compatible avec les composants client et serveur.
 */

// ======================================================
// CONFIGURATION GÉNÉRALE
// ======================================================

export const MPU_CURRENCY = "EUR" as const;

export const MPU_BASE_PRICE = 1250;

export const MPU_MIN_PRICE = 1250;

export const MPU_MAX_PRICE = 3050;

// ======================================================
// CATÉGORIES DE PERMIS
// ======================================================

export const MPU_CATEGORIES = [
  "AM",
  "A1",
  "A2",
  "A",
  "B",
  "BE",
  "C1",
  "C1E",
  "C",
  "CE",
  "D1",
  "D1E",
  "D",
  "DE",
  "L",
  "T",
] as const;

export type MpuCategory = (typeof MPU_CATEGORIES)[number];

// ======================================================
// INFORMATIONS DES CATÉGORIES
// ======================================================

export interface MpuCategoryDetails {
  code: MpuCategory;
  label: string;
  description: string;
  price: number;
}

// Les prix ci-dessous représentent les suppléments
// appliqués au tarif de base de 1 250 €.

export const MPU_CATEGORY_PRICES: Readonly<
  Record<MpuCategory, number>
> = Object.freeze({
  AM: 20,
  A1: 35,
  A2: 40,
  A: 350,
  B: 450,
  BE: 300,
  C1: 40,
  C1E: 45,
  C: 55,
  CE: 60,
  D1: 40,
  D1E: 45,
  D: 55,
  DE: 60,
  L: 179,
  T: 26,
});

// ======================================================
// LIBELLÉS ET DESCRIPTIONS
// ======================================================

const MPU_CATEGORY_DESCRIPTIONS: Record<
  MpuCategory,
  string
> = {
  AM: "Kleinkrafträder",
  A1: "Leichtkrafträder",
  A2: "Motorräder bis 35 kW",
  A: "Motorräder",
  B: "Personenkraftwagen",
  BE: "Personenkraftwagen mit Anhänger",
  C1: "Leichte Lastkraftwagen",
  C1E: "Leichte Lastkraftwagen mit Anhänger",
  C: "Lastkraftwagen",
  CE: "Lastkraftwagen mit Anhänger",
  D1: "Kleinbusse",
  D1E: "Kleinbusse mit Anhänger",
  D: "Kraftomnibusse",
  DE: "Kraftomnibusse mit Anhänger",
  L: "Land- und forstwirtschaftliche Zugmaschinen",
  T: "Land- und forstwirtschaftliche Fahrzeuge",
};

export const MPU_CATEGORY_OPTIONS: readonly MpuCategoryDetails[] =
  Object.freeze(
    MPU_CATEGORIES.map((category) => ({
      code: category,
      label: `Klasse ${category}`,
      description: MPU_CATEGORY_DESCRIPTIONS[category],
      price: MPU_CATEGORY_PRICES[category],
    }))
  );

// ======================================================
// TYPES DU CALCUL TARIFAIRE
// ======================================================

export interface MpuPriceBreakdownItem {
  category: MpuCategory;
  label: string;
  price: number;
}

export interface MpuPricingResult {
  categories: MpuCategory[];
  categoryCount: number;

  basePrice: number;
  categoriesPrice: number;

  subtotal: number;
  discount: number;
  totalPrice: number;

  currency: typeof MPU_CURRENCY;

  minimumPrice: number;
  maximumPrice: number;

  formattedTotal: string;
  formattedSubtotal: string;
  formattedBasePrice: string;
  formattedCategoriesPrice: string;

  breakdown: MpuPriceBreakdownItem[];

  hasSelection: boolean;
  isFullPackage: boolean;
}

// ======================================================
// VALIDATION DES CATÉGORIES
// ======================================================

const MPU_CATEGORY_SET = new Set<string>(MPU_CATEGORIES);

export function isMpuCategory(
  value: unknown
): value is MpuCategory {
  return (
    typeof value === "string" &&
    MPU_CATEGORY_SET.has(value)
  );
}

// Normalise les catégories, supprime les doublons
// et respecte leur ordre officiel dans le formulaire.

export function normalizeMpuCategories(
  categories: readonly unknown[] | null | undefined
): MpuCategory[] {
  if (!Array.isArray(categories)) {
    return [];
  }

  const selected = new Set<MpuCategory>();

  for (const value of categories) {
    if (typeof value !== "string") {
      continue;
    }

    const normalized = value.trim().toUpperCase();

    if (isMpuCategory(normalized)) {
      selected.add(normalized);
    }
  }

  return MPU_CATEGORIES.filter((category) =>
    selected.has(category)
  );
}

// Validation stricte destinée notamment à la route API.

export function validateMpuCategories(
  categories: unknown
): MpuCategory[] {
  if (!Array.isArray(categories)) {
    throw new Error(
      "Die Führerscheinklassen sind ungültig."
    );
  }

  if (categories.length === 0) {
    throw new Error(
      "Bitte wählen Sie mindestens eine Führerscheinklasse aus."
    );
  }

  if (categories.length > MPU_CATEGORIES.length) {
    throw new Error(
      "Zu viele Führerscheinklassen ausgewählt."
    );
  }

  const normalized: MpuCategory[] = [];

  for (const value of categories) {
    if (typeof value !== "string") {
      throw new Error(
        "Ungültige Führerscheinklasse."
      );
    }

    const category = value.trim().toUpperCase();

    if (!isMpuCategory(category)) {
      throw new Error(
        `Ungültige Führerscheinklasse: ${category}`
      );
    }

    if (normalized.includes(category)) {
      throw new Error(
        `Doppelte Führerscheinklasse: ${category}`
      );
    }

    normalized.push(category);
  }

  return normalizeMpuCategories(normalized);
}

// ======================================================
// FORMATAGE MONÉTAIRE
// ======================================================

const euroFormatter = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: MPU_CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMpuPrice(
  amount: number
): string {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Ungültiger Preis.");
  }

  return euroFormatter.format(amount);
}

export function formatMpuStartingPrice(): string {
  return `Ab ${formatMpuPrice(MPU_BASE_PRICE)}`;
}

// ======================================================
// TARIF INDIVIDUEL D'UNE CATÉGORIE
// ======================================================

export function getMpuCategoryPrice(
  category: MpuCategory
): number {
  if (!isMpuCategory(category)) {
    throw new Error("Ungültige Führerscheinklasse.");
  }

  return MPU_CATEGORY_PRICES[category];
}

export function getMpuCategoryDetails(
  category: MpuCategory
): MpuCategoryDetails {
  if (!isMpuCategory(category)) {
    throw new Error("Ungültige Führerscheinklasse.");
  }

  return {
    code: category,
    label: `Klasse ${category}`,
    description: MPU_CATEGORY_DESCRIPTIONS[category],
    price: MPU_CATEGORY_PRICES[category],
  };
}

// ======================================================
// CALCUL PRINCIPAL DU PRIX
// ======================================================

export function calculateMpuPrice(
  selectedCategories:
    | readonly unknown[]
    | null
    | undefined = []
): MpuPricingResult {
  const categories =
    normalizeMpuCategories(selectedCategories);

  const breakdown: MpuPriceBreakdownItem[] =
    categories.map((category) => ({
      category,
      label: `Klasse ${category}`,
      price: MPU_CATEGORY_PRICES[category],
    }));

  const categoriesPrice = breakdown.reduce(
    (total, item) => total + item.price,
    0
  );

  const subtotal =
    MPU_BASE_PRICE + categoriesPrice;

  const totalPrice = Math.min(
    MPU_MAX_PRICE,
    Math.max(MPU_MIN_PRICE, subtotal)
  );

  const discount = Math.max(
    0,
    subtotal - totalPrice
  );

  return {
    categories,
    categoryCount: categories.length,

    basePrice: MPU_BASE_PRICE,
    categoriesPrice,

    subtotal,
    discount,
    totalPrice,

    currency: MPU_CURRENCY,

    minimumPrice: MPU_MIN_PRICE,
    maximumPrice: MPU_MAX_PRICE,

    formattedTotal: formatMpuPrice(totalPrice),

    formattedSubtotal: formatMpuPrice(subtotal),

    formattedBasePrice:
      formatMpuPrice(MPU_BASE_PRICE),

    formattedCategoriesPrice:
      formatMpuPrice(categoriesPrice),

    breakdown,

    hasSelection: categories.length > 0,

    isFullPackage:
      categories.length === MPU_CATEGORIES.length,
  };
}

// ======================================================
// CALCUL SÉCURISÉ POUR LE SERVEUR
// ======================================================

export function calculateValidatedMpuPrice(
  categories: unknown
): MpuPricingResult {
  const validatedCategories =
    validateMpuCategories(categories);

  return calculateMpuPrice(validatedCategories);
}

// ======================================================
// RÉCUPÉRATION DU MONTANT TOTAL UNIQUEMENT
// ======================================================

export function getMpuTotalPrice(
  categories: readonly unknown[] = []
): number {
  return calculateMpuPrice(categories).totalPrice;
}

// ======================================================
// VÉRIFICATION DU PRIX TRANSMIS PAR LE CLIENT
// ======================================================

export function verifyMpuSubmittedPrice(
  categories: unknown,
  submittedPrice: unknown
): boolean {
  try {
    if (
      typeof submittedPrice !== "number" ||
      !Number.isFinite(submittedPrice) ||
      submittedPrice < 0
    ) {
      return false;
    }

    const pricing =
      calculateValidatedMpuPrice(categories);

    const submittedCents = Math.round(
      submittedPrice * 100
    );

    const expectedCents = Math.round(
      pricing.totalPrice * 100
    );

    return submittedCents === expectedCents;
  } catch {
    return false;
  }
}

// ======================================================
// GESTION DE LA SÉLECTION DES CATÉGORIES
// ======================================================

export function toggleMpuCategory(
  selectedCategories: readonly MpuCategory[],
  category: MpuCategory
): MpuCategory[] {
  const categories =
    normalizeMpuCategories(selectedCategories);

  if (!isMpuCategory(category)) {
    return categories;
  }

  if (categories.includes(category)) {
    return categories.filter(
      (item) => item !== category
    );
  }

  return normalizeMpuCategories([
    ...categories,
    category,
  ]);
}

export function selectAllMpuCategories(): MpuCategory[] {
  return [...MPU_CATEGORIES];
}

export function clearMpuCategories(): MpuCategory[] {
  return [];
}

export function areAllMpuCategoriesSelected(
  categories: readonly unknown[]
): boolean {
  return (
    normalizeMpuCategories(categories).length ===
    MPU_CATEGORIES.length
  );
}

// ======================================================
// CONFIGURATION TARIFAIRE
// ======================================================

export const MPU_PRICING_CONFIG = Object.freeze({
  currency: MPU_CURRENCY,
  locale: "de-DE",

  basePrice: MPU_BASE_PRICE,
  minimumPrice: MPU_MIN_PRICE,
  maximumPrice: MPU_MAX_PRICE,

  categories: MPU_CATEGORY_OPTIONS,
});
