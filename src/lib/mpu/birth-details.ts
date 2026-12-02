/** Validates an optional ISO calendar date without timezone conversions. */
export function isValidBirthDate(value: string, today = new Date()): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001-01-01") return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= today.toISOString().slice(0, 10);
}

export function normalizeBirthPlace(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function isValidBirthPlace(value: string): boolean {
  return value.length <= 100 && !/[\p{Cc}\p{Cf}]/u.test(value);
}
