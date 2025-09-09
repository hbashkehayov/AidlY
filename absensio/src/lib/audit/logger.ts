import { createClient } from '@/lib/supabase/server-typed';
import { headers } from 'next/headers';

export interface AuditEventData {
  userId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  oldValues?: Record<string, any>;
  newValues?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface AuditContext {
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string;
  requestId?: string;
}

export class AuditLogger {
  private static instance: AuditLogger;
  private getSupabase = async () => await createClient();

  private constructor() {}

  static getInstance(): AuditLogger {
    if (!AuditLogger.instance) {
      AuditLogger.instance = new AuditLogger();
    }
    return AuditLogger.instance;
  }

  async logEvent(data: AuditEventData, context?: AuditContext): Promise<string | null> {
    try {
      const headersList = headers();
      const requestContext: AuditContext = {
        ipAddress: context?.ipAddress || headersList.get('x-forwarded-for') || headersList.get('x-real-ip') || undefined,
        userAgent: context?.userAgent || headersList.get('user-agent') || undefined,
        sessionId: context?.sessionId || headersList.get('x-session-id') || undefined,
        requestId: context?.requestId || headersList.get('x-request-id') || undefined,
      };

      // Call the database function to log the audit event
      const supabase = await this.getSupabase();
      const { data: result, error } = await supabase.rpc('log_audit_event', {
        p_user_id: data.userId || null,
        p_action: data.action,
        p_entity_type: data.entityType,
        p_entity_id: data.entityId || null,
        p_old_values: data.oldValues ? JSON.stringify(data.oldValues) : null,
        p_new_values: data.newValues ? JSON.stringify(data.newValues) : null,
        p_ip_address: requestContext.ipAddress,
        p_user_agent: requestContext.userAgent,
        p_session_id: requestContext.sessionId,
        p_request_id: requestContext.requestId
      });

      if (error) {
        console.error('Error logging audit event:', error);
        return null;
      }

      return result;
    } catch (error) {
      console.error('Failed to log audit event:', error);
      return null;
    }
  }

  // Convenience methods for common audit events
  async logUserLogin(userId: string, metadata?: Record<string, any>) {
    return this.logEvent({
      userId,
      action: 'LOGIN',
      entityType: 'user_session',
      newValues: { timestamp: new Date().toISOString(), ...metadata }
    });
  }

  async logUserLogout(userId: string, metadata?: Record<string, any>) {
    return this.logEvent({
      userId,
      action: 'LOGOUT',
      entityType: 'user_session',
      newValues: { timestamp: new Date().toISOString(), ...metadata }
    });
  }

  async logLeaveRequestCreated(userId: string, leaveRequest: any) {
    return this.logEvent({
      userId,
      action: 'CREATE',
      entityType: 'leave_request',
      entityId: leaveRequest.id,
      newValues: {
        type: leaveRequest.type,
        start_date: leaveRequest.start_date,
        end_date: leaveRequest.end_date,
        working_days: leaveRequest.working_days,
        status: leaveRequest.status
      }
    });
  }

  async logLeaveRequestApproved(managerId: string, leaveRequest: any, oldStatus: string) {
    return this.logEvent({
      userId: managerId,
      action: 'APPROVE',
      entityType: 'leave_request',
      entityId: leaveRequest.id,
      oldValues: { status: oldStatus },
      newValues: { 
        status: 'approved', 
        approved_at: new Date().toISOString(),
        approved_by: managerId
      }
    });
  }

  async logLeaveRequestRejected(managerId: string, leaveRequest: any, oldStatus: string, reason?: string) {
    return this.logEvent({
      userId: managerId,
      action: 'REJECT',
      entityType: 'leave_request',
      entityId: leaveRequest.id,
      oldValues: { status: oldStatus },
      newValues: { 
        status: 'rejected', 
        rejected_at: new Date().toISOString(),
        rejected_by: managerId,
        rejection_reason: reason
      }
    });
  }

  async logSickNoteUploaded(userId: string, sickNote: any) {
    return this.logEvent({
      userId,
      action: 'UPLOAD',
      entityType: 'sick_note',
      entityId: sickNote.id,
      newValues: {
        start_date: sickNote.start_date,
        end_date: sickNote.end_date,
        file_name: sickNote.file_name,
        status: sickNote.status
      }
    });
  }

  async logAttendanceCheckin(userId: string, attendanceId: string, checkInTime: Date) {
    return this.logEvent({
      userId,
      action: 'CHECKIN',
      entityType: 'attendance',
      entityId: attendanceId,
      newValues: {
        check_in: checkInTime.toISOString(),
        date: checkInTime.toISOString().split('T')[0]
      }
    });
  }

  async logAttendanceCheckout(userId: string, attendanceId: string, checkOutTime: Date) {
    return this.logEvent({
      userId,
      action: 'CHECKOUT',
      entityType: 'attendance',
      entityId: attendanceId,
      newValues: {
        check_out: checkOutTime.toISOString()
      }
    });
  }

  async logProfileUpdated(userId: string, profileId: string, oldValues: any, newValues: any) {
    return this.logEvent({
      userId,
      action: 'UPDATE',
      entityType: 'profile',
      entityId: profileId,
      oldValues,
      newValues
    });
  }

  async logTeamCreated(userId: string, team: any) {
    return this.logEvent({
      userId,
      action: 'CREATE',
      entityType: 'team',
      entityId: team.id,
      newValues: {
        name: team.name,
        description: team.description,
        leader_id: team.leader_id,
        max_on_leave: team.max_on_leave
      }
    });
  }

  async logTeamUpdated(userId: string, teamId: string, oldValues: any, newValues: any) {
    return this.logEvent({
      userId,
      action: 'UPDATE',
      entityType: 'team',
      entityId: teamId,
      oldValues,
      newValues
    });
  }

  async logReportGenerated(userId: string, reportType: string, parameters: any) {
    return this.logEvent({
      userId,
      action: 'GENERATE_REPORT',
      entityType: 'report',
      newValues: {
        report_type: reportType,
        parameters,
        timestamp: new Date().toISOString()
      }
    });
  }

  async logDataExport(userId: string, exportType: string, parameters: any) {
    return this.logEvent({
      userId,
      action: 'EXPORT_DATA',
      entityType: 'data_export',
      newValues: {
        export_type: exportType,
        parameters,
        timestamp: new Date().toISOString()
      }
    });
  }

  async logSecurityEvent(userId: string | undefined, eventType: string, details: any) {
    return this.logEvent({
      userId,
      action: 'SECURITY_EVENT',
      entityType: 'security',
      newValues: {
        event_type: eventType,
        details,
        timestamp: new Date().toISOString()
      }
    });
  }

  async logSystemEvent(action: string, details: any) {
    return this.logEvent({
      action: 'SYSTEM_EVENT',
      entityType: 'system',
      newValues: {
        action,
        details,
        timestamp: new Date().toISOString()
      }
    });
  }

  // Query methods for retrieving audit data
  async getUserActivity(userId: string, days: number = 30) {
    const supabase = await this.getSupabase();
    const { data, error } = await supabase.rpc('get_user_activity_summary', {
      p_user_id: userId,
      p_days: days
    });

    if (error) {
      console.error('Error fetching user activity:', error);
      return null;
    }

    return data;
  }

  async getSuspiciousActivity(hours: number = 1) {
    const supabase = await this.getSupabase();
    const { data, error } = await supabase.rpc('detect_suspicious_activity', {
      p_hours: hours
    });

    if (error) {
      console.error('Error detecting suspicious activity:', error);
      return null;
    }

    return data;
  }

  async getAuditSummary() {
    const supabase = await this.getSupabase();
    const { data, error } = await supabase
      .from('audit_summary')
      .select('*')
      .limit(100);

    if (error) {
      console.error('Error fetching audit summary:', error);
      return null;
    }

    return data;
  }

  async getEntityAuditTrail(entityType: string, entityId: string) {
    const supabase = await this.getSupabase();
    const { data, error } = await supabase
      .from('audit_logs')
      .select(`
        *,
        profiles!audit_logs_user_id_fkey (
          full_name,
          email
        )
      `)
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching audit trail:', error);
      return null;
    }

    return data;
  }
}

// Export singleton instance
export const auditLogger = AuditLogger.getInstance();

// Helper function for middleware integration
export function withAuditLogging<T extends (...args: any[]) => any>(
  fn: T,
  eventData: Omit<AuditEventData, 'userId'>
): T {
  return (async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    const startTime = Date.now();
    let error: Error | null = null;
    
    try {
      const result = await fn(...args);
      
      // Log successful operation
      await auditLogger.logEvent({
        ...eventData,
        newValues: {
          ...eventData.newValues,
          success: true,
          duration_ms: Date.now() - startTime
        }
      });
      
      return result;
    } catch (err) {
      error = err as Error;
      
      // Log failed operation
      await auditLogger.logEvent({
        ...eventData,
        action: `${eventData.action}_FAILED`,
        newValues: {
          ...eventData.newValues,
          success: false,
          error: error.message,
          duration_ms: Date.now() - startTime
        }
      });
      
      throw error;
    }
  }) as T;
}