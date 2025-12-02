<?php

namespace App\Http\Controllers\Analytics;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Color;

class ExportsController extends Controller
{
    // Status color mapping
    private array $statusColors = [
        'open' => 'FEF3C7',      // Yellow/Amber
        'pending' => 'FED7AA',   // Orange
        'on_hold' => 'E5E7EB',   // Gray
        'resolved' => 'BBF7D0',  // Green
        'closed' => 'D1D5DB',    // Dark Gray
        'cancelled' => 'FECACA', // Red
    ];

    // Priority color mapping
    private array $priorityColors = [
        'urgent' => 'FEE2E2',    // Red
        'high' => 'FED7AA',      // Orange
        'medium' => 'FEF3C7',    // Yellow
        'low' => 'DBEAFE',       // Blue
    ];

    public function exportReports(Request $request): JsonResponse|StreamedResponse
    {
        $format = $request->get('format', 'excel');
        $dateFrom = $request->get('date_from');
        $dateTo = $request->get('date_to');

        // Build ticket query with date filters
        $query = Ticket::active();

        if ($dateFrom) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }
        if ($dateTo) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        $tickets = $query->with(['client', 'assignedAgent', 'category'])
            ->orderBy('created_at', 'desc')
            ->get();

        // Calculate statistics
        $totalTickets = $tickets->count();
        $statusCounts = $tickets->groupBy('status')->map->count();
        $priorityCounts = $tickets->groupBy('priority')->map->count();
        $resolvedCount = ($statusCounts['resolved'] ?? 0) + ($statusCounts['closed'] ?? 0);
        $resolutionRate = $totalTickets > 0 ? round(($resolvedCount / $totalTickets) * 100, 1) : 0;

        $filename = "aidly_report_" . now()->format('Y-m-d_His') . ".xlsx";

        if ($format === 'excel') {
            $spreadsheet = new Spreadsheet();

            // === SUMMARY SHEET ===
            $summarySheet = $spreadsheet->getActiveSheet();
            $summarySheet->setTitle('Summary');

            // Title
            $summarySheet->setCellValue('A1', 'AidlY Reports Export');
            $summarySheet->mergeCells('A1:D1');
            $summarySheet->getStyle('A1')->applyFromArray([
                'font' => ['bold' => true, 'size' => 16, 'color' => ['rgb' => '1F2937']],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
            ]);

            // Metadata
            $summarySheet->setCellValue('A3', 'Generated:');
            $summarySheet->setCellValue('B3', now()->format('Y-m-d H:i:s'));
            $summarySheet->setCellValue('A4', 'Date Range:');
            $summarySheet->setCellValue('B4', ($dateFrom ?? 'All time') . ' to ' . ($dateTo ?? 'Present'));
            $summarySheet->getStyle('A3:A4')->getFont()->setBold(true);

            // Key Metrics
            $summarySheet->setCellValue('A6', 'KEY METRICS');
            $summarySheet->mergeCells('A6:B6');
            $summarySheet->getStyle('A6')->applyFromArray([
                'font' => ['bold' => true, 'size' => 12],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '3B82F6']],
                'font' => ['color' => ['rgb' => 'FFFFFF'], 'bold' => true],
            ]);

            $summarySheet->setCellValue('A7', 'Total Tickets');
            $summarySheet->setCellValue('B7', $totalTickets);
            $summarySheet->setCellValue('A8', 'Resolution Rate');
            $summarySheet->setCellValue('B8', $resolutionRate . '%');
            $summarySheet->setCellValue('A9', 'Resolved/Closed');
            $summarySheet->setCellValue('B9', $resolvedCount);
            $summarySheet->getStyle('A7:A9')->getFont()->setBold(true);

            // Status Breakdown
            $summarySheet->setCellValue('A11', 'STATUS BREAKDOWN');
            $summarySheet->mergeCells('A11:B11');
            $summarySheet->getStyle('A11')->applyFromArray([
                'font' => ['bold' => true, 'size' => 12],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '10B981']],
                'font' => ['color' => ['rgb' => 'FFFFFF'], 'bold' => true],
            ]);

            $row = 12;
            $summarySheet->setCellValue('A' . $row, 'Status');
            $summarySheet->setCellValue('B' . $row, 'Count');
            $summarySheet->getStyle('A' . $row . ':B' . $row)->getFont()->setBold(true);
            $row++;

            foreach ($statusCounts as $status => $count) {
                $summarySheet->setCellValue('A' . $row, ucfirst($status));
                $summarySheet->setCellValue('B' . $row, $count);
                $color = $this->statusColors[$status] ?? 'FFFFFF';
                $summarySheet->getStyle('A' . $row)->applyFromArray([
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => $color]],
                ]);
                $row++;
            }

            // Priority Breakdown
            $row += 1;
            $summarySheet->setCellValue('A' . $row, 'PRIORITY BREAKDOWN');
            $summarySheet->mergeCells('A' . $row . ':B' . $row);
            $summarySheet->getStyle('A' . $row)->applyFromArray([
                'font' => ['bold' => true, 'size' => 12],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'F59E0B']],
                'font' => ['color' => ['rgb' => 'FFFFFF'], 'bold' => true],
            ]);
            $row++;

            $summarySheet->setCellValue('A' . $row, 'Priority');
            $summarySheet->setCellValue('B' . $row, 'Count');
            $summarySheet->getStyle('A' . $row . ':B' . $row)->getFont()->setBold(true);
            $row++;

            foreach ($priorityCounts as $priority => $count) {
                $summarySheet->setCellValue('A' . $row, ucfirst($priority));
                $summarySheet->setCellValue('B' . $row, $count);
                $color = $this->priorityColors[$priority] ?? 'FFFFFF';
                $summarySheet->getStyle('A' . $row)->applyFromArray([
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => $color]],
                ]);
                $row++;
            }

            // Auto-size columns
            $summarySheet->getColumnDimension('A')->setWidth(20);
            $summarySheet->getColumnDimension('B')->setWidth(25);

            // === TICKETS SHEET ===
            $ticketsSheet = $spreadsheet->createSheet();
            $ticketsSheet->setTitle('Tickets');

            // Headers
            $headers = ['Ticket #', 'Subject', 'Status', 'Priority', 'Customer', 'Assigned Agent', 'Category', 'Source', 'Created At', 'Resolved At'];
            $col = 'A';
            foreach ($headers as $header) {
                $ticketsSheet->setCellValue($col . '1', $header);
                $col++;
            }

            // Header styling
            $ticketsSheet->getStyle('A1:J1')->applyFromArray([
                'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1F2937']],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
                'borders' => ['bottom' => ['borderStyle' => Border::BORDER_THIN]],
            ]);

            // Data rows
            $row = 2;
            foreach ($tickets as $ticket) {
                $ticketsSheet->setCellValue('A' . $row, $ticket->ticket_number);
                $ticketsSheet->setCellValue('B' . $row, $ticket->subject);
                $ticketsSheet->setCellValue('C' . $row, ucfirst($ticket->status));
                $ticketsSheet->setCellValue('D' . $row, ucfirst($ticket->priority));
                $ticketsSheet->setCellValue('E' . $row, $ticket->client?->name ?? 'Unknown');
                $ticketsSheet->setCellValue('F' . $row, $ticket->assignedAgent?->name ?? 'Unassigned');
                $ticketsSheet->setCellValue('G' . $row, $ticket->category?->name ?? 'Uncategorized');
                $ticketsSheet->setCellValue('H' . $row, ucfirst($ticket->source ?? 'web'));
                $ticketsSheet->setCellValue('I' . $row, $ticket->created_at?->format('Y-m-d H:i'));
                $ticketsSheet->setCellValue('J' . $row, $ticket->resolved_at?->format('Y-m-d H:i') ?? '');

                // Status color
                $statusColor = $this->statusColors[$ticket->status] ?? 'FFFFFF';
                $ticketsSheet->getStyle('C' . $row)->applyFromArray([
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => $statusColor]],
                    'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
                ]);

                // Priority color
                $priorityColor = $this->priorityColors[$ticket->priority] ?? 'FFFFFF';
                $ticketsSheet->getStyle('D' . $row)->applyFromArray([
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => $priorityColor]],
                    'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
                ]);

                // Alternate row coloring
                if ($row % 2 === 0) {
                    $ticketsSheet->getStyle('A' . $row . ':J' . $row)->applyFromArray([
                        'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'F9FAFB']],
                    ]);
                }

                $row++;
            }

            // Auto-size columns
            $ticketsSheet->getColumnDimension('A')->setWidth(12);
            $ticketsSheet->getColumnDimension('B')->setWidth(40);
            $ticketsSheet->getColumnDimension('C')->setWidth(12);
            $ticketsSheet->getColumnDimension('D')->setWidth(12);
            $ticketsSheet->getColumnDimension('E')->setWidth(20);
            $ticketsSheet->getColumnDimension('F')->setWidth(20);
            $ticketsSheet->getColumnDimension('G')->setWidth(15);
            $ticketsSheet->getColumnDimension('H')->setWidth(10);
            $ticketsSheet->getColumnDimension('I')->setWidth(16);
            $ticketsSheet->getColumnDimension('J')->setWidth(16);

            // Freeze header row
            $ticketsSheet->freezePane('A2');

            // Set active sheet to Summary
            $spreadsheet->setActiveSheetIndex(0);

            // Stream the response
            return response()->streamDownload(function () use ($spreadsheet) {
                $writer = new Xlsx($spreadsheet);
                $writer->save('php://output');
            }, $filename, [
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition' => 'attachment; filename="' . $filename . '"',
            ]);
        }

        // For PDF format
        return response()->json([
            'success' => false,
            'message' => 'PDF export not yet implemented. Please use Excel format.',
        ], 501);
    }

    public function exportTickets(Request $request): JsonResponse
    {
        $exportId = (string) Str::uuid();

        $tickets = Ticket::active()
            ->when($request->status, fn($q, $s) => $q->where('status', $s))
            ->when($request->priority, fn($q, $p) => $q->where('priority', $p))
            ->limit(1000)
            ->get(['id', 'ticket_number', 'subject', 'status', 'priority', 'created_at']);

        Cache::put("export_{$exportId}", [
            'id' => $exportId,
            'type' => 'tickets',
            'status' => 'completed',
            'data' => $tickets->toArray(),
            'created_at' => now()->toIso8601String(),
        ], now()->addHour());

        return response()->json([
            'success' => true,
            'export_id' => $exportId,
            'data' => $tickets,
        ]);
    }

    public function exportAgents(Request $request): JsonResponse
    {
        $exportId = (string) Str::uuid();

        $agents = User::where('role', 'agent')
            ->orWhere('role', 'supervisor')
            ->get(['id', 'name', 'email', 'role', 'is_active', 'created_at']);

        Cache::put("export_{$exportId}", [
            'id' => $exportId,
            'type' => 'agents',
            'status' => 'completed',
            'data' => $agents->toArray(),
            'created_at' => now()->toIso8601String(),
        ], now()->addHour());

        return response()->json([
            'success' => true,
            'export_id' => $exportId,
            'data' => $agents,
        ]);
    }

    public function exportCustom(Request $request): JsonResponse
    {
        $exportId = (string) Str::uuid();

        Cache::put("export_{$exportId}", [
            'id' => $exportId,
            'type' => 'custom',
            'query' => $request->query,
            'status' => 'completed',
            'data' => [],
            'created_at' => now()->toIso8601String(),
        ], now()->addHour());

        return response()->json([
            'success' => true,
            'export_id' => $exportId,
            'message' => 'Custom export created',
        ]);
    }

    public function status(string $id): JsonResponse
    {
        $export = Cache::get("export_{$id}");

        if (!$export) {
            return response()->json(['success' => false, 'message' => 'Export not found'], 404);
        }

        return response()->json(['success' => true, 'data' => $export]);
    }

    public function download(string $id): StreamedResponse|JsonResponse
    {
        $export = Cache::get("export_{$id}");

        if (!$export) {
            return response()->json(['success' => false, 'message' => 'Export not found'], 404);
        }

        $data = $export['data'] ?? [];
        $filename = $export['filename'] ?? "export_{$id}.csv";

        return $this->generateCsv(
            array_keys($data[0] ?? []),
            array_map('array_values', $data),
            $filename
        );
    }

    protected function generateCsv(array $headers, array $rows, string $filename): StreamedResponse
    {
        return response()->streamDownload(function () use ($headers, $rows) {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, $headers);
            foreach ($rows as $row) {
                fputcsv($handle, $row);
            }
            fclose($handle);
        }, $filename, ['Content-Type' => 'text/csv']);
    }
}
