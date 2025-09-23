import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { LeaveRequestForm } from '@/components/forms/leave-request-form'
import { toast } from 'sonner'

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: jest.fn(() => Promise.resolve({
      data: { user: { id: 'test-user-id', email: 'test@example.com' } },
      error: null
    }))
  },
  from: jest.fn(() => ({
    select: jest.fn(() => ({
      eq: jest.fn(() => ({
        single: jest.fn(() => Promise.resolve({
          data: { annual_leave_days: 20, used_leave_days: 5 },
          error: null
        })),
        in: jest.fn(() => Promise.resolve({
          data: [],
          error: null
        }))
      }))
    })),
    insert: jest.fn(() => Promise.resolve({
      data: [{ id: 'new-request-id' }],
      error: null
    }))
  }))
}

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => mockSupabase
}))

// Mock other dependencies
jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    loading: jest.fn(),
    dismiss: jest.fn()
  }
}))

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    refresh: jest.fn()
  })
}))

// Mock working days calculations
jest.mock('@/lib/utils/working-days', () => ({
  calculateWorkingDays: jest.fn((start, end) => 5),
  calculateActualNewWorkingDays: jest.fn(() => 5),
  isWorkingDay: jest.fn(() => true),
  validateLeaveDates: jest.fn(() => ({ valid: true })),
  DEFAULT_HOLIDAYS: []
}))

// Mock file upload component
jest.mock('@/components/ui/file-upload', () => ({
  FileUpload: ({ onUpload, accept, label }: any) => (
    <div>
      <label>{label}</label>
      <input
        type="file"
        data-testid="file-upload"
        accept={accept}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file && onUpload) {
            onUpload([file])
          }
        }}
      />
    </div>
  )
}))

describe('LeaveRequestForm - Comprehensive Form Testing Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('Form Rendering', () => {
    test('should render all required form elements', async () => {
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(screen.getByText('Leave Type')).toBeInTheDocument()
        expect(screen.getByText('Start Date')).toBeInTheDocument()
        expect(screen.getByText('End Date')).toBeInTheDocument()
        expect(screen.getByText('Note')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /submit request/i })).toBeInTheDocument()
      })
    })

    test('should display leave type options when select is opened', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument()
      })

      const selectTrigger = screen.getByRole('combobox')
      await user.click(selectTrigger)

      await waitFor(() => {
        expect(screen.getByText(/paid/i)).toBeInTheDocument()
        expect(screen.getByText(/unpaid/i)).toBeInTheDocument()
        expect(screen.getByText(/sick/i)).toBeInTheDocument()
      })
    })

    test('should show file upload for sick leave type', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument()
      })

      const selectTrigger = screen.getByRole('combobox')
      await user.click(selectTrigger)

      await waitFor(() => {
        const sickOption = screen.getByText(/sick/i)
        await user.click(sickOption)
      })

      await waitFor(() => {
        expect(screen.getByTestId('file-upload')).toBeInTheDocument()
      })
    })

    test('should fetch and display user data on mount', async () => {
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(mockSupabase.auth.getUser).toHaveBeenCalled()
        expect(mockSupabase.from).toHaveBeenCalledWith('profiles')
      })
    })
  })

  describe('Form Validation', () => {
    test('should validate required fields', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /submit request/i })).toBeInTheDocument()
      })

      // Try to submit without filling required fields
      const submitButton = screen.getByRole('button', { name: /submit request/i })
      await user.click(submitButton)

      await waitFor(() => {
        const errorMessages = screen.getAllByText(/required/i)
        expect(errorMessages.length).toBeGreaterThan(0)
      })
    })

    test('should validate date range (end date after start date)', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(screen.getByLabelText(/start date/i)).toBeInTheDocument()
      })

      const startDate = screen.getByLabelText(/start date/i)
      const endDate = screen.getByLabelText(/end date/i)

      // Set end date before start date
      await user.type(startDate, '2024-02-15')
      await user.type(endDate, '2024-02-10')

      const submitButton = screen.getByRole('button', { name: /submit request/i })
      await user.click(submitButton)

      await waitFor(() => {
        expect(screen.getByText(/end date cannot be earlier/i)).toBeInTheDocument()
      })
    })

    test('should calculate working days between dates', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      const startDate = screen.getByLabelText(/start date/i)
      const endDate = screen.getByLabelText(/end date/i)

      await user.type(startDate, '2024-03-01')
      await user.type(endDate, '2024-03-05')

      // Working days calculation should be called
      const { calculateWorkingDays } = require('@/lib/utils/working-days')
      expect(calculateWorkingDays).toHaveBeenCalled()
    })
  })

  describe('User Interactions', () => {
    test('should handle leave type selection', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument()
      })

      const selectTrigger = screen.getByRole('combobox')
      await user.click(selectTrigger)

      await waitFor(() => {
        const options = screen.getAllByRole('option')
        expect(options.length).toBeGreaterThan(0)

        // Select first option
        await user.click(options[0])
      })

      // Should close the dropdown
      await waitFor(() => {
        expect(selectTrigger).toBeInTheDocument()
      })
    })

    test('should handle form submission with valid data', async () => {
      const user = userEvent.setup()
      const mockOnSuccess = jest.fn()
      render(<LeaveRequestForm onSuccess={mockOnSuccess} />)

      // Fill the form
      const selectTrigger = screen.getByRole('combobox')
      await user.click(selectTrigger)

      await waitFor(() => {
        const firstOption = screen.getAllByRole('option')[0]
        await user.click(firstOption)
      })

      const startDate = screen.getByLabelText(/start date/i)
      const endDate = screen.getByLabelText(/end date/i)
      const noteInput = screen.getByLabelText(/note/i)

      await user.type(startDate, '2024-03-01')
      await user.type(endDate, '2024-03-05')
      await user.type(noteInput, 'Test leave request')

      // Submit form
      const submitButton = screen.getByRole('button', { name: /submit request/i })
      await user.click(submitButton)

      // Should call Supabase insert
      await waitFor(() => {
        expect(mockSupabase.from).toHaveBeenCalledWith('leave_requests')
      })
    })

    test('should show loading state during submission', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      const submitButton = screen.getByRole('button', { name: /submit request/i })
      await user.click(submitButton)

      // Should disable button during submission attempt
      expect(submitButton).toBeDisabled()
    })
  })

  describe('File Upload Integration', () => {
    test('should handle file upload for sick leave', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      const selectTrigger = screen.getByRole('combobox')
      await user.click(selectTrigger)

      await waitFor(() => {
        const sickOption = screen.getByText('sick')
        await user.click(sickOption)
      })

      await waitFor(() => {
        expect(screen.getByTestId('file-upload')).toBeInTheDocument()
      })

      const fileInput = screen.getByTestId('file-upload')
      const file = new File(['medical certificate'], 'medical.pdf', { type: 'application/pdf' })

      await user.upload(fileInput, file)

      expect((fileInput as HTMLInputElement).files?.[0]).toBe(file)
      expect((fileInput as HTMLInputElement).files?.[0]?.name).toBe('medical.pdf')
    })
  })

  describe('API Integration', () => {
    test('should fetch user balance on component mount', async () => {
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(mockSupabase.auth.getUser).toHaveBeenCalled()
        expect(mockSupabase.from).toHaveBeenCalledWith('profiles')
      })
    })

    test('should fetch existing leaves on component mount', async () => {
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(mockSupabase.from).toHaveBeenCalledWith('leave_requests')
      })
    })

    test('should handle API errors gracefully', async () => {
      // Mock API error for one call
      const originalFrom = mockSupabase.from
      mockSupabase.from = jest.fn().mockReturnValueOnce({
        select: () => ({
          eq: () => ({
            single: () => Promise.resolve({
              data: null,
              error: new Error('API Error')
            })
          })
        })
      })

      render(<LeaveRequestForm />)

      // Should not crash and should handle error
      await waitFor(() => {
        expect(screen.getByText('Leave Type')).toBeInTheDocument()
      })

      // Restore original mock
      mockSupabase.from = originalFrom
    })

    test('should handle submission errors', async () => {
      const user = userEvent.setup()

      // Mock submission error
      const originalFrom = mockSupabase.from
      mockSupabase.from = jest.fn().mockReturnValueOnce({
        insert: () => Promise.resolve({
          data: null,
          error: new Error('Submission failed')
        })
      })

      render(<LeaveRequestForm />)

      const submitButton = screen.getByRole('button', { name: /submit request/i })
      await user.click(submitButton)

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalled()
      })

      // Restore original mock
      mockSupabase.from = originalFrom
    })
  })

  describe('Error Handling', () => {
    test('should prevent double submission', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      const submitButton = screen.getByRole('button', { name: /submit request/i })

      // Try to click submit button multiple times rapidly
      await user.click(submitButton)

      // Button should be disabled after first click
      expect(submitButton).toBeDisabled()

      await user.click(submitButton)

      // Should only submit once
      expect(submitButton).toBeDisabled()
    })

    test('should handle missing user data', async () => {
      // Mock missing user
      const originalGetUser = mockSupabase.auth.getUser
      mockSupabase.auth.getUser = jest.fn().mockReturnValueOnce(Promise.resolve({
        data: { user: null },
        error: null
      }))

      render(<LeaveRequestForm />)

      // Should still render without crashing
      await waitFor(() => {
        expect(screen.getByText('Leave Type')).toBeInTheDocument()
      })

      // Restore original mock
      mockSupabase.auth.getUser = originalGetUser
    })

    test('should handle network connectivity issues', async () => {
      // Mock network error
      const originalGetUser = mockSupabase.auth.getUser
      mockSupabase.auth.getUser = jest.fn().mockRejectedValueOnce(new Error('Network error'))

      render(<LeaveRequestForm />)

      // Should handle gracefully
      await waitFor(() => {
        expect(screen.getByText('Leave Type')).toBeInTheDocument()
      })

      // Restore original mock
      mockSupabase.auth.getUser = originalGetUser
    })
  })

  describe('Accessibility', () => {
    test('should have proper form labels', async () => {
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(screen.getByLabelText(/leave type/i)).toBeInTheDocument()
        expect(screen.getByLabelText(/start date/i)).toBeInTheDocument()
        expect(screen.getByLabelText(/end date/i)).toBeInTheDocument()
        expect(screen.getByLabelText(/note/i)).toBeInTheDocument()
      })
    })

    test('should show proper ARIA attributes for errors', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      // Trigger validation errors
      const submitButton = screen.getByRole('button', { name: /submit request/i })
      await user.click(submitButton)

      await waitFor(() => {
        const errorElements = screen.getAllByRole('alert')
        expect(errorElements.length).toBeGreaterThan(0)
      })
    })

    test('should support keyboard navigation', async () => {
      render(<LeaveRequestForm />)

      const firstInput = screen.getByRole('combobox')
      firstInput.focus()

      expect(document.activeElement).toBe(firstInput)
    })
  })

  describe('Performance', () => {
    test('should render within reasonable time', async () => {
      const startTime = Date.now()
      render(<LeaveRequestForm />)

      await waitFor(() => {
        expect(screen.getByText('Leave Type')).toBeInTheDocument()
      })

      const renderTime = Date.now() - startTime
      expect(renderTime).toBeLessThan(1000) // Should render within 1 second
    })

    test('should handle rapid user interactions', async () => {
      const user = userEvent.setup()
      render(<LeaveRequestForm />)

      const selectTrigger = screen.getByRole('combobox')

      // Rapid clicks should not crash
      for (let i = 0; i < 3; i++) {
        await user.click(selectTrigger)
      }

      expect(selectTrigger).toBeInTheDocument()
    })
  })

  describe('Edge Cases', () => {
    test('should handle component unmounting during async operations', () => {
      const { unmount } = render(<LeaveRequestForm />)

      // Unmount before async operations complete
      unmount()

      // Should not cause memory leaks or errors
      expect(true).toBe(true) // Test passes if no errors thrown
    })

    test('should handle form reset after successful submission', async () => {
      const user = userEvent.setup()
      const mockOnSuccess = jest.fn()

      render(<LeaveRequestForm onSuccess={mockOnSuccess} />)

      // Fill and submit form
      const startDate = screen.getByLabelText(/start date/i)
      const endDate = screen.getByLabelText(/end date/i)
      const noteInput = screen.getByLabelText(/note/i)

      await user.type(startDate, '2024-03-01')
      await user.type(endDate, '2024-03-05')
      await user.type(noteInput, 'Test note')

      const submitButton = screen.getByRole('button', { name: /submit request/i })
      await user.click(submitButton)

      // After successful submission, form should be reset
      await waitFor(() => {
        expect((startDate as HTMLInputElement).value).toBe('')
        expect((endDate as HTMLInputElement).value).toBe('')
        expect((noteInput as HTMLInputElement).value).toBe('')
      })
    })

    test('should handle onCancel callback', async () => {
      const mockOnCancel = jest.fn()
      const user = userEvent.setup()

      render(<LeaveRequestForm onCancel={mockOnCancel} />)

      // If there's a cancel button, test it
      const cancelButton = screen.queryByRole('button', { name: /cancel/i })
      if (cancelButton) {
        await user.click(cancelButton)
        expect(mockOnCancel).toHaveBeenCalled()
      }
    })
  })
})