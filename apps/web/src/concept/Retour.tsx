import { useState } from 'react'
import { envoyerRetour } from '../lib/api'
import { useConcept } from './contexte'

type Etape = 'question' | 'merci' | 'signaler' | 'envoye' | 'echec'

/** « Cette page t'a aidé ? » et signalement d'erreur, envoyés à /api/feedback. */
export function Retour() {
  const { concept, exemple } = useConcept()
  const [etape, setEtape] = useState<Etape>('question')
  const [utile, setUtile] = useState<boolean | undefined>()
  const [message, setMessage] = useState('')
  const [envoi, setEnvoi] = useState(false)
  if (exemple) return null

  const repondre = async (oui: boolean) => {
    setUtile(oui)
    setEtape(oui ? 'merci' : 'signaler')
    await envoyerRetour({ slug: concept.slug, utile: oui })
  }
  const signaler = async () => {
    if (!message.trim()) return
    setEnvoi(true)
    // L'adresse complète garde l'état du module (?a=1,0,0) : on peut reproduire ce que la personne voyait.
    const r = await envoyerRetour({ slug: concept.slug, message: message.trim(), page: window.location.href.slice(0, 1000) })
    setEnvoi(false)
    setEtape(r ? 'envoye' : 'echec')
  }

  const bouton = 'rounded-lg border border-bord px-3 py-1.5 text-sm hover:border-accent hover:text-texte disabled:opacity-50'
  return (
    <section aria-labelledby="titre-retour" className="rounded-2xl border border-bord p-4 sm:p-5">
      <h2 id="titre-retour" className="sr-only">
        Ton avis sur cette page
      </h2>
      <div aria-live="polite">
        {etape === 'question' && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-doux">
            <span>Cette page t'a aidé ?</span>
            <button type="button" className={bouton} onClick={() => repondre(true)}>
              Oui
            </button>
            <button type="button" className={bouton} onClick={() => repondre(false)}>
              Pas vraiment
            </button>
            <button type="button" className="ml-auto text-sm underline-offset-4 hover:text-texte hover:underline" onClick={() => setEtape('signaler')}>
              Signaler une erreur
            </button>
          </div>
        )}
        {etape === 'merci' && (
          <p className="text-sm text-doux">
            Merci !{' '}
            <button type="button" className="underline underline-offset-4 hover:text-texte" onClick={() => setEtape('signaler')}>
              Une remarque à ajouter ?
            </button>
          </p>
        )}
        {(etape === 'signaler' || etape === 'echec') && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void signaler()
            }}
          >
            <label htmlFor="retour-message" className="block text-sm text-doux">
              {utile === false ? "Qu'est-ce qui manquait ou n'était pas clair ?" : 'Décris l’erreur ou ta remarque.'}
            </label>
            <textarea
              id="retour-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={2000}
              rows={3}
              className="w-full rounded-lg border border-bord bg-surface px-3 py-2 text-sm text-texte focus:border-accent focus:outline-none"
            />
            <div className="flex items-center gap-3">
              <button type="submit" className={bouton} disabled={envoi || !message.trim()}>
                {envoi ? 'Envoi…' : 'Envoyer'}
              </button>
              {etape === 'echec' && <span className="text-sm text-doux">L'envoi a échoué, réessaie dans un instant.</span>}
            </div>
          </form>
        )}
        {etape === 'envoye' && <p className="text-sm text-doux">Merci, c'est noté. La page sera corrigée.</p>}
      </div>
    </section>
  )
}
