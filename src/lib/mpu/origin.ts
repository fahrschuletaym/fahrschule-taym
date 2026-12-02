type OriginConfig = {
  production: boolean;
  appUrl?: string;
};

/** Check the browser origin against configured public URLs, not proxy headers. */
export function isAllowedMpuOrigin(
  origin: string | null,
  fetchSite: string | null,
  config: OriginConfig,
): boolean {
  if (!origin || origin === "null" || fetchSite === "cross-site") return false;

  const allowed = new Set<string>(
    config.production
      ? ["https://fahrschule-taym.de"]
      : ["http://localhost:3000", "http://127.0.0.1:3000"],
  );
  if (config.appUrl) {
    try {
      const url = new URL(config.appUrl);
      if ((url.protocol === "https:" || (!config.production && url.protocol === "http:")) && !url.username && !url.password) {
        allowed.add(url.origin);
      }
    } catch {
      // An invalid optional URL must not broaden the allowlist.
    }
  }

  try {
    return new URL(origin).origin === origin && allowed.has(origin);
  } catch {
    return false;
  }
}

export function isAllowedMpuRequest(request: Request): boolean {
  return isAllowedMpuOrigin(request.headers.get("origin"), request.headers.get("sec-fetch-site"), {
    production: process.env.NODE_ENV === "production",
    appUrl: process.env.NEXT_PUBLIC_APP_URL,
  });
}
