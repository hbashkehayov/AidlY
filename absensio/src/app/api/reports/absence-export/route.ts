import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import ExcelJS from 'exceljs';
import { formatBulgarianDate } from '@/lib/utils/working-days';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');
    const teamId = searchParams.get('team_id');
    
    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'Start date and end date are required' },
        { status: 400 }
      );
    }

    const supabase = createClient();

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

    let query = supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey (
          first_name,
          last_name,
          teams!profiles_team_id_fkey (name)
        )
      `)
      .gte('start_date', startDate)
      .lte('end_date', endDate)
      .in('status', ['approved', 'pending']);

    if (teamId && teamId !== 'all') {
      query = query.eq('profiles.team_id', teamId);
    } else if (profile.role === 'manager') {
      query = query.eq('profiles.team_id', profile.team_id);
    }

    const { data: leaves, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Absensio Leave Management System';
    workbook.lastModifiedBy = 'Absensio';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet('Отсъствия', {
      headerFooter: { firstHeader: 'Absensio - Справка за отсъствия' }
    });

    worksheet.columns = [
      { header: 'Име', key: 'name', width: 25 },
      { header: 'Отдел', key: 'team', width: 20 },
      { header: 'Тип отпуск', key: 'type', width: 15 },
      { header: 'Начална дата', key: 'start_date', width: 15 },
      { header: 'Крайна дата', key: 'end_date', width: 15 },
      { header: 'Дни', key: 'days', width: 10 },
      { header: 'Работни дни', key: 'working_days', width: 12 },
      { header: 'Статус', key: 'status', width: 12 },
      { header: 'Основание', key: 'reason', width: 30 },
      { header: 'Дата на подаване', key: 'created_at', width: 18 }
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '366092' }
    };

    const typeMapping: Record<string, string> = {
      'annual': 'Годишен отпуск',
      'sick': 'Болничен',
      'maternity': 'Майчинство',
      'paternity': 'Бащинство',
      'study': 'Учебен отпуск',
      'unpaid': 'Неплатен отпуск',
      'other': 'Друго'
    };

    const statusMapping: Record<string, string> = {
      'pending': 'В очакване',
      'approved': 'Одобрено',
      'rejected': 'Отхвърлено'
    };

    leaves?.forEach(leave => {
      const profile = leave.profiles as any;
      const team = profile?.teams as any;
      
      worksheet.addRow({
        name: `${profile?.first_name} ${profile?.last_name}`,
        team: team?.name || 'N/A',
        type: typeMapping[leave.type] || leave.type,
        start_date: formatBulgarianDate(new Date(leave.start_date)),
        end_date: formatBulgarianDate(new Date(leave.end_date)),
        days: Math.ceil((new Date(leave.end_date).getTime() - new Date(leave.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1,
        working_days: leave.working_days || 'N/A',
        status: statusMapping[leave.status] || leave.status,
        reason: leave.reason || '',
        created_at: formatBulgarianDate(new Date(leave.created_at))
      });
    });

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        row.alignment = { horizontal: 'left', vertical: 'middle' };
      }
      row.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });

    const summaryWorksheet = workbook.addWorksheet('Обобщение');
    summaryWorksheet.columns = [
      { header: 'Тип отпуск', key: 'type', width: 20 },
      { header: 'Брой заявки', key: 'count', width: 15 },
      { header: 'Общо дни', key: 'total_days', width: 15 },
      { header: 'Общо работни дни', key: 'total_working_days', width: 18 }
    ];

    const summaryHeaderRow = summaryWorksheet.getRow(1);
    summaryHeaderRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    summaryHeaderRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '366092' }
    };

    const summary = leaves?.reduce((acc: any, leave: any) => {
      const type = typeMapping[leave.type] || leave.type;
      if (!acc[type]) {
        acc[type] = { count: 0, total_days: 0, total_working_days: 0 };
      }
      acc[type].count += 1;
      acc[type].total_days += Math.ceil((new Date(leave.end_date).getTime() - new Date(leave.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1;
      acc[type].total_working_days += leave.working_days || 0;
      return acc;
    }, {}) || {};

    Object.entries(summary).forEach(([type, data]: [string, any]) => {
      summaryWorksheet.addRow({
        type,
        count: data.count,
        total_days: data.total_days,
        total_working_days: data.total_working_days
      });
    });

    summaryWorksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        row.alignment = { horizontal: 'left', vertical: 'middle' };
      }
      row.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const fileName = `absensio-otsustviya-${startDate}-${endDate}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': buffer.byteLength.toString()
      }
    });

  } catch (error) {
    console.error('Error generating Excel report:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}