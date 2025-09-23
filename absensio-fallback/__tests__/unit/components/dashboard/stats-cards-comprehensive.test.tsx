import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { StatsCards } from '@/components/dashboard/stats-cards'

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  Calendar: () => <span data-testid="calendar-icon">📅</span>,
  Users: () => <span data-testid="users-icon">👥</span>,
  Clock: () => <span data-testid="clock-icon">⏰</span>,
  CheckCircle: () => <span data-testid="check-circle-icon">✅</span>,
}))

describe('StatsCards', () => {
  const mockStats = {
    totalEmployees: 25,
    pendingRequests: 5,
    approvedThisMonth: 12,
    onLeaveToday: 3,
    leaveBalance: 18,
    teamMembers: 8
  }

  describe('Admin Role', () => {
    test('should render admin stats cards correctly', () => {
      render(<StatsCards stats={mockStats} userRole="admin" />)

      // Check all admin cards are present
      expect(screen.getByText('Total Employees')).toBeInTheDocument()
      expect(screen.getByText('25')).toBeInTheDocument()
      expect(screen.getByText('Active employees')).toBeInTheDocument()

      expect(screen.getByText('Pending Requests')).toBeInTheDocument()
      expect(screen.getByText('5')).toBeInTheDocument()
      expect(screen.getByText('Awaiting approval')).toBeInTheDocument()

      expect(screen.getByText('Approved This Month')).toBeInTheDocument()
      expect(screen.getByText('12')).toBeInTheDocument()
      expect(screen.getByText('This month')).toBeInTheDocument()

      expect(screen.getByText('On Leave Today')).toBeInTheDocument()
      expect(screen.getByText('3')).toBeInTheDocument()
      expect(screen.getByText('Currently away')).toBeInTheDocument()

      // Check icons are present
      expect(screen.getByTestId('users-icon')).toBeInTheDocument()
      expect(screen.getByTestId('clock-icon')).toBeInTheDocument()
      expect(screen.getByTestId('check-circle-icon')).toBeInTheDocument()
      expect(screen.getByTestId('calendar-icon')).toBeInTheDocument()
    })

    test('should handle missing stats for admin role', () => {
      render(<StatsCards stats={{}} userRole="admin" />)

      // Should show 0 for missing values
      expect(screen.getByText('Total Employees')).toBeInTheDocument()
      expect(screen.getByText('0')).toBeInTheDocument()

      expect(screen.getByText('Pending Requests')).toBeInTheDocument()
      expect(screen.getAllByText('0')).toHaveLength(4) // All cards should show 0
    })

    test('should handle partial stats for admin role', () => {
      const partialStats = {
        totalEmployees: 30,
        pendingRequests: 2
        // missing approvedThisMonth and onLeaveToday
      }

      render(<StatsCards stats={partialStats} userRole="admin" />)

      expect(screen.getByText('30')).toBeInTheDocument()
      expect(screen.getByText('2')).toBeInTheDocument()
      expect(screen.getAllByText('0')).toHaveLength(2) // Missing stats should show 0
    })
  })

  describe('Team Leader Role', () => {
    test('should render team leader stats for team_lead role', () => {
      render(<StatsCards stats={mockStats} userRole="team_lead" />)

      expect(screen.getByText('Team Members')).toBeInTheDocument()
      expect(screen.getByText('8')).toBeInTheDocument()
      expect(screen.getByText('In your team')).toBeInTheDocument()

      expect(screen.getByText('Pending Requests')).toBeInTheDocument()
      expect(screen.getByText('5')).toBeInTheDocument()
      expect(screen.getByText('Team requests')).toBeInTheDocument()

      expect(screen.getByText('On Leave Today')).toBeInTheDocument()
      expect(screen.getByText('3')).toBeInTheDocument()
      expect(screen.getByText('Team members away')).toBeInTheDocument()

      // Should not show total employees (admin-only card)
      expect(screen.queryByText('Total Employees')).not.toBeInTheDocument()
      expect(screen.queryByText('Active employees')).not.toBeInTheDocument()
    })

    test('should render team leader stats for team_leader role', () => {
      render(<StatsCards stats={mockStats} userRole="team_leader" />)

      expect(screen.getByText('Team Members')).toBeInTheDocument()
      expect(screen.getByText('8')).toBeInTheDocument()
      expect(screen.getByText('In your team')).toBeInTheDocument()

      expect(screen.getByText('Pending Requests')).toBeInTheDocument()
      expect(screen.getByText('On Leave Today')).toBeInTheDocument()
    })

    test('should handle missing team stats', () => {
      render(<StatsCards stats={{}} userRole="team_lead" />)

      expect(screen.getByText('Team Members')).toBeInTheDocument()
      expect(screen.getAllByText('0')).toHaveLength(3) // All team leader cards should show 0
    })
  })

  describe('Employee Role', () => {
    test('should render employee stats', () => {
      render(<StatsCards stats={mockStats} userRole="employee" />)

      expect(screen.getByText('Leave Balance')).toBeInTheDocument()
      expect(screen.getByText('18')).toBeInTheDocument()
      expect(screen.getByText('Days remaining')).toBeInTheDocument()

      expect(screen.getByText('Pending Requests')).toBeInTheDocument()
      expect(screen.getByText('5')).toBeInTheDocument()
      expect(screen.getByText('Your requests')).toBeInTheDocument()

      // Should not show admin or team leader cards
      expect(screen.queryByText('Total Employees')).not.toBeInTheDocument()
      expect(screen.queryByText('Team Members')).not.toBeInTheDocument()
    })

    test('should handle missing employee stats', () => {
      render(<StatsCards stats={{}} userRole="employee" />)

      expect(screen.getByText('Leave Balance')).toBeInTheDocument()
      expect(screen.getAllByText('0')).toHaveLength(2)
    })
  })

  describe('Default/Unknown Role', () => {
    test('should render default cards for unknown role', () => {
      render(<StatsCards stats={mockStats} userRole="unknown_role" />)

      expect(screen.getByText('Leave Balance')).toBeInTheDocument()
      expect(screen.getByText('18')).toBeInTheDocument()

      expect(screen.getByText('Pending Requests')).toBeInTheDocument()
      expect(screen.getByText('5')).toBeInTheDocument()
    })

    test('should render default cards when role is undefined', () => {
      render(<StatsCards stats={mockStats} />)

      expect(screen.getByText('Leave Balance')).toBeInTheDocument()
      expect(screen.getByText('18')).toBeInTheDocument()

      expect(screen.getByText('Pending Requests')).toBeInTheDocument()
      expect(screen.getByText('5')).toBeInTheDocument()
    })
  })

  describe('Card Structure and Styling', () => {
    test('should render proper card structure', () => {
      render(<StatsCards stats={mockStats} userRole="admin" />)

      // Should have card headers with titles
      const cardTitles = screen.getAllByRole('heading')
      expect(cardTitles.length).toBeGreaterThan(0)
    })

    test('should render icons correctly', () => {
      render(<StatsCards stats={mockStats} userRole="admin" />)

      expect(screen.getByTestId('users-icon')).toBeInTheDocument()
      expect(screen.getByTestId('clock-icon')).toBeInTheDocument()
      expect(screen.getByTestId('check-circle-icon')).toBeInTheDocument()
      expect(screen.getByTestId('calendar-icon')).toBeInTheDocument()
    })

    test('should handle large numbers in stats', () => {
      const largeStats = {
        totalEmployees: 9999,
        pendingRequests: 100,
        approvedThisMonth: 500,
        onLeaveToday: 50
      }

      render(<StatsCards stats={largeStats} userRole="admin" />)

      expect(screen.getByText('9999')).toBeInTheDocument()
      expect(screen.getByText('100')).toBeInTheDocument()
      expect(screen.getByText('500')).toBeInTheDocument()
      expect(screen.getByText('50')).toBeInTheDocument()
    })

    test('should handle zero values correctly', () => {
      const zeroStats = {
        totalEmployees: 0,
        pendingRequests: 0,
        approvedThisMonth: 0,
        onLeaveToday: 0
      }

      render(<StatsCards stats={zeroStats} userRole="admin" />)

      // Should show 0 explicitly for zero values
      expect(screen.getAllByText('0')).toHaveLength(4)
    })
  })

  describe('Role-Based Card Variations', () => {
    test('should show different descriptions based on role', () => {
      const { rerender } = render(<StatsCards stats={mockStats} userRole="admin" />)
      expect(screen.getByText('Awaiting approval')).toBeInTheDocument()

      rerender(<StatsCards stats={mockStats} userRole="team_lead" />)
      expect(screen.getByText('Team requests')).toBeInTheDocument()

      rerender(<StatsCards stats={mockStats} userRole="employee" />)
      expect(screen.getByText('Your requests')).toBeInTheDocument()
    })

    test('should show role-specific cards only', () => {
      const { rerender } = render(<StatsCards stats={mockStats} userRole="admin" />)

      // Admin should see all system stats
      expect(screen.getByText('Total Employees')).toBeInTheDocument()
      expect(screen.queryByText('Team Members')).not.toBeInTheDocument()
      expect(screen.queryByText('Leave Balance')).not.toBeInTheDocument()

      rerender(<StatsCards stats={mockStats} userRole="team_lead" />)

      // Team lead should see team stats
      expect(screen.queryByText('Total Employees')).not.toBeInTheDocument()
      expect(screen.getByText('Team Members')).toBeInTheDocument()
      expect(screen.queryByText('Leave Balance')).not.toBeInTheDocument()

      rerender(<StatsCards stats={mockStats} userRole="employee" />)

      // Employee should see personal stats
      expect(screen.queryByText('Total Employees')).not.toBeInTheDocument()
      expect(screen.queryByText('Team Members')).not.toBeInTheDocument()
      expect(screen.getByText('Leave Balance')).toBeInTheDocument()
    })
  })

  describe('Accessibility', () => {
    test('should have accessible card structure', () => {
      render(<StatsCards stats={mockStats} userRole="admin" />)

      const headings = screen.getAllByRole('heading')
      expect(headings.length).toBeGreaterThanOrEqual(4)

      headings.forEach(heading => {
        expect(heading).toBeInTheDocument()
      })
    })

    test('should provide meaningful content for screen readers', () => {
      render(<StatsCards stats={mockStats} userRole="admin" />)

      // Each stat should be clearly labeled
      expect(screen.getByText('Total Employees')).toBeInTheDocument()
      expect(screen.getByText('25')).toBeInTheDocument()
      expect(screen.getByText('Active employees')).toBeInTheDocument()
    })
  })
})