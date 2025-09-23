import React from 'react'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HolidayManagement } from '@/components/admin/holiday-management'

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

describe('HolidayManagement', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ holidays: [] })
    })
  })

  it('should render holiday management component', async () => {
    render(<HolidayManagement />)

    expect(screen.getByText('Holiday Management')).toBeInTheDocument()
    expect(screen.getByText('Manage holidays and public holidays for your organization')).toBeInTheDocument()

    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    })
  })

  it('should fetch holidays on mount', async () => {
    render(<HolidayManagement />)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/holidays?year=2024&country=BG')
    })
  })

  it('should handle fetch error', async () => {
    const mockToast = require('sonner').toast.error
    ;(global.fetch as jest.Mock).mockRejectedValue(new Error('API Error'))

    render(<HolidayManagement />)

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith('Failed to load holidays')
    })
  })

  it('should display holidays when loaded', async () => {
    const mockHolidays = [
      {
        id: '1',
        name: 'New Year',
        date: '2024-01-01',
        type: 'public',
        country: 'BG',
        created_at: '2024-01-01T00:00:00Z'
      }
    ]

    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ holidays: mockHolidays })
    })

    render(<HolidayManagement />)

    await waitFor(() => {
      expect(screen.getByText('New Year')).toBeInTheDocument()
      expect(screen.getByText('Jan 01, 2024')).toBeInTheDocument()
    })
  })

  it('should open add form when Add Holiday button is clicked', async () => {
    const user = userEvent.setup()
    render(<HolidayManagement />)

    await waitFor(() => {
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    })

    const addButton = screen.getByRole('button', { name: /add holiday/i })
    await user.click(addButton)

    expect(screen.getByText('Add New Holiday')).toBeInTheDocument()
  })

  it('should handle year selection change', async () => {
    const user = userEvent.setup()
    render(<HolidayManagement />)

    await waitFor(() => {
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    })

    // Find and change year selector (implementation depends on actual UI)
    const yearSelector = screen.getByDisplayValue('2024')
    await user.clear(yearSelector)
    await user.type(yearSelector, '2025')

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/holidays?year=2025&country=BG')
    })
  })

  it('should handle import from API', async () => {
    const user = userEvent.setup()
    const mockToast = require('sonner').toast.success

    ;(global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ holidays: [] })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'Holidays imported successfully', imported: 5 })
      })

    render(<HolidayManagement />)

    await waitFor(() => {
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    })

    const importButton = screen.getByRole('button', { name: /import from api/i })
    await user.click(importButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/holidays', expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }))
      expect(mockToast).toHaveBeenCalledWith('Successfully imported 5 holidays')
    })
  })

  it('should handle delete holiday', async () => {
    const user = userEvent.setup()
    const mockHolidays = [
      {
        id: '1',
        name: 'Test Holiday',
        date: '2024-06-01',
        type: 'custom',
        country: 'BG',
        created_at: '2024-01-01T00:00:00Z'
      }
    ]

    ;(global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ holidays: mockHolidays })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true })
      })

    render(<HolidayManagement />)

    await waitFor(() => {
      expect(screen.getByText('Test Holiday')).toBeInTheDocument()
    })

    const deleteButton = screen.getByRole('button', { name: /delete/i })
    await user.click(deleteButton)

    // Confirm deletion in alert dialog
    const confirmButton = screen.getByRole('button', { name: /delete/i })
    await user.click(confirmButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/holidays/1', {
        method: 'DELETE'
      })
    })
  })

  it('should filter holidays by type', async () => {
    const user = userEvent.setup()
    const mockHolidays = [
      {
        id: '1',
        name: 'Public Holiday',
        date: '2024-01-01',
        type: 'public',
        country: 'BG',
        created_at: '2024-01-01T00:00:00Z'
      },
      {
        id: '2',
        name: 'Custom Holiday',
        date: '2024-06-01',
        type: 'custom',
        country: 'BG',
        created_at: '2024-01-01T00:00:00Z'
      }
    ]

    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ holidays: mockHolidays })
    })

    render(<HolidayManagement />)

    await waitFor(() => {
      expect(screen.getByText('Public Holiday')).toBeInTheDocument()
      expect(screen.getByText('Custom Holiday')).toBeInTheDocument()
    })

    // Switch to Custom tab
    const customTab = screen.getByRole('tab', { name: /custom/i })
    await user.click(customTab)

    // Should show only custom holidays
    expect(screen.queryByText('Public Holiday')).not.toBeInTheDocument()
    expect(screen.getByText('Custom Holiday')).toBeInTheDocument()
  })

  it('should handle export holidays', async () => {
    const user = userEvent.setup()
    const mockHolidays = [
      {
        id: '1',
        name: 'Test Holiday',
        date: '2024-01-01',
        type: 'public',
        country: 'BG',
        created_at: '2024-01-01T00:00:00Z'
      }
    ]

    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ holidays: mockHolidays })
    })

    // Mock URL.createObjectURL and download
    global.URL.createObjectURL = jest.fn(() => 'blob:mock-url')
    const mockDownload = jest.fn()
    Object.defineProperty(HTMLAnchorElement.prototype, 'click', {
      value: mockDownload,
      configurable: true
    })

    render(<HolidayManagement />)

    await waitFor(() => {
      expect(screen.getByText('Test Holiday')).toBeInTheDocument()
    })

    const exportButton = screen.getByRole('button', { name: /export/i })
    await user.click(exportButton)

    expect(global.URL.createObjectURL).toHaveBeenCalled()
    expect(mockDownload).toHaveBeenCalled()
  })
})