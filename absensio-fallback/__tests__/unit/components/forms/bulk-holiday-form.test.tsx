import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { BulkHolidayForm } from '@/components/forms/bulk-holiday-form'

// Mock router
const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  reload: jest.fn()
}

jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter
}))

// Mock crypto.randomUUID
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: jest.fn(() => 'mock-uuid-' + Date.now())
  }
})

// Mock Supabase
const mockSupabase = {
  from: jest.fn(() => ({
    select: jest.fn(() => ({
      eq: jest.fn(() => ({
        single: jest.fn(() => Promise.resolve({
          data: null,
          error: null
        })),
        lte: jest.fn(() => ({
          gte: jest.fn(() => Promise.resolve({
            data: [],
            error: null
          }))
        }))
      }))
    })),
    insert: jest.fn(() => Promise.resolve({
      data: [{ id: 'bulk-1' }, { id: 'bulk-2' }],
      error: null
    })),
    update: jest.fn(() => ({
      eq: jest.fn(() => Promise.resolve({
        data: {},
        error: null
      }))
    }))
  }))
}

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => mockSupabase
}))

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn()
  }
}))

// Mock date-fns
jest.mock('date-fns', () => ({
  format: (date: Date, formatStr: string) => {
    if (formatStr === 'yyyy-MM-dd') {
      return date.toISOString().split('T')[0]
    }
    return date.toLocaleDateString()
  }
}))

describe('BulkHolidayForm - Form Testing Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('Form Rendering', () => {
    test('should render form with initial holiday entry', async () => {
      render(<BulkHolidayForm />)

      await waitFor(() => {
        expect(screen.getByText(/Add Multiple Holidays for/)).toBeInTheDocument()
        expect(screen.getByText(/Holiday #1/)).toBeInTheDocument()
        expect(screen.getByLabelText(/Date/)).toBeInTheDocument()
        expect(screen.getByLabelText(/Holiday Name/)).toBeInTheDocument()
      })
    })

    test('should show year selector', () => {
      render(<BulkHolidayForm />)

      const yearSelect = screen.getByRole('combobox')
      expect(yearSelect).toBeInTheDocument()
    })

    test('should display quick fill button', async () => {
      render(<BulkHolidayForm />)

      expect(screen.getByText(/Quick Fill Bulgarian Holidays/)).toBeInTheDocument()
    })
  })

  describe('Holiday Entry Management', () => {
    test('should add new holiday entry', async () => {
      const user = userEvent.setup()
      render(<BulkHolidayForm />)

      const addButton = screen.getByText(/Add Another Holiday/)
      await user.click(addButton)

      await waitFor(() => {
        expect(screen.getByText(/Holiday #2/)).toBeInTheDocument()
      })
    })

    test('should remove holiday entry when multiple exist', async () => {
      const user = userEvent.setup()
      render(<BulkHolidayForm />)

      // Add another entry first
      const addButton = screen.getByText(/Add Another Holiday/)
      await user.click(addButton)

      await waitFor(() => {
        expect(screen.getByText(/Holiday #2/)).toBeInTheDocument()
      })

      // Remove the second entry
      const removeButtons = screen.getAllByRole('button', { name: '' })
      const removeButton = removeButtons.find(btn => btn.querySelector('svg'))
      if (removeButton) {
        await user.click(removeButton)
      }

      await waitFor(() => {
        expect(screen.queryByText(/Holiday #2/)).not.toBeInTheDocument()
      })
    })

    test('should update holiday entry fields', async () => {
      const user = userEvent.setup()
      render(<BulkHolidayForm />)

      const nameInput = screen.getByPlaceholderText(/Independence Day/)
      await user.type(nameInput, 'Test Holiday')

      expect(nameInput).toHaveValue('Test Holiday')
    })
  })

  describe('Quick Fill Functionality', () => {
    test('should populate Bulgarian holidays when quick fill is clicked', async () => {
      const user = userEvent.setup()
      render(<BulkHolidayForm />)

      const quickFillButton = screen.getByText(/Quick Fill Bulgarian Holidays/)
      await user.click(quickFillButton)

      await waitFor(() => {
        // Should see multiple holiday entries
        expect(screen.getByDisplayValue("New Year's Day")).toBeInTheDocument()
      })
    })
  })

  describe('Form Submission', () => {
    test('should disable submit button when no valid entries', async () => {
      render(<BulkHolidayForm />)

      const submitButton = screen.getByRole('button', { name: /Add 0 Holiday/ })
      expect(submitButton).toBeDisabled()
    })

    test('should enable submit button when valid entries exist', async () => {
      const user = userEvent.setup()
      render(<BulkHolidayForm />)

      // Fill in a holiday entry
      const nameInput = screen.getByPlaceholderText(/Independence Day/)
      const dateInput = screen.getByDisplayValue('')

      await user.type(nameInput, 'Test Holiday')
      await user.type(dateInput, '2024-12-25')

      await waitFor(() => {
        const submitButton = screen.getByRole('button', { name: /Add 1 Holiday/ })
        expect(submitButton).not.toBeDisabled()
      })
    })

    test('should handle successful submission', async () => {
      const user = userEvent.setup()
      const { toast } = require('sonner')

      render(<BulkHolidayForm />)

      // Fill in a holiday entry
      const nameInput = screen.getByPlaceholderText(/Independence Day/)
      const dateInput = screen.getByDisplayValue('')

      await user.type(nameInput, 'Test Holiday')
      await user.type(dateInput, '2024-12-25')

      const submitButton = screen.getByRole('button', { name: /Add 1 Holiday/ })
      await user.click(submitButton)

      await waitFor(() => {
        expect(mockSupabase.from).toHaveBeenCalledWith('holidays')
        expect(toast.success).toHaveBeenCalledWith('Added 1 holiday successfully')
      })
    })
  })

  describe('Navigation', () => {
    test('should call router.back when back button is clicked', async () => {
      const user = userEvent.setup()
      render(<BulkHolidayForm />)

      const backButton = screen.getByText(/Back to Calendar/)
      await user.click(backButton)

      expect(mockRouter.back).toHaveBeenCalled()
    })
  })

  describe('Accessibility', () => {
    test('should have proper ARIA labels for form fields', () => {
      render(<BulkHolidayForm />)

      expect(screen.getByLabelText(/Date/)).toBeInTheDocument()
      expect(screen.getByLabelText(/Holiday Name/)).toBeInTheDocument()
      expect(screen.getByLabelText(/Description/)).toBeInTheDocument()
    })

    test('should show validation indicators', async () => {
      render(<BulkHolidayForm />)

      // Required field indicators
      expect(screen.getByText(/Date \*/)).toBeInTheDocument()
      expect(screen.getByText(/Holiday Name \*/)).toBeInTheDocument()
    })
  })

  describe('Edge Cases', () => {
    test('should handle form submission with validation errors', async () => {
      const user = userEvent.setup()
      const { toast } = require('sonner')

      render(<BulkHolidayForm />)

      // Try to submit without filling fields - submit should be disabled
      const submitButton = screen.getByRole('button', { name: /Add 0 Holiday/ })
      expect(submitButton).toBeDisabled()
    })

    test('should handle API errors gracefully', async () => {
      const user = userEvent.setup()
      const { toast } = require('sonner')

      // Mock API error
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: null,
              error: null
            }))
          }))
        })),
        insert: jest.fn(() => Promise.resolve({
          data: null,
          error: { message: 'Database error' }
        }))
      })

      render(<BulkHolidayForm />)

      // Fill in a holiday entry
      const nameInput = screen.getByPlaceholderText(/Independence Day/)
      const dateInput = screen.getByDisplayValue('')

      await user.type(nameInput, 'Test Holiday')
      await user.type(dateInput, '2024-12-25')

      const submitButton = screen.getByRole('button', { name: /Add 1 Holiday/ })
      await user.click(submitButton)

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalled()
      })
    })

    test('should handle component unmounting during processing', async () => {
      const { unmount } = render(<BulkHolidayForm />)

      // This should not throw an error
      unmount()
      expect(true).toBe(true)
    })
  })
})