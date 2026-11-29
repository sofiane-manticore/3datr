import { type RouteConfig, index, route } from '@react-router/dev/routes'

export default [
  index('routes/accueil.tsx'),
  route('concepts', 'routes/liste.tsx'),
  route('concepts/:slug', 'routes/concept.tsx'),
  route('parcours', 'routes/parcours-liste.tsx'),
  route('parcours/:slug', 'routes/parcours.tsx'),
  route('gabarit', 'routes/gabarit.tsx'),
  route('labo', 'routes/labo.tsx'),
  route('labo/:id', 'routes/labo-module.tsx'),
] satisfies RouteConfig
