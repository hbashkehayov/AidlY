<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class TicketComment extends Model
{
    protected $keyType = 'string';
    public $incrementing = false;

    protected $fillable = [
        'ticket_id', 'user_id', 'client_id', 'content', 'body_html', 'body_plain',
        'is_internal_note', 'attachments', 'from_address', 'to_addresses',
        'cc_addresses', 'subject', 'headers', 'is_read'
    ];

    protected $casts = [
        'attachments' => 'array',
        'to_addresses' => 'array',
        'cc_addresses' => 'array',
        'headers' => 'array',
        'is_internal_note' => 'boolean',
        'is_read' => 'boolean',
    ];

    protected static function boot()
    {
        parent::boot();
        static::creating(fn($model) => $model->id = $model->id ?? (string) Str::uuid());
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(Ticket::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function commentAttachments(): HasMany
    {
        return $this->hasMany(Attachment::class, 'comment_id');
    }

    public function getAuthorNameAttribute(): string
    {
        if ($this->user) {
            return $this->user->name;
        }
        if ($this->client) {
            return $this->client->name;
        }
        return 'Unknown';
    }
}
