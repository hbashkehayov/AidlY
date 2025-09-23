import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server-typed';
import { auditLogger } from '@/lib/audit/logger';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'overview';
    const userId = searchParams.get('user_id');
    const hours = parseInt(searchParams.get('hours') || '24');
    const days = parseInt(searchParams.get('days') || '30');

    const supabase = await createClient();

    // Verify authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check permissions
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!profile || !['admin', 'accountant'].includes(profile.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let responseData: any = {};

    switch (type) {
      case 'overview':
        responseData = await getAuditOverview(days);
        break;
      
      case 'user_activity':
        if (userId) {
          responseData = await auditLogger.getUserActivity(userId, days);
        } else {
          return NextResponse.json(
            { error: 'user_id is required for user_activity type' },
            { status: 400 }
          );
        }
        break;
      
      case 'suspicious':
        responseData = await auditLogger.getSuspiciousActivity(hours);
        break;
      
      case 'summary':
        responseData = await auditLogger.getAuditSummary();
        break;
      
      default:
        return NextResponse.json(
          { error: 'Invalid type parameter' },
          { status: 400 }
        );
    }

    // Log the audit access
    await auditLogger.logEvent({
      userId: user.id,
      action: 'VIEW_AUDIT_SUMMARY',
      entityType: 'audit_summary',
      newValues: {
        summary_type: type,
        target_user: userId,
        parameters: { hours, days }
      }
    });

    return NextResponse.json({
      success: true,
      data: responseData,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error in audit summary endpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

async function getAuditOverview(days: number) {
  const supabase = createClient();

  // Get basic statistics
  const { data: recentLogs } = await supabase
    .from('audit_logs')
    .select('action, entity_type, user_id, created_at')
    .gte('created_at', new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString())
    .order('created_at', { ascending: false })
    .limit(1000);

  if (!recentLogs) return null;

  // Calculate statistics
  const totalEvents = recentLogs.length;
  const uniqueUsers = new Set(recentLogs.map(log => log.user_id).filter(Boolean)).size;
  
  const actionStats = recentLogs.reduce((acc: any, log) => {
    acc[log.action] = (acc[log.action] || 0) + 1;
    return acc;
  }, {});

  const entityStats = recentLogs.reduce((acc: any, log) => {
    acc[log.entity_type] = (acc[log.entity_type] || 0) + 1;
    return acc;
  }, {});

  // Get daily activity for the last 7 days
  const dailyActivity = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const dateStr = date.toISOString().split('T')[0];
    const dayLogs = recentLogs.filter(log => 
      log.created_at.startsWith(dateStr)
    );
    
    dailyActivity.push({
      date: dateStr,
      events: dayLogs.length,
      unique_users: new Set(dayLogs.map(log => log.user_id).filter(Boolean)).size
    });
  }

  // Top active users
  const userActivity = recentLogs.reduce((acc: any, log) => {
    if (log.user_id) {
      acc[log.user_id] = (acc[log.user_id] || 0) + 1;
    }
    return acc;
  }, {});

  const topUsers = Object.entries(userActivity)
    .sort(([,a]: any, [,b]: any) => b - a)
    .slice(0, 10)
    .map(([userId, count]) => ({ user_id: userId, event_count: count }));

  return {
    overview: {
      total_events: totalEvents,
      unique_users: uniqueUsers,
      period_days: days
    },
    action_breakdown: Object.entries(actionStats)
      .sort(([,a]: any, [,b]: any) => b - a)
      .map(([action, count]) => ({ action, count })),
    entity_breakdown: Object.entries(entityStats)
      .sort(([,a]: any, [,b]: any) => b - a)
      .map(([entity_type, count]) => ({ entity_type, count })),
    daily_activity: dailyActivity,
    top_users: topUsers
  };
}