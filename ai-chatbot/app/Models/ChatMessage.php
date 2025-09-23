<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Services\SupabaseService;

class ChatMessage extends Model
{
    protected $fillable = [
        'session_id',
        'message',
        'role',
        'user_id',
        'created_at',
        'updated_at'
    ];

    protected $casts = [
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    public $timestamps = false; // We'll handle timestamps manually for Supabase

    protected $supabase;

    public function __construct(array $attributes = [])
    {
        parent::__construct($attributes);
        $this->supabase = app(SupabaseService::class);
    }

    public static function createMessage(array $data)
    {
        $supabase = app(SupabaseService::class);
        return $supabase->insert('messages', $data);
    }

    public static function getConversation(string $sessionId)
    {
        $supabase = app(SupabaseService::class);
        return $supabase->select(
            'messages',
            '*',
            ['session_id' => "eq.{$sessionId}"],
            false
        );
    }

    public static function getUserConversations(string $userId)
    {
        $supabase = app(SupabaseService::class);
        return $supabase->select(
            'messages',
            'session_id, MIN(created_at) as started_at, MAX(created_at) as last_message_at, COUNT(*) as message_count',
            ['user_id' => "eq.{$userId}"],
            false
        );
    }
}