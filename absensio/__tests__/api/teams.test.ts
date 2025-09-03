// @ts-nocheck
/* eslint-disable */
import { describe, it, expect, jest, beforeEach } from '@jest/globals'
import { NextRequest } from 'next/server'
import { GET, POST } from '@/app/api/teams/route'
import { 
  createMockSupabaseClient, 
  mockUser, 
  mockProfile, 
  mockTeam,
  mockSuccessResponse,
  mockErrorResponse,
  resetMocks 
} from '../utils/supabase-mock'

// Mock dependencies
jest.mock('@/lib/supabase/server-typed', () => ({
  createClient: jest.fn()
}))

jest.mock('@/lib/auth/auth-utils', () => ({
  getUser: jest.fn()
}))

// Import the mocked modules
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

// Cast as Jest mocks
const mockCreateClient = createClient as jest.MockedFunction<typeof createClient>
const mockGetUser = getUser as jest.MockedFunction<typeof getUser>

// Mock admin user
const mockAdminUser = {
  ...mockUser,
  role: 'admin'
}

const mockAdminProfile = {
  ...mockProfile,
  role: 'admin' as const
}

describe('/api/teams', () => {
  let mocks: ReturnType<typeof createMockSupabaseClient>
  
  beforeEach(() => {
    mocks = createMockSupabaseClient()
    mockCreateClient.mockResolvedValue(mocks.mockClient)
    resetMocks(mocks)
  })

  describe('GET /api/teams', () => {
    it('should return list of teams for authenticated user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockAdminUser)
      mocks.mockQuery.order.mockResolvedValue(mockSuccessResponse([mockTeam]))

      // Create request
      const url = new URL('http://localhost:3000/api/teams')
      const request = new NextRequest(url)

      // Execute
      const response = await GET(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(200)
      expect(data.data).toEqual([mockTeam])
      expect(mocks.mockClient.from).toHaveBeenCalledWith('teams')
    })

    it('should return 401 for unauthenticated user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(null)

      // Create request
      const url = new URL('http://localhost:3000/api/teams')
      const request = new NextRequest(url)

      // Execute
      const response = await GET(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(401)
      expect(data.error).toBe('Unauthorized')
    })

    it('should include members when requested', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockAdminUser)
      mocks.mockQuery.order.mockResolvedValue(mockSuccessResponse([mockTeam]))

      // Create request with query params
      const url = new URL('http://localhost:3000/api/teams?include_members=true')
      const request = new NextRequest(url)

      // Execute
      const response = await GET(request)

      // Assertions
      expect(response.status).toBe(200)
      expect(mocks.mockClient.from).toHaveBeenCalledWith('teams')
    })

    it('should handle database errors gracefully', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockAdminUser)
      mocks.mockQuery.order.mockResolvedValue(mockErrorResponse('Database error'))

      // Create request
      const url = new URL('http://localhost:3000/api/teams')
      const request = new NextRequest(url)

      // Execute
      const response = await GET(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(500)
      expect(data.error).toBe('Database error')
    })
  })

  describe('POST /api/teams', () => {
    const validTeamData = {
      name: 'Test Team',
      description: 'A test team',
      team_leader_id: 'leader-id',
      max_on_leave: 3
    }

    it('should create team for admin user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockAdminUser)
      
      mocks.mockQuery.single
        .mockResolvedValueOnce(mockSuccessResponse(mockAdminProfile)) // Admin check
        .mockResolvedValueOnce(mockSuccessResponse({ id: 'leader-id', role: 'team_leader' })) // Leader validation
        .mockResolvedValueOnce(mockSuccessResponse(mockTeam)) // Insert result
        .mockResolvedValueOnce(mockSuccessResponse(mockProfile)) // Leader info fetch

      // Create request
      const request = new NextRequest('http://localhost:3000/api/teams', {
        method: 'POST',
        body: JSON.stringify(validTeamData),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(201)
      expect(data.data).toBeDefined()
      expect(mocks.mockQuery.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Test Team',
          description: 'A test team',
          team_leader_id: 'leader-id',
          max_on_leave: 3
        })
      )
    })

    it('should return 401 for unauthenticated user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(null)

      // Create request
      const request = new NextRequest('http://localhost:3000/api/teams', {
        method: 'POST',
        body: JSON.stringify(validTeamData),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(401)
      expect(data.error).toBe('Unauthorized')
    })

    it('should return 403 for non-admin user', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockUser)
      mocks.mockQuery.single.mockResolvedValue(mockSuccessResponse({ role: 'employee' }))

      // Create request
      const request = new NextRequest('http://localhost:3000/api/teams', {
        method: 'POST',
        body: JSON.stringify(validTeamData),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(403)
      expect(data.error).toBe('Only admins can create teams')
    })

    it('should validate required fields', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockAdminUser)
      mocks.mockQuery.single.mockResolvedValue(mockSuccessResponse(mockAdminProfile))

      // Create request with missing name
      const request = new NextRequest('http://localhost:3000/api/teams', {
        method: 'POST',
        body: JSON.stringify({ description: 'Test' }),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(400)
      expect(data.error).toBe('Team name is required')
    })

    it('should validate max_on_leave range', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockAdminUser)
      mocks.mockQuery.single.mockResolvedValue(mockSuccessResponse(mockAdminProfile))

      // Create request with invalid max_on_leave
      const request = new NextRequest('http://localhost:3000/api/teams', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Test Team',
          max_on_leave: 100 // Invalid - too high
        }),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(400)
      expect(data.error).toBe('Max on leave must be between 1 and 50')
    })

    it('should validate team leader role', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockAdminUser)
      mocks.mockQuery.single
        .mockResolvedValueOnce(mockSuccessResponse(mockAdminProfile)) // Admin check
        .mockResolvedValueOnce(mockSuccessResponse({ id: 'invalid-leader', role: 'employee' })) // Invalid leader

      // Create request
      const request = new NextRequest('http://localhost:3000/api/teams', {
        method: 'POST',
        body: JSON.stringify({
          ...validTeamData,
          team_leader_id: 'invalid-leader'
        }),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(400)
      expect(data.error).toBe('Team leader must have team_leader or admin role')
    })

    it('should handle duplicate team names', async () => {
      // Setup mocks
      mockGetUser.mockResolvedValue(mockAdminUser)
      mocks.mockQuery.single
        .mockResolvedValueOnce(mockSuccessResponse(mockAdminProfile)) // Admin check
        .mockResolvedValueOnce(mockErrorResponse('Duplicate key error', '23505')) // Insert error

      // Create request
      const request = new NextRequest('http://localhost:3000/api/teams', {
        method: 'POST',
        body: JSON.stringify(validTeamData),
        headers: { 'Content-Type': 'application/json' }
      })

      // Execute
      const response = await POST(request)
      const data = await response.json()

      // Assertions
      expect(response.status).toBe(409)
      expect(data.error).toBe('Team name already exists')
    })
  })
})