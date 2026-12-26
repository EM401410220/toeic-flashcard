export function isBrowserOffline(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.onLine === 'boolean' &&
    !navigator.onLine
  );
}

export async function registerServiceWorker(): Promise<boolean> {
  if (
    !import.meta.env.PROD ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator)
  ) {
    return false;
  }
  try {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    await navigator.serviceWorker.register(swUrl);
    return true;
  } catch {
    return false;
  }
}
