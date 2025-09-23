/**
 * @jest-environment jsdom
 */

import React from 'react'
import { render, screen } from '@testing-library/react'
import { StatsCards } from '@/components/dashboard/stats-cards'

describe('StatsCards Component', () => {
  const mockStats = {
    totalEmployees: 50,
    pendingRequests: 3,
    approvedThisMonth: 12,
    onLeaveToday: 5,
    leaveBalance: 15,
    teamMembers: 8
  }

  test('should render admin stats cards with correct data', () => {
    render(<StatsCards stats={mockStats} userRole="admin" />)

    // Check for total employees
    expect(screen.getByText('Total Employees')).toBeInTheDocument()
    expect(screen.getByText('50')).toBeInTheDocument()

    // Check for on leave today
    expect(screen.getByText('On Leave Today')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()

    // Check for pending requests
    expect(screen.getByText('Pending Requests')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()

    // Check for approved this month
    expect(screen.getByText('Approved This Month')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
  })

  test('should render team lead stats cards', () => {
    render(<StatsCards stats={mockStats} userRole="team_lead" />)

    // Check for team members
    expect(screen.getByText('Team Members')).toBeInTheDocument()
    expect(screen.getByText('8')).toBeInTheDocument()

    // Check for pending requests
    expect(screen.getByText('Pending Requests')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  test('should render employee stats cards', () => {
    render(<StatsCards stats={mockStats} userRole="employee" />)

    // Check for leave balance
    expect(screen.getByText('Leave Balance')).toBeInTheDocument()
    expect(screen.getByText(/15/)).toBeInTheDocument()
  })

  test('should handle zero values correctly', () => {
    const zeroStats = {
      totalEmployees: 0,
      onLeaveToday: 0,
      pendingRequests: 0,
      approvedThisMonth: 0,
      leaveBalance: 0,
      teamMembers: 0
    }

    render(<StatsCards stats={zeroStats} userRole="admin" />)

    const zeroElements = screen.getAllByText('0')
    expect(zeroElements.length).toBeGreaterThan(0)
  })

  test('should handle undefined stats gracefully', () => {
    render(<StatsCards stats={{}} userRole="admin" />)

    // Should display 0 for undefined values
    const zeroElements = screen.getAllByText('0')
    expect(zeroElements.length).toBeGreaterThan(0)
  })

  test('should display correct descriptions', () => {
    render(<StatsCards stats={mockStats} userRole="admin" />)

    expect(screen.getByText('Active employees')).toBeInTheDocument()
    expect(screen.getByText('Awaiting approval')).toBeInTheDocument()
    expect(screen.getByText('This month')).toBeInTheDocument()
    expect(screen.getByText('Currently away')).toBeInTheDocument()
  })

  test('should render icons for each stat card', () => {
    const { container } = render(<StatsCards stats={mockStats} userRole="admin" />)

    // Check for SVG icons
    const icons = container.querySelectorAll('svg')
    expect(icons.length).toBeGreaterThan(0)
  })

  test('should handle accountant role', () => {
    render(<StatsCards stats={mockStats} userRole="accountant" />)

    // Accountant should see total employees and approved this month
    expect(screen.getByText('Total Employees')).toBeInTheDocument()
    expect(screen.getByText('Approved This Month')).toBeInTheDocument()
  })

  test('should render with proper Card components', () => {
    const { container } = render(<StatsCards stats={mockStats} userRole="admin" />)

    // Check for Card elements (based on the actual component structure)
    const cards = container.querySelectorAll('[class*="card"]')
    expect(cards.length).toBeGreaterThan(0)
  })
})