<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\DB;

class Ticket extends Model
{
    use HasFactory;
    protected $keyType = 'string';
    public $incrementing = false;

    const STATUS_OPEN = 'open';
    const STATUS_PENDING = 'pending';
    const STATUS_ON_HOLD = 'on_hold';
    const STATUS_RESOLVED = 'resolved';
    const STATUS_CLOSED = 'closed';
    const STATUS_CANCELLED = 'cancelled';

    const PRIORITY_LOW = 'low';
    const PRIORITY_MEDIUM = 'medium';
    const PRIORITY_HIGH = 'high';
    const PRIORITY_URGENT = 'urgent';

    protected $fillable = [
        'subject', 'description', 'description_html', 'status', 'priority', 'source',
        'client_id', 'assigned_agent_id', 'category_id', 'tags', 'custom_fields',
        'is_spam', 'is_archived', 'first_response_at', 'resolved_at', 'closed_at',
        'public_token', 'needs_response'
    ];

    protected $casts = [
        'tags' => 'array',
        'custom_fields' => 'array',
        'is_spam' => 'boolean',
        'is_archived' => 'boolean',
        'is_deleted' => 'boolean',
        'needs_response' => 'boolean',
        'first_response_at' => 'datetime',
        'first_viewed_at' => 'datetime',
        'resolved_at' => 'datetime',
        'closed_at' => 'datetime',
    ];

    protected $hidden = ['is_deleted', 'public_token'];

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($ticket) {
            $ticket->id = $ticket->id ?? (string) Str::uuid();
            $ticket->ticket_number = $ticket->ticket_number ?? static::generateTicketNumber();
            $ticket->public_token = $ticket->public_token ?? static::generatePublicToken();
        });

        static::updating(function ($ticket) {
            if ($ticket->isDirty('status')) {
                if ($ticket->status === self::STATUS_RESOLVED && !$ticket->resolved_at) {
                    $ticket->resolved_at = now();
                }
                if ($ticket->status === self::STATUS_CLOSED && !$ticket->closed_at) {
                    $ticket->closed_at = now();
                }
            }
        });
    }

    public static function generateTicketNumber(): string
    {
        $sequence = DB::select("SELECT nextval('ticket_number_seq') as number")[0]->number;
        return 'TKT-' . str_pad($sequence, 6, '0', STR_PAD_LEFT);
    }

    public static function generatePublicToken(): string
    {
        return bin2hex(random_bytes(32)); // 64 character hex token
    }

    public static function findByPublicToken(string $token): ?self
    {
        return static::where('public_token', $token)->first();
    }

    // Relationships
    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function assignedAgent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_agent_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(TicketComment::class)->orderBy('created_at', 'asc');
    }

    public function history(): HasMany
    {
        return $this->hasMany(TicketHistory::class)->orderBy('created_at', 'desc');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(Attachment::class)->whereNull('comment_id');
    }

    // Scopes
    public function scopeActive($query)
    {
        return $query->where('is_deleted', false)->where('is_archived', false);
    }

    public function scopeByStatus($query, $status)
    {
        return $query->where('status', $status);
    }

    public function scopeByPriority($query, $priority)
    {
        return $query->where('priority', $priority);
    }

    public function scopeUnassigned($query)
    {
        return $query->whereNull('assigned_agent_id');
    }

    public function scopeAssignedTo($query, $agentId)
    {
        return $query->where('assigned_agent_id', $agentId);
    }

    // Helpers
    public function isOpen(): bool
    {
        return in_array($this->status, [self::STATUS_OPEN, self::STATUS_PENDING, self::STATUS_ON_HOLD]);
    }

    public function isClosed(): bool
    {
        return in_array($this->status, [self::STATUS_RESOLVED, self::STATUS_CLOSED, self::STATUS_CANCELLED]);
    }
}
