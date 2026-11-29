/**
 * Appels à l'API du site (même origine, cookie anonyme). Toutes les fonctions échouent en silence :
 * le site doit rester utilisable sans API (développement sans serveur, base indisponible).
 */
export interface EtatConceptApi {
  slug: string
  vu: boolean
  defi: boolean
  favori: boolean
}

export type EvenementApi =
  | { type: 'recherche'; q: string; resultats: number }
  | { type: 'clic-resultat'; q: string; slug: string; rang: number }
  | { type: 'vue'; slug: string }
  | { type: 'defi'; module: string; slug?: string }

async function appel<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const r = await fetch(url, {
      credentials: 'same-origin',
      ...init,
      headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
    })
    if (!r.ok) return null
    return r.status === 204 ? null : ((await r.json()) as T)
  } catch {
    return null
  }
}

/** Envoie la progression gardée dans le navigateur et renvoie la progression complète du visiteur. */
export const fusionnerProgression = (concepts: Partial<EtatConceptApi>[]) =>
  appel<{ enLigne: boolean; concepts: EtatConceptApi[] }>('/api/progress', {
    method: 'PUT',
    body: JSON.stringify({ concepts }),
  })

export const envoyerEvenement = (e: EvenementApi) =>
  appel<{ enregistres: number }>('/api/events', { method: 'POST', body: JSON.stringify(e), keepalive: true })

export const envoyerRetour = (r: { slug: string; utile?: boolean; message?: string; page?: string }) =>
  appel<{ ok: true }>('/api/feedback', { method: 'POST', body: JSON.stringify(r) })
