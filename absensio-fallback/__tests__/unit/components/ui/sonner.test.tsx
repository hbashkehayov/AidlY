import React from 'react'
import { render } from '@testing-library/react'
import '@testing-library/jest-dom'
import { Toaster } from '@/components/ui/sonner'

// Mock sonner
const mockToaster = jest.fn(({ ...props }) => (
  <div data-testid="sonner-toaster" {...props}>
    Toaster Component
  </div>
))

jest.mock('sonner', () => ({
  Toaster: mockToaster
}))

// Mock next-themes
const mockUseTheme = {
  theme: 'light',
  setTheme: jest.fn(),
  systemTheme: 'light'
}

jest.mock('next-themes', () => ({
  useTheme: () => mockUseTheme
}))

describe('Sonner Toaster', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('should render toaster with light theme', () => {
    mockUseTheme.theme = 'light'

    const { getByTestId } = render(<Toaster />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: 'light'
      }),
      {}
    )
  })

  test('should render toaster with dark theme', () => {
    mockUseTheme.theme = 'dark'

    const { getByTestId } = render(<Toaster />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: 'dark'
      }),
      {}
    )
  })

  test('should use system theme when theme is system', () => {
    mockUseTheme.theme = 'system'
    mockUseTheme.systemTheme = 'dark'

    const { getByTestId } = render(<Toaster />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: 'dark'
      }),
      {}
    )
  })

  test('should fallback to light theme when system theme is undefined', () => {
    mockUseTheme.theme = 'system'
    mockUseTheme.systemTheme = undefined

    const { getByTestId } = render(<Toaster />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: 'light'
      }),
      {}
    )
  })

  test('should pass additional props to underlying Toaster', () => {
    const customProps = {
      position: 'top-right' as const,
      expand: true,
      richColors: true
    }

    const { getByTestId } = render(<Toaster {...customProps} />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: 'light',
        position: 'top-right',
        expand: true,
        richColors: true
      }),
      {}
    )
  })

  test('should handle custom className', () => {
    const { getByTestId } = render(<Toaster className="custom-toaster" />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'custom-toaster'
      }),
      {}
    )
  })

  test('should handle toastOptions', () => {
    const toastOptions = {
      style: { background: 'red' },
      className: 'toast-class',
      duration: 5000
    }

    const { getByTestId } = render(<Toaster toastOptions={toastOptions} />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        toastOptions
      }),
      {}
    )
  })

  test('should handle all theme values correctly', () => {
    const themeValues = ['light', 'dark', 'system', undefined, null, '']

    themeValues.forEach((themeValue) => {
      jest.clearAllMocks()
      mockUseTheme.theme = themeValue as any
      mockUseTheme.systemTheme = 'light'

      render(<Toaster />)

      let expectedTheme = 'light' // default fallback

      if (themeValue === 'light' || themeValue === 'dark') {
        expectedTheme = themeValue
      } else if (themeValue === 'system') {
        expectedTheme = mockUseTheme.systemTheme || 'light'
      }

      expect(mockToaster).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: expectedTheme
        }),
        {}
      )
    })
  })

  test('should handle missing useTheme hook gracefully', () => {
    const originalUseTheme = require('next-themes').useTheme

    // Mock useTheme to return undefined/null
    require('next-themes').useTheme = jest.fn(() => ({
      theme: undefined,
      systemTheme: undefined
    }))

    const { getByTestId } = render(<Toaster />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: 'light' // Should fallback to light
      }),
      {}
    )

    // Restore original
    require('next-themes').useTheme = originalUseTheme
  })

  test('should render without crashing when no props provided', () => {
    const { getByTestId } = render(<Toaster />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: expect.any(String)
      }),
      {}
    )
  })

  test('should handle theme change reactively', () => {
    mockUseTheme.theme = 'light'

    const { rerender, getByTestId } = render(<Toaster />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenLastCalledWith(
      expect.objectContaining({
        theme: 'light'
      }),
      {}
    )

    // Change theme
    mockUseTheme.theme = 'dark'

    rerender(<Toaster />)

    expect(mockToaster).toHaveBeenLastCalledWith(
      expect.objectContaining({
        theme: 'dark'
      }),
      {}
    )
  })

  test('should preserve theme property when theme is explicitly passed', () => {
    const { getByTestId } = render(<Toaster theme="dark" />)

    expect(getByTestId('sonner-toaster')).toBeInTheDocument()
    expect(mockToaster).toHaveBeenCalledWith(
      expect.objectContaining({
        theme: 'dark'
      }),
      {}
    )
  })
})