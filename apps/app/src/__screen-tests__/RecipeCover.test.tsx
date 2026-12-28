import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { RecipeCover } from '../components/RecipeCover'

describe('RecipeCover', () => {
  it('shows the photo with an accessible name', () => {
    render(
      <RecipeCover
        recipe={{ title: 'Guiso', category: 'Cena', images: ['https://x.test/g.jpg'] }}
        variant="hero"
      />,
    )
    const img = screen.getByTestId('recipe-cover-photo-hero')
    expect(img).toHaveAttribute('src', 'https://x.test/g.jpg')
    expect(img).toHaveAttribute('alt', 'Foto de Guiso')
  })

  it('falls back to the dish-type cover when the photo fails to load', () => {
    render(
      <RecipeCover
        recipe={{ title: 'Torta', category: 'Postre', images: ['https://x.test/roto.jpg'] }}
        variant="thumb"
      />,
    )
    fireEvent.error(screen.getByTestId('recipe-cover-photo-thumb'))
    expect(screen.getByTestId('recipe-cover-placeholder-thumb')).toHaveTextContent('🍰')
  })

  it('without photos shows the dish-type cover', () => {
    render(
      <RecipeCover recipe={{ title: 'Licuado', category: 'Bebida', images: [] }} variant="hero" />,
    )
    expect(screen.getByTestId('recipe-cover-placeholder-hero')).toHaveTextContent('🥤')
  })
})
