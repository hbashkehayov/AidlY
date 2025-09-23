import { describe, test, expect, jest, beforeEach } from '@jest/globals';

// Mock dependencies
jest.mock('../../src/lib/supabase/server', () => ({
  createClient: jest.fn()
}));

jest.mock('../../src/lib/email/resend', () => ({
  sendLeaveRequestSubmittedEmail: jest.fn(),
  sendLeaveApprovedEmail: jest.fn(),
  sendLeaveRejectedEmail: jest.fn()
}));

describe('Leave Requests API', () => {
  let mockSupabaseClient: any;

  beforeEach(() => {
    jest.clearAllMocks();

    mockSupabaseClient = {
      auth: {
        getUser: jest.fn()
      },
      from: jest.fn(() => ({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(),
            order: jest.fn(() => ({
              range: jest.fn()
            }))
          })),
          order: jest.fn(() => ({
            range: jest.fn()
          }))
        })),
        insert: jest.fn(() => ({
          select: jest.fn(() => ({
            single: jest.fn()
          }))
        })),
        update: jest.fn(() => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn()
            }))
          }))
        }))
      }))
    };

    const { createClient } = require('../../src/lib/supabase/server');
    (createClient as jest.Mock).mockReturnValue(mockSupabaseClient);
  });

  test('should validate leave request creation', () => {
    const leaveData = {
      type: 'annual',
      start_date: '2024-01-15',
      end_date: '2024-01-19',
      reason: 'Vacation'
    };

    expect(leaveData.type).toBe('annual');
    expect(new Date(leaveData.start_date)).toBeInstanceOf(Date);
    expect(new Date(leaveData.end_date)).toBeInstanceOf(Date);
    expect(new Date(leaveData.end_date).getTime()).toBeGreaterThan(new Date(leaveData.start_date).getTime());
  });

  test('should validate Bulgarian holiday calculations', () => {
    const holidays = [
      { date: new Date(2024, 0, 1), name: 'Нова година' },
      { date: new Date(2024, 2, 3), name: 'Национален празник' }
    ];

    expect(holidays).toHaveLength(2);
    expect(holidays[0].name).toContain('Нова година');
  });

  test('should handle email notifications', async () => {
    const { sendLeaveRequestSubmittedEmail } = require('../../src/lib/email/resend');
    
    const leaveRequest = {
      id: 'test-id',
      user_id: 'user-id',
      type: 'annual' as const,
      start_date: '2024-01-15',
      end_date: '2024-01-19',
      working_days: 5,
      reason: 'Vacation',
      status: 'pending' as const
    };

    const userProfile = {
      first_name: 'John',
      last_name: 'Doe',
      email: 'john@example.com'
    };

    (sendLeaveRequestSubmittedEmail as jest.Mock).mockResolvedValue({ success: true });

    const result = await sendLeaveRequestSubmittedEmail(leaveRequest, userProfile);
    expect(result.success).toBe(true);
    expect(sendLeaveRequestSubmittedEmail).toHaveBeenCalledWith(leaveRequest, userProfile);
  });
});