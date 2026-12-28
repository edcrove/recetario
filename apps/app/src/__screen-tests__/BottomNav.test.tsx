import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'

const { mockPush, mockDismissTo, path } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockDismissTo: vi.fn(),
  path: { value: '/' },
}))

vi.mock('expo-router', () => ({
  usePathname: () => path.value,
  useRouter: () => ({ push: mockPush, dismissTo: mockDismissTo }),
}))

import { BottomNav } from '../components/BottomNav'

describe('BottomNav', () => {
  beforeEach(() => {
    mockPush.mockClear()
    mockDismissTo.mockClear()
  })

  it('shows the five places and marks the current one', () => {
    path.value = '/menu'
    render(<BottomNav />)
    expect(screen.getByTestId('bottom-nav')).toBeInTheDocument()
    expect(screen.getByTestId('nav-menu')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('nav-recipes')).toHaveAttribute('aria-selected', 'false')
  })

  it('goes to another place, and does nothing on the current one', () => {
    path.value = '/'
    render(<BottomNav />)
    fireEvent.click(screen.getByTestId('nav-recipes'))
    expect(mockPush).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('nav-shopping'))
    expect(mockPush).toHaveBeenCalledWith('/menu/shopping-list')
  })

  it('away from home it returns to the place instead of piling screens', () => {
    path.value = '/pantry'
    render(<BottomNav />)
    fireEvent.click(screen.getByTestId('nav-recipes'))
    expect(mockDismissTo).toHaveBeenCalledWith('/')
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('is hidden in cook mode and forms', () => {
    path.value = '/recipe/1/cook'
    render(<BottomNav />)
    expect(screen.queryByTestId('bottom-nav')).toBeNull()
  })
})
