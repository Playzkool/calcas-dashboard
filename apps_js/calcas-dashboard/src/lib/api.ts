import { getCsrfToken } from "./csrf";

/**
 * Helper d'appel à l'API Django (session auth, same-origin).
 * Ajoute automatiquement le header CSRF pour les méthodes non-GET.
 */
export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers);
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    if (options.body && !isFormData) {
        headers.set("Content-Type", "application/json");
    }
    const method = (options.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
        headers.set("X-CSRFToken", getCsrfToken());
    }

    const res = await fetch(url, { ...options, headers, credentials: "include" });
    if (!res.ok) {
        let detail = `Erreur ${res.status}`;
        try {
            const data = (await res.json()) as { detail?: string };
            if (data.detail) detail = data.detail;
        } catch {
            // Réponse non JSON : on garde le message générique.
        }
        throw new Error(detail);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
}
