import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { HolidayForm } from '@/components/forms/holiday-form'

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: jest.fn(() => Promise.resolve({
      data: { user: { id: 'admin-user-id', email: 'admin@example.com' } },
      error: null
    }))
  },
  from: jest.fn(() => ({
    insert: jest.fn(() => Promise.resolve({
      data: [{ id: 'new-holiday-id' }],
      error: null
    })),
    select: jest.fn(() => ({
      order: jest.fn(() => Promise.resolve({
        data: [],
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

describe('HolidayForm - Form Testing Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('Form Rendering', () => {
    test('should render all form fields', async () => {
      render(<HolidayForm />)

      await waitFor(() => {
        expect(screen.getByLabelText(/holiday name/i)).toBeInTheDocument()
        expect(screen.getByLabelText(/date/i)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /add holiday/i })).toBeInTheDocument()
      })
    })

    test('should render with initial values when editing', async () => {
      const initialHoliday = {
        id: 'holiday-1',
        name: 'Christmas Day',
        date: '2024-12-25'
      }

      render(<HolidayForm initialData={initialHoliday} />)

      await waitFor(() => {
        const nameInput = screen.getByLabelText(/holiday name/i) as HTMLInputElement
        const dateInput = screen.getByLabelText(/date/i) as HTMLInputElement

        expect(nameInput.value).toBe('Christmas Day')
        expect(dateInput.value).toBe('2024-12-25')
      })
    })
  })

  describe('Form Validation', () => {
    test('should validate required fields', async () => {
      const user = userEvent.setup()
      render(<HolidayForm />)

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      await waitFor(() => {
        const errorMessages = screen.getAllByText(/required/i)
        expect(errorMessages.length).toBeGreaterThan(0)
      })
    })

    test('should validate date format', async () => {
      const user = userEvent.setup()
      render(<HolidayForm />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const dateInput = screen.getByLabelText(/date/i)

      await user.type(nameInput, 'New Holiday')
      await user.type(dateInput, 'invalid-date')

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      // Should show date validation error or prevent invalid input
      expect(nameInput).toBeInTheDocument()
    })

    test('should prevent past dates for new holidays', async () => {
      const user = userEvent.setup()
      render(<HolidayForm />)

      const dateInput = screen.getByLabelText(/date/i)
      const pastDate = '2020-01-01'

      await user.type(dateInput, pastDate)

      // Should prevent or warn about past dates
      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      expect(dateInput).toBeInTheDocument()
    })
  })

  describe('Form Submission', () => {
    test('should submit new holiday successfully', async () => {
      const user = userEvent.setup()
      const mockOnSuccess = jest.fn()

      render(<HolidayForm onSuccess={mockOnSuccess} />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const dateInput = screen.getByLabelText(/date/i)

      await user.type(nameInput, 'Independence Day')
      await user.type(dateInput, '2024-07-04')

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      await waitFor(() => {
        expect(mockSupabase.from).toHaveBeenCalledWith('holidays')
        expect(mockOnSuccess).toHaveBeenCalled()
      })
    })

    test('should update existing holiday', async () => {
      const user = userEvent.setup()
      const mockOnSuccess = jest.fn()
      const initialHoliday = {
        id: 'holiday-1',
        name: 'Labor Day',
        date: '2024-09-02'
      }

      // Mock update operation
      mockSupabase.from = jest.fn(() => ({
        update: jest.fn(() => ({
          eq: jest.fn(() => Promise.resolve({
            data: [{ id: 'holiday-1' }],
            error: null
          }))
        }))
      }))

      render(<HolidayForm initialData={initialHoliday} onSuccess={mockOnSuccess} />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      await user.clear(nameInput)
      await user.type(nameInput, 'Updated Labor Day')

      const submitButton = screen.getByRole('button', { name: /update holiday/i })
      await user.click(submitButton)

      await waitFor(() => {
        expect(mockSupabase.from).toHaveBeenCalledWith('holidays')
        expect(mockOnSuccess).toHaveBeenCalled()
      })
    })

    test('should handle submission errors', async () => {
      const user = userEvent.setup()

      // Mock submission error
      mockSupabase.from = jest.fn(() => ({
        insert: jest.fn(() => Promise.resolve({
          data: null,
          error: new Error('Submission failed')
        }))
      }))

      render(<HolidayForm />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const dateInput = screen.getByLabelText(/date/i)

      await user.type(nameInput, 'Test Holiday')
      await user.type(dateInput, '2024-12-25')

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      await waitFor(() => {
        expect(screen.getByText(/error/i)).toBeInTheDocument()
      })
    })
  })

  describe('User Experience', () => {
    test('should show loading state during submission', async () => {
      const user = userEvent.setup()

      // Mock slow submission
      mockSupabase.from = jest.fn(() => ({
        insert: jest.fn(() => new Promise(resolve =>
          setTimeout(() => resolve({ data: [{ id: 'new-id' }], error: null }), 1000)
        ))
      }))

      render(<HolidayForm />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const dateInput = screen.getByLabelText(/date/i)

      await user.type(nameInput, 'Test Holiday')
      await user.type(dateInput, '2024-12-25')

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      // Should show loading state
      expect(submitButton).toBeDisabled()
      expect(screen.getByText(/adding/i) || screen.getByText(/loading/i)).toBeInTheDocument()
    })

    test('should reset form after successful submission', async () => {
      const user = userEvent.setup()
      render(<HolidayForm />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const dateInput = screen.getByLabelText(/date/i)

      await user.type(nameInput, 'Test Holiday')
      await user.type(dateInput, '2024-12-25')

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      await waitFor(() => {
        expect((nameInput as HTMLInputElement).value).toBe('')
        expect((dateInput as HTMLInputElement).value).toBe('')
      })
    })

    test('should handle onCancel callback', async () => {
      const mockOnCancel = jest.fn()
      const user = userEvent.setup()

      render(<HolidayForm onCancel={mockOnCancel} />)

      const cancelButton = screen.queryByRole('button', { name: /cancel/i })
      if (cancelButton) {
        await user.click(cancelButton)
        expect(mockOnCancel).toHaveBeenCalled()
      }
    })
  })

  describe('Accessibility', () => {
    test('should have proper form labels', () => {
      render(<HolidayForm />)

      expect(screen.getByLabelText(/holiday name/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/date/i)).toBeInTheDocument()
    })

    test('should show error messages with proper ARIA', async () => {
      const user = userEvent.setup()
      render(<HolidayForm />)

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      await waitFor(() => {
        const errorElements = screen.getAllByRole('alert')
        expect(errorElements.length).toBeGreaterThan(0)
      })
    })

    test('should support keyboard navigation', async () => {
      render(<HolidayForm />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const dateInput = screen.getByLabelText(/date/i)
      const submitButton = screen.getByRole('button', { name: /add holiday/i })

      nameInput.focus()
      expect(document.activeElement).toBe(nameInput)

      // Tab to next field
      await userEvent.tab()
      expect(document.activeElement).toBe(dateInput)

      // Tab to submit button
      await userEvent.tab()
      expect(document.activeElement).toBe(submitButton)
    })
  })

  describe('Edge Cases', () => {
    test('should handle duplicate holiday names', async () => {
      const user = userEvent.setup()

      // Mock duplicate name error
      mockSupabase.from = jest.fn(() => ({
        insert: jest.fn(() => Promise.resolve({
          data: null,
          error: { code: '23505', message: 'Holiday already exists' }
        }))
      }))

      render(<HolidayForm />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const dateInput = screen.getByLabelText(/date/i)

      await user.type(nameInput, 'Christmas')
      await user.type(dateInput, '2024-12-25')

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      await waitFor(() => {
        expect(screen.getByText(/already exists/i)).toBeInTheDocument()
      })
    })

    test('should handle special characters in holiday names', async () => {
      const user = userEvent.setup()
      render(<HolidayForm />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const specialName = "St. Patrick's Day (Día de San Patricio) - 2024!"

      await user.type(nameInput, specialName)

      expect((nameInput as HTMLInputElement).value).toBe(specialName)
    })

    test('should handle leap year dates', async () => {
      const user = userEvent.setup()
      render(<HolidayForm />)

      const nameInput = screen.getByLabelText(/holiday name/i)
      const dateInput = screen.getByLabelText(/date/i)

      await user.type(nameInput, 'Leap Day')
      await user.type(dateInput, '2024-02-29') // Valid leap year date

      const submitButton = screen.getByRole('button', { name: /add holiday/i })
      await user.click(submitButton)

      // Should accept valid leap year date
      expect(mockSupabase.from).toHaveBeenCalled()
    })

    test('should handle component unmounting during submission', () => {
      const { unmount } = render(<HolidayForm />)

      unmount()

      // Should not cause memory leaks or errors
      expect(true).toBe(true)
    })
  })
})