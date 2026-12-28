import { describe, it, expect } from 'vitest'
import { showsBottomNav, activeNavHref, NAV_ITEMS } from '../utils/bottomNav'

describe('bottom nav', () => {
  it('lists the five main places', () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual([
      'Recetas',
      'Menú',
      'Compras',
      'Despensa',
      'Perfil',
    ])
  })
  it('shows on main screens, not on forms, cook mode or sign-in', () => {
    for (const p of [
      '/',
      '/menu',
      '/menu/shopping-list',
      '/pantry/',
      '/heladera',
      '/collections/abc',
    ])
      expect(showsBottomNav(p)).toBe(true)
    for (const p of [
      '/recipe/1',
      '/recipe/1/cook',
      '/recipe/new',
      '/menu/pick',
      '/auth/login',
      '/importar',
    ])
      expect(showsBottomNav(p)).toBe(false)
  })
  it('marks the deepest matching place', () => {
    expect(activeNavHref('/')).toBe('/')
    expect(activeNavHref('/menu')).toBe('/menu')
    expect(activeNavHref('/menu/shopping-list')).toBe('/menu/shopping-list')
    expect(activeNavHref('/profile/')).toBe('/profile')
    expect(activeNavHref('/heladera')).toBeNull()
  })
})

describe('navMode', () => {
  it('pushes from home and dismisses elsewhere', async () => {
    const { navMode } = await import('../utils/bottomNav')
    expect(navMode('/')).toBe('push')
    expect(navMode('/menu')).toBe('dismissTo')
    expect(navMode('/menu/shopping-list/')).toBe('dismissTo')
  })
})
