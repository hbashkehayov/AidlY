import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LeaveManagement } from '@/components/admin/leave-management'

// Mock dependencies
jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => ({}))
}))

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn()
  }
}))

// Mock fetch
global.fetch = jest.fn()

describe('LeaveManagement', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ requests: [] })
    })
  })

  it('should render leave management component', async () => {
    render(<LeaveManagement />)

    expect(screen.getByText('Leave Management')).toBeInTheDocument()
    expect(screen.getByText('Manage leave requests and employee leave balances')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    })
  })

  it('should fetch leave requests on mount', async () => {
    render(<LeaveManagement />)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/leave-requests')
    })
  })

  it('should handle fetch error', async () => {
    const mockToast = require('sonner').toast.error
    ;(global.fetch as jest.Mock).mockRejectedValue(new Error('API Error'))

    render(<LeaveManagement />)

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith('Failed to load leave requests')
    })
  })

  it('should display leave requests when loaded', async () => {
    const mockRequests = [
      {
        id: '1',
        type: 'vacation',
        start_date: '2024-06-01',
        end_date: '2024-06-05',
        status: 'pending',
        reason: 'Summer vacation',
        profiles: {
          full_name: 'John Doe',
          email: 'john@example.com'
        }
      }
    ]

    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ requests: mockRequests })
    })

    render(<LeaveManagement />)

    await waitFor(() => {
      expect(screen.getByText('John Doe')).toBeInTheDocument()
      expect(screen.getByText('Summer vacation')).toBeInTheDocument()
      expect(screen.getByText('pending')).toBeInTheDocument()
    })
  })

  it('should filter requests by status', async () => {
    const user = userEvent.setup()
    const mockRequests = [
      {
        id: '1',
        type: 'vacation',
        start_date: '2024-06-01',
        end_date: '2024-06-05',
        status: 'pending',
        reason: 'Vacation',
        profiles: {
          full_name: 'John Doe',
          email: 'john@example.com'
        }
      },
      {
        id: '2',
        type: 'sick',
        start_date: '2024-06-10',
        end_date: '2024-06-12',
        status: 'approved',
        reason: 'Sick leave',
        profiles: {
          full_name: 'Jane Smith',
          email: 'jane@example.com'
        }
      }
    ]

    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ requests: mockRequests })
    })

    render(<LeaveManagement />)

    await waitFor(() => {
      expect(screen.getByText('John Doe')).toBeInTheDocument()
      expect(screen.getByText('Jane Smith')).toBeInTheDocument()
    })

    // Switch to Approved tab
    const approvedTab = screen.getByRole('tab', { name: /approved/i })
    await user.click(approvedTab)

    // Should show only approved requests
    expect(screen.queryByText('John Doe')).not.toBeInTheDocument()
    expect(screen.getByText('Jane Smith')).toBeInTheDocument()
  })

  it('should handle approve request', async () => {
    const user = userEvent.setup()
    const mockToast = require('sonner').toast.success
    const mockRequests = [
      {
        id: '1',
        type: 'vacation',
        start_date: '2024-06-01',
        end_date: '2024-06-05',
        status: 'pending',
        reason: 'Vacation',
        profiles: {
          full_name: 'John Doe',
          email: 'john@example.com'
        }
      }
    ]

    ;(global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ requests: mockRequests })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true })
      })

    render(<LeaveManagement />)

    await waitFor(() => {
      expect(screen.getByText('John Doe')).toBeInTheDocument()
    })

    const approveButton = screen.getByRole('button', { name: /approve/i })
    await user.click(approveButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/leave-requests/1/approve', {
        method: 'POST'
      })
      expect(mockToast).toHaveBeenCalledWith('Leave request approved')
    })
  })

  it('should handle reject request', async () => {
    const user = userEvent.setup()
    const mockToast = require('sonner').toast.success
    const mockRequests = [
      {
        id: '1',
        type: 'vacation',
        start_date: '2024-06-01',
        end_date: '2024-06-05',
        status: 'pending',
        reason: 'Vacation',
        profiles: {
          full_name: 'John Doe',
          email: 'john@example.com'
        }
      }
    ]

    ;(global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ requests: mockRequests })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true })
      })

    render(<LeaveManagement />)

    await waitFor(() => {
      expect(screen.getByText('John Doe')).toBeInTheDocument()
    })

    const rejectButton = screen.getByRole('button', { name: /reject/i })
    await user.click(rejectButton)

    // Fill in rejection reason
    const reasonInput = screen.getByPlaceholderText('Enter rejection reason...')
    await user.type(reasonInput, 'Not enough coverage')

    const confirmButton = screen.getByRole('button', { name: /confirm rejection/i })
    await user.click(confirmButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/leave-requests/1/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Not enough coverage' })
      })
      expect(mockToast).toHaveBeenCalledWith('Leave request rejected')
    })
  })
})