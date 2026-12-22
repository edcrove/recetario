export interface NavItem {
  href: string
  label: string
  icon: string
  testID: string
}

/** The app's main places, always one tap away on phones (Recetas · Menú · Compras · Despensa · Perfil). */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Recetas', icon: '📖', testID: 'nav-recipes' },
  { href: '/menu', label: 'Menú', icon: '🗓️', testID: 'nav-menu' },
  { href: '/menu/shopping-list', label: 'Compras', icon: '🛒', testID: 'nav-shopping' },
  { href: '/pantry', label: 'Despensa', icon: '🧺', testID: 'nav-pantry' },
  { href: '/profile', label: 'Perfil', icon: '👤', testID: 'nav-profile' },
]

/** Screens where the bar shows: the main places and their siblings, not forms, cook mode or sign-in. */
const SHOWN = [
  '/',
  '/menu',
  '/menu/shopping-list',
  '/pantry',
  '/heladera',
  '/profile',
  '/household',
  '/collections',
  '/library',
  '/stats',
  '/config',
]

export function showsBottomNav(pathname: string): boolean {
  return SHOWN.includes(pathname.replace(/\/+$/, '') || '/') || pathname.startsWith('/collections/')
}

/** The item a path belongs to (the deepest match), for the active state. */
export function activeNavHref(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, '') || '/'
  const hit = [...NAV_ITEMS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => (i.href === '/' ? path === '/' : path === i.href || path.startsWith(`${i.href}/`)))
  return hit?.href ?? null
}

/**
 * How the bar moves: from Recetas (the stack's root) it pushes, so back returns
 * home; elsewhere it dismisses to the place if it is already in the stack, or
 * swaps the current screen for it, so tapping around never piles up screens.
 */
export function navMode(pathname: string): 'push' | 'dismissTo' {
  return (pathname.replace(/\/+$/, '') || '/') === '/' ? 'push' : 'dismissTo'
}
