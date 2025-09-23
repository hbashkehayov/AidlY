'use client'

import { Select } from '@/components/ui/select'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { X } from 'lucide-react'

interface CalendarFiltersProps {
  filters: {
    teamId: string | 'all'
    employeeId: string | 'all'
    leaveType: string | 'all'
  }
  onFiltersChange: (filters: any) => void
  teams: Array<{ id: string; name: string }>
  employees: Array<{ id: string; full_name: string; team_id: string }>
  currentUser?: {
    id: string
    role: 'admin' | 'employee' | 'team_leader' | 'accountant'
    team_id?: string
  }
}

export function CalendarFilters({
  filters,
  onFiltersChange,
  teams,
  employees,
  currentUser
}: CalendarFiltersProps) {
  
  const handleFilterChange = (key: string, value: string) => {
    const newFilters = { ...filters, [key]: value }
    
    // Reset employee filter if team changes
    if (key === 'teamId' && value !== 'all') {
      newFilters.employeeId = 'all'
    }
    
    onFiltersChange(newFilters)
  }

  const clearFilters = () => {
    onFiltersChange({
      teamId: 'all',
      employeeId: 'all',
      leaveType: 'all'
    })
  }

  const getFilteredEmployees = () => {
    if (filters.teamId === 'all') {
      return employees
    }
    return employees.filter(emp => emp.team_id === filters.teamId)
  }

  const hasActiveFilters = filters.teamId !== 'all' || filters.employeeId !== 'all' || filters.leaveType !== 'all'

  // Determine which filters should be shown based on user role
  const showTeamFilter = currentUser?.role === 'admin' || currentUser?.role === 'accountant'
  const showEmployeeFilter = currentUser?.role !== 'employee' // Hide for employees since they only see themselves
  const showLeaveTypeFilter = true // All roles can filter by leave type

  // If no filters should be shown, don't render the component
  if (!showTeamFilter && !showEmployeeFilter && !showLeaveTypeFilter) {
    return null
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Filters</h3>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="text-gray-500 hover:text-gray-700"
          >
            <X className="h-4 w-4 mr-2" />
            Clear All
          </Button>
        )}
      </div>

      <div className={`grid grid-cols-1 gap-4 ${
        [showTeamFilter, showEmployeeFilter, showLeaveTypeFilter].filter(Boolean).length === 3 
          ? 'md:grid-cols-3' 
          : [showTeamFilter, showEmployeeFilter, showLeaveTypeFilter].filter(Boolean).length === 2
            ? 'md:grid-cols-2'
            : ''
      }`}>
        {/* Team Filter - Only for admins and accountants */}
        {showTeamFilter && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">
              Team
            </label>
            <select
              value={filters.teamId}
              onChange={(e) => handleFilterChange('teamId', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">All Teams</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Employee Filter - For admins, accountants, and team leaders */}
        {showEmployeeFilter && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">
              {currentUser?.role === 'team_leader' ? 'Team Member' : 'Employee'}
            </label>
            <select
              value={filters.employeeId}
              onChange={(e) => handleFilterChange('employeeId', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">
                {currentUser?.role === 'team_leader' ? 'All Team Members' : 'All Employees'}
              </option>
              {getFilteredEmployees().map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.full_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Leave Type Filter - Available to all roles */}
        {showLeaveTypeFilter && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">
              Leave Type
            </label>
            <select
              value={filters.leaveType}
              onChange={(e) => handleFilterChange('leaveType', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">All Types</option>
              <option value="paid">Paid Leave</option>
              <option value="unpaid">Unpaid Leave</option>
              <option value="sick">Sick Leave</option>
            </select>
          </div>
        )}
      </div>

      {/* Active Filters Display */}
      {hasActiveFilters && (
        <div className="mt-4 pt-4 border-t">
          <div className="flex flex-wrap gap-2">
            {filters.teamId !== 'all' && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-blue-100 text-blue-800">
                Team: {teams.find(t => t.id === filters.teamId)?.name}
                <button
                  onClick={() => handleFilterChange('teamId', 'all')}
                  className="ml-1 text-blue-600 hover:text-blue-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            
            {filters.employeeId !== 'all' && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-green-100 text-green-800">
                Employee: {employees.find(e => e.id === filters.employeeId)?.full_name}
                <button
                  onClick={() => handleFilterChange('employeeId', 'all')}
                  className="ml-1 text-green-600 hover:text-green-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            
            {filters.leaveType !== 'all' && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-purple-100 text-purple-800">
                Type: {
                  filters.leaveType === 'paid' ? 'Paid Leave' :
                  filters.leaveType === 'unpaid' ? 'Unpaid Leave' :
                  filters.leaveType === 'sick' ? 'Sick Leave' : 
                  filters.leaveType
                }
                <button
                  onClick={() => handleFilterChange('leaveType', 'all')}
                  className="ml-1 text-purple-600 hover:text-purple-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}