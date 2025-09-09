import { describe, test, expect, jest, beforeEach } from '@jest/globals';
import {
  sendEmail,
  sendLeaveRequestSubmittedEmail,
  sendLeaveApprovedEmail,
  sendLeaveRejectedEmail,
  sendSickNoteUploadedEmail,
  sendAttendanceReminderEmail,
  sendMonthlyReportEmail
} from '../../src/lib/email/resend';

// Mock the Resend module
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: jest.fn().mockResolvedValue({ 
        data: { id: 'mock-email-id' }, 
        error: null 
      })
    }
  }))
}));

// Mock the createClient function
jest.mock('../../src/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({
    from: jest.fn(() => ({
      insert: jest.fn(() => ({
        error: null
      }))
    }))
  }))
}));

describe('Email Notifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset environment variables
    process.env.RESEND_API_KEY = 'test-key';
    process.env.RESEND_FROM_EMAIL = 'test@example.com';
  });

  describe('sendEmail', () => {
    test('should send email successfully', async () => {
      const result = await sendEmail({
        to: 'recipient@example.com',
        subject: 'Test Subject',
        html: '<p>Test content</p>',
        template: 'test'
      });

      expect(result.success).toBe(true);
      expect(result.emailId).toBe('mock-email-id');
    });

    test('should handle missing API key', async () => {
      delete process.env.RESEND_API_KEY;
      
      const result = await sendEmail({
        to: 'recipient@example.com',
        subject: 'Test Subject',
        html: '<p>Test content</p>',
        template: 'test'
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('API key');
    });

    test('should handle missing from email', async () => {
      delete process.env.RESEND_FROM_EMAIL;
      
      const result = await sendEmail({
        to: 'recipient@example.com',
        subject: 'Test Subject',
        html: '<p>Test content</p>',
        template: 'test'
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('from email');
    });
  });

  describe('sendLeaveRequestSubmittedEmail', () => {
    test('should send leave request submitted email', async () => {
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

      const result = await sendLeaveRequestSubmittedEmail(leaveRequest, userProfile);
      
      expect(result.success).toBe(true);
    });
  });

  describe('sendLeaveApprovedEmail', () => {
    test('should send leave approved email', async () => {
      const leaveRequest = {
        id: 'test-id',
        user_id: 'user-id',
        type: 'annual' as const,
        start_date: '2024-01-15',
        end_date: '2024-01-19',
        working_days: 5,
        reason: 'Vacation',
        status: 'approved' as const,
        approved_at: '2024-01-10T10:00:00Z',
        approved_by: 'manager-id'
      };

      const userProfile = {
        first_name: 'John',
        last_name: 'Doe',
        email: 'john@example.com'
      };

      const approverProfile = {
        first_name: 'Jane',
        last_name: 'Manager',
        email: 'jane@example.com'
      };

      const result = await sendLeaveApprovedEmail(leaveRequest, userProfile, approverProfile);
      
      expect(result.success).toBe(true);
    });
  });

  describe('sendLeaveRejectedEmail', () => {
    test('should send leave rejected email', async () => {
      const leaveRequest = {
        id: 'test-id',
        user_id: 'user-id',
        type: 'annual' as const,
        start_date: '2024-01-15',
        end_date: '2024-01-19',
        working_days: 5,
        reason: 'Vacation',
        status: 'rejected' as const,
        rejected_at: '2024-01-10T10:00:00Z',
        rejected_by: 'manager-id',
        rejection_reason: 'Insufficient leave balance'
      };

      const userProfile = {
        first_name: 'John',
        last_name: 'Doe',
        email: 'john@example.com'
      };

      const approverProfile = {
        first_name: 'Jane',
        last_name: 'Manager',
        email: 'jane@example.com'
      };

      const result = await sendLeaveRejectedEmail(leaveRequest, userProfile, approverProfile);
      
      expect(result.success).toBe(true);
    });
  });

  describe('sendSickNoteUploadedEmail', () => {
    test('should send sick note uploaded email', async () => {
      const sickNote = {
        id: 'sick-note-id',
        user_id: 'user-id',
        start_date: '2024-01-15',
        end_date: '2024-01-17',
        file_url: 'https://example.com/sick-note.pdf',
        status: 'submitted' as const
      };

      const userProfile = {
        first_name: 'John',
        last_name: 'Doe',
        email: 'john@example.com'
      };

      const result = await sendSickNoteUploadedEmail(sickNote, userProfile);
      
      expect(result.success).toBe(true);
    });
  });

  describe('sendAttendanceReminderEmail', () => {
    test('should send attendance reminder email', async () => {
      const userProfile = {
        first_name: 'John',
        last_name: 'Doe',
        email: 'john@example.com'
      };

      const result = await sendAttendanceReminderEmail(userProfile);
      
      expect(result.success).toBe(true);
    });
  });

  describe('sendMonthlyReportEmail', () => {
    test('should send monthly report email', async () => {
      const reportData = {
        month: '2024-01',
        totalEmployees: 50,
        presentDays: 900,
        absentDays: 100,
        leaveDays: 50,
        averageAttendance: 90
      };

      const managerProfile = {
        first_name: 'Jane',
        last_name: 'Manager',
        email: 'jane@example.com'
      };

      const result = await sendMonthlyReportEmail(managerProfile, reportData);
      
      expect(result.success).toBe(true);
    });
  });

  describe('Email template validation', () => {
    test('should validate email templates contain required Bulgarian text', async () => {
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
        first_name: 'Иван',
        last_name: 'Петров',
        email: 'ivan@example.com'
      };

      // Mock the send function to capture the email content
      const mockSend = jest.fn().mockResolvedValue({ 
        data: { id: 'mock-email-id' }, 
        error: null 
      });

      const { Resend } = require('resend');
      (Resend as jest.Mock).mockImplementation(() => ({
        emails: { send: mockSend }
      }));

      await sendLeaveRequestSubmittedEmail(leaveRequest, userProfile);

      // Verify that Bulgarian text is used in the email
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining('Заявление за отпуск')
        })
      );
    });
  });
});