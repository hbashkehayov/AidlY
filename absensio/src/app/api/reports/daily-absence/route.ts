import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server-typed';
import { formatBulgarianDate } from '@/lib/utils/working-days';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date') || new Date().toISOString().split('T')[0];
    const teamId = searchParams.get('team_id');
    
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single();

    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    let absentQuery = supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey (
          full_name,
          team_id,
          teams!profiles_team_id_fkey (name)
        )
      `)
      .eq('status', 'approved')
      .lte('start_date', date)
      .gte('end_date', date);

    if (teamId && teamId !== 'all') {
      absentQuery = absentQuery.eq('profiles.team_id', teamId);
    } else if (profile.role === 'manager') {
      absentQuery = absentQuery.eq('profiles.team_id', profile.team_id);
    }

    const { data: absentToday, error } = await absentQuery;

    if (error) {
      console.error('Error fetching absent employees:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { data: teams, error: teamsError } = await supabase
      .from('teams')
      .select('id, name');

    if (teamsError) {
      console.error('Error fetching teams:', error);
      return NextResponse.json({ error: teamsError.message }, { status: 500 });
    }

    const typeMapping: Record<string, string> = {
      'paid': 'Платен отпуск',
      'unpaid': 'Неплатен отпуск',
      'sick': 'Болничен'
    };

    const statusMapping: Record<string, string> = {
      'pending': 'В очакване',
      'approved': 'Одобрено',
      'rejected': 'Отхвърлено'
    };

    const absentEmployees = absentToday?.map(leaveRequest => {
      const employeeProfile = leaveRequest.profiles as any;
      const team = employeeProfile?.teams as any;
      
      return {
        id: leaveRequest.user_id,
        name: employeeProfile?.full_name || 'Unknown',
        team: team?.name || 'N/A',
        teamId: employeeProfile?.team_id,
        type: typeMapping[leaveRequest.type] || leaveRequest.type,
        startDate: leaveRequest.start_date,
        endDate: leaveRequest.end_date,
        returnDate: leaveRequest.end_date,
        reason: leaveRequest.note || '',
        status: statusMapping[leaveRequest.status] || leaveRequest.status,
        requestId: leaveRequest.id
      };
    }) || [];

    const groupedByTeam = teams?.map(team => {
      const teamAbsences = absentEmployees.filter(emp => emp.teamId === team.id);
      return {
        teamId: team.id,
        teamName: team.name,
        count: teamAbsences.length,
        employees: teamAbsences
      };
    }).filter(team => team.count > 0) || [];

    const totalAbsent = absentEmployees.length;

    const typeBreakdown = absentEmployees.reduce((acc: any, emp) => {
      if (!acc[emp.type]) {
        acc[emp.type] = 0;
      }
      acc[emp.type]++;
      return acc;
    }, {});

    const statusBreakdown = absentEmployees.reduce((acc: any, emp) => {
      if (!acc[emp.status]) {
        acc[emp.status] = 0;
      }
      acc[emp.status]++;
      return acc;
    }, {});

    return NextResponse.json({
      date,
      dateFormatted: formatBulgarianDate(new Date(date)),
      totalAbsent,
      byTeam: groupedByTeam,
      details: absentEmployees,
      breakdown: {
        byType: typeBreakdown,
        byStatus: statusBreakdown
      },
      summary: {
        totalTeamsAffected: groupedByTeam.length,
        averageAbsentPerTeam: groupedByTeam.length > 0 ? (totalAbsent / groupedByTeam.length).toFixed(1) : 0
      }
    });

  } catch (error) {
    console.error('Error in daily absence report:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { startDate, endDate, teamIds } = await request.json();
    
    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'Start date and end date are required' },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single();

    if (!profile || !['admin', 'accountant', 'team_leader'].includes(profile.role)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    let query = supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey (
          full_name,
          team_id,
          teams!profiles_team_id_fkey (name)
        )
      `)
      .gte('start_date', startDate)
      .lte('end_date', endDate)
      .in('status', ['approved', 'pending']);

    if (teamIds && teamIds.length > 0) {
      query = query.in('profiles.team_id', teamIds);
    } else if (profile.role === 'manager') {
      query = query.eq('profiles.team_id', profile.team_id);
    }

    const { data: leaves, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const dailyAbsences: Record<string, any[]> = {};
    
    const currentDate = new Date(startDate);
    const endDateObj = new Date(endDate);

    while (currentDate <= endDateObj) {
      const dateStr = currentDate.toISOString().split('T')[0];
      dailyAbsences[dateStr] = [];

      leaves?.forEach(leave => {
        const leaveStart = new Date(leave.start_date);
        const leaveEnd = new Date(leave.end_date);
        
        if (currentDate >= leaveStart && currentDate <= leaveEnd) {
          const employeeProfile = leave.profiles as any;
          const team = employeeProfile?.teams as any;
          
          dailyAbsences[dateStr].push({
            id: leave.user_id,
            name: employeeProfile?.full_name || 'Unknown',
            team: team?.name || 'N/A',
            type: leave.type,
            reason: leave.reason || '',
            status: leave.status
          });
        }
      });

      currentDate.setDate(currentDate.getDate() + 1);
    }

    const periodSummary = {
      totalDays: Object.keys(dailyAbsences).length,
      totalAbsenceRecords: Object.values(dailyAbsences).flat().length,
      averageAbsencesPerDay: (Object.values(dailyAbsences).flat().length / Object.keys(dailyAbsences).length).toFixed(1),
      peakAbsenceDay: Object.entries(dailyAbsences).reduce((max, [date, absences]) => 
        absences.length > max.count ? { date, count: absences.length } : max, 
        { date: '', count: 0 }
      )
    };

    return NextResponse.json({
      startDate,
      endDate,
      dailyAbsences,
      summary: periodSummary
    });

  } catch (error) {
    console.error('Error generating period absence report:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}