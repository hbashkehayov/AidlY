import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import ExcelJS from 'exceljs';
import { formatBulgarianDate, calculateLeaveBalance } from '@/lib/utils/working-days';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');
    const year = searchParams.get('year') || new Date().getFullYear().toString();
    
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

    let targetUserId = userId || user.id;
    
    if (!['admin', 'accountant'].includes(profile.role) && userId && userId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data: targetProfile } = await supabase
      .from('profiles')
      .select(`
        *,
        teams!profiles_team_id_fkey (name)
      `)
      .eq('id', targetUserId)
      .single();

    if (!targetProfile) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const { data: leaves, error } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('user_id', targetUserId)
      .gte('start_date', `${year}-01-01`)
      .lte('end_date', `${year}-12-31`)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Absensio Leave Management System';
    workbook.lastModifiedBy = 'Absensio';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet(`История на отпуски ${year}`, {
      headerFooter: { firstHeader: `Absensio - История на отпуски за ${year}` }
    });

    worksheet.mergeCells('A1:J2');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = `История на отпуски за ${targetProfile.first_name} ${targetProfile.last_name} - ${year}`;
    titleCell.font = { bold: true, size: 16, color: { argb: '366092' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

    worksheet.getRow(4).values = [
      'Тип отпуск',
      'Начална дата',
      'Крайна дата',
      'Дни',
      'Работни дни',
      'Статус',
      'Основание',
      'Дата на подаване',
      'Дата на одобрение',
      'Одобрено от'
    ];

    const headerRow = worksheet.getRow(4);
    headerRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '366092' }
    };

    worksheet.columns = [
      { key: 'type', width: 15 },
      { key: 'start_date', width: 15 },
      { key: 'end_date', width: 15 },
      { key: 'days', width: 10 },
      { key: 'working_days', width: 12 },
      { key: 'status', width: 12 },
      { key: 'reason', width: 30 },
      { key: 'created_at', width: 18 },
      { key: 'approved_at', width: 18 },
      { key: 'approved_by', width: 20 }
    ];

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

    let currentRow = 5;
    leaves?.forEach(leave => {
      worksheet.addRow({
        type: typeMapping[leave.type] || leave.type,
        start_date: formatBulgarianDate(new Date(leave.start_date)),
        end_date: formatBulgarianDate(new Date(leave.end_date)),
        days: Math.ceil((new Date(leave.end_date).getTime() - new Date(leave.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1,
        working_days: leave.working_days || 'N/A',
        status: statusMapping[leave.status] || leave.status,
        reason: leave.reason || '',
        created_at: formatBulgarianDate(new Date(leave.created_at)),
        approved_at: leave.approved_at ? formatBulgarianDate(new Date(leave.approved_at)) : '',
        approved_by: leave.approved_by ? 'Мениджър' : ''
      });
      currentRow++;
    });

    const summaryStartRow = currentRow + 2;
    worksheet.getCell(`A${summaryStartRow}`).value = 'ОБОБЩЕНИЕ ЗА ГОДИНАТА';
    worksheet.getCell(`A${summaryStartRow}`).font = { bold: true, size: 14, color: { argb: '366092' } };
    worksheet.mergeCells(`A${summaryStartRow}:D${summaryStartRow}`);

    const approvedLeaves = leaves?.filter(leave => leave.status === 'approved') || [];
    const usedLeaves = approvedLeaves.map(leave => ({
      start_date: new Date(leave.start_date),
      end_date: new Date(leave.end_date)
    }));

    const pendingLeaves = leaves?.filter(leave => leave.status === 'pending') || [];
    const pendingLeavesForBalance = pendingLeaves.map(leave => ({
      start_date: new Date(leave.start_date),
      end_date: new Date(leave.end_date)
    }));

    const balance = calculateLeaveBalance(
      targetProfile.annual_leave_days || 20,
      usedLeaves,
      pendingLeavesForBalance
    );

    const summaryData = [
      ['Общо дни отпуск за годината:', balance.totalDays],
      ['Използвани дни:', balance.usedDays],
      ['Заявки в процес на одобрение:', balance.pendingDays],
      ['Оставащи дни отпуск:', balance.remainingDays],
      ['', ''],
      ['Общо заявки:', leaves?.length || 0],
      ['Одобрени заявки:', approvedLeaves.length],
      ['Заявки в очакване:', pendingLeaves.length],
      ['Отхвърлени заявки:', leaves?.filter(leave => leave.status === 'rejected').length || 0]
    ];

    summaryData.forEach((row, index) => {
      const rowNum = summaryStartRow + index + 1;
      worksheet.getCell(`A${rowNum}`).value = row[0];
      worksheet.getCell(`B${rowNum}`).value = row[1];
      if (row[0]) {
        worksheet.getCell(`A${rowNum}`).font = { bold: true };
      }
    });

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber >= 4 && rowNumber < summaryStartRow) {
        row.alignment = { horizontal: 'left', vertical: 'middle' };
        row.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      }
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const fileName = `absensio-istoriya-otpuski-${targetProfile.first_name}-${targetProfile.last_name}-${year}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': buffer.byteLength.toString()
      }
    });

  } catch (error) {
    console.error('Error generating leave history Excel report:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}