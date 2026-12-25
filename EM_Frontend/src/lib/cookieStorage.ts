const isBrowser = typeof document !== "undefined";

export const setCookie = (
  name: string,
  value: string,
  expiresAt: Date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
) => {
  if (!isBrowser) return;

  document.cookie = `${name}=${encodeURIComponent(
    value
  )}; expires=${expiresAt.toUTCString()}; path=/`;
};

export const getJwtExpiration = (token: string): number | null => {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return null;

    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const paddedBase64 = base64.padEnd(
      Math.ceil(base64.length / 4) * 4,
      '=',
    );
    const binaryPayload = atob(paddedBase64);
    const bytes = Uint8Array.from(binaryPayload, (character) =>
      character.charCodeAt(0),
    );
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as {
      exp?: unknown;
    };

    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
};

export const clearAuthCookies = () => {
  deleteCookie('accessToken');
  deleteCookie('user');
  deleteCookie('role');
};

export const getCookie = (name: string): string | null => {
  if (!isBrowser) return null;

  const cookies = document.cookie.split("; ");

  for (const cookie of cookies) {
    const [key, value] = cookie.split("=");

    if (key === name) {
      return decodeURIComponent(value);
    }
  }

  return null;
};

export const deleteCookie = (name: string) => {
  if (!isBrowser) return;

  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/`;
};
