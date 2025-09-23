import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server-typed';
import { auditLogger } from '@/lib/audit/logger';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const entityType = searchParams.get('entity_type');
    const entityId = searchParams.get('entity_id');
    const userId = searchParams.get('user_id');
    const action = searchParams.get('action');
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');

    const supabase = await createClient();

    // Verify authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check permissions - only admins and HR can view audit logs
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!profile || !['admin', 'accountant'].includes(profile.role)) {
      await auditLogger.logSecurityEvent(user.id, 'UNAUTHORIZED_AUDIT_ACCESS', {
        attempted_endpoint: '/api/audit/logs',
        user_role: profile?.role
      });
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Build query
    let query = supabase
      .from('audit_logs')
      .select(`
        *,
        profiles!audit_logs_user_id_fkey (
          full_name,
          email
        )
      `, { count: 'exact' });

    // Apply filters
    if (entityType) {
      query = query.eq('entity_type', entityType);
    }
    if (entityId) {
      query = query.eq('entity_id', entityId);
    }
    if (userId) {
      query = query.eq('user_id', userId);
    }
    if (action) {
      query = query.eq('action', action);
    }
    if (startDate) {
      query = query.gte('created_at', startDate);
    }
    if (endDate) {
      query = query.lte('created_at', endDate);
    }

    // Apply pagination and ordering
    const offset = (page - 1) * limit;
    query = query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    const { data: logs, error, count } = await query;

    if (error) {
      console.error('Error fetching audit logs:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Log the audit access
    await auditLogger.logEvent({
      userId: user.id,
      action: 'VIEW_AUDIT_LOGS',
      entityType: 'audit_access',
      newValues: {
        filters: { entityType, entityId, userId, action, startDate, endDate },
        page,
        limit,
        results_count: logs?.length || 0
      }
    });

    return NextResponse.json({
      data: logs,
      pagination: {
        page,
        limit,
        total: count || 0,
        pages: Math.ceil((count || 0) / limit)
      }
    });

  } catch (error) {
    console.error('Error in audit logs endpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, entityType, entityId, oldValues, newValues, metadata } = body;

    const supabase = await createClient();

    // Verify authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Validate required fields
    if (!action || !entityType) {
      return NextResponse.json(
        { error: 'Action and entityType are required' },
        { status: 400 }
      );
    }

    // Log the audit event
    const auditId = await auditLogger.logEvent({
      userId: user.id,
      action,
      entityType,
      entityId,
      oldValues,
      newValues: { ...newValues, ...metadata }
    });

    return NextResponse.json({
      success: true,
      auditId
    });

  } catch (error) {
    console.error('Error creating audit log:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}