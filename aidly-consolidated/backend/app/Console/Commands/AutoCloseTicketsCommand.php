<?php

namespace App\Console\Commands;

use App\Models\Ticket;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Carbon\Carbon;

class AutoCloseTicketsCommand extends Command
{
    /**
     * The name and signature of the console command.
     */
    protected $signature = 'tickets:auto-close
                            {--days=2 : Number of days without customer reply before auto-closing}
                            {--dry-run : Run without actually closing tickets}';

    /**
     * The console command description.
     */
    protected $description = 'Auto-close tickets that are pending/resolved without customer reply for specified days';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $days = (int) $this->option('days');
        $dryRun = $this->option('dry-run');
        $cutoffDate = Carbon::now()->subDays($days);

        $this->info("Looking for tickets to auto-close (no customer reply for {$days}+ days)...");

        if ($dryRun) {
            $this->warn('DRY RUN MODE - No tickets will be modified');
        }

        // Find tickets that are pending or resolved
        // AND have no customer reply in the last X days
        $ticketsToClose = Ticket::active()
            ->whereIn('status', [Ticket::STATUS_PENDING, Ticket::STATUS_RESOLVED])
            ->where(function ($query) use ($cutoffDate) {
                // Either the ticket was updated more than X days ago
                $query->where('updated_at', '<', $cutoffDate);
            })
            ->whereNotExists(function ($query) use ($cutoffDate) {
                // AND no customer comments exist in the last X days
                $query->select(DB::raw(1))
                    ->from('ticket_comments')
                    ->whereColumn('ticket_comments.ticket_id', 'tickets.id')
                    ->whereNotNull('ticket_comments.client_id') // Customer comment
                    ->where('ticket_comments.created_at', '>=', $cutoffDate);
            })
            ->get();

        $count = $ticketsToClose->count();

        if ($count === 0) {
            $this->info('No tickets found to auto-close.');
            return Command::SUCCESS;
        }

        $this->info("Found {$count} ticket(s) to auto-close.");

        $closedCount = 0;
        foreach ($ticketsToClose as $ticket) {
            $this->line("  - #{$ticket->ticket_number}: {$ticket->subject} (Status: {$ticket->status})");

            if (!$dryRun) {
                $previousStatus = $ticket->status;
                $ticket->status = Ticket::STATUS_CLOSED;
                $ticket->closed_at = now();
                $ticket->save();

                // Log the auto-close action in ticket history
                DB::table('ticket_history')->insert([
                    'id' => \Illuminate\Support\Str::uuid(),
                    'ticket_id' => $ticket->id,
                    'user_id' => null, // System action
                    'field_name' => 'status',
                    'old_value' => $previousStatus,
                    'new_value' => Ticket::STATUS_CLOSED,
                    'change_type' => 'auto_closed',
                    'created_at' => now(),
                ]);

                $closedCount++;

                Log::info("Auto-closed ticket #{$ticket->ticket_number}", [
                    'ticket_id' => $ticket->id,
                    'previous_status' => $previousStatus,
                    'days_inactive' => $days,
                ]);
            }
        }

        if ($dryRun) {
            $this->info("Would have closed {$count} ticket(s).");
        } else {
            $this->info("Successfully closed {$closedCount} ticket(s).");
        }

        return Command::SUCCESS;
    }
}
