<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Create ticket number sequence
        DB::statement('CREATE SEQUENCE IF NOT EXISTS ticket_number_seq START 1');

        // Extend users table (Laravel default already exists)
        Schema::table('users', function (Blueprint $table) {
            $table->string('role')->default('agent')->after('email'); // admin, supervisor, agent
            $table->string('department_id')->nullable()->after('role');
            $table->string('avatar_url')->nullable();
            $table->boolean('is_active')->default(true);
            $table->boolean('two_factor_enabled')->default(false);
            $table->string('two_factor_secret')->nullable();
            $table->timestamp('last_login_at')->nullable();
            $table->string('last_login_ip')->nullable();
            $table->timestamp('last_active_at')->nullable();
        });

        // Clients table
        Schema::create('clients', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('phone')->nullable();
            $table->string('company')->nullable();
            $table->text('notes')->nullable();
            $table->json('custom_fields')->nullable();
            $table->boolean('is_vip')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->index('email');
            $table->index('company');
        });

        // Categories table
        Schema::create('categories', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->text('description')->nullable();
            $table->uuid('parent_id')->nullable();
            $table->integer('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // Add self-referential foreign key after table exists
        Schema::table('categories', function (Blueprint $table) {
            $table->foreign('parent_id')->references('id')->on('categories')->nullOnDelete();
        });

        // Tickets table
        Schema::create('tickets', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('ticket_number')->unique();
            $table->string('subject', 500);
            $table->text('description');
            $table->text('description_html')->nullable();
            $table->string('status')->default('open'); // open, pending, on_hold, resolved, closed, cancelled
            $table->string('priority')->default('medium'); // low, medium, high, urgent
            $table->string('source')->default('web_form'); // email, web_form, chat, phone, api

            $table->uuid('client_id');
            $table->foreignId('assigned_agent_id')->nullable()->constrained('users')->nullOnDelete();
            $table->uuid('category_id')->nullable();

            $table->json('tags')->nullable();
            $table->json('custom_fields')->nullable();

            $table->boolean('is_spam')->default(false);
            $table->boolean('is_archived')->default(false);
            $table->boolean('is_deleted')->default(false);

            $table->timestamp('first_response_at')->nullable();
            $table->timestamp('first_viewed_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();

            $table->foreign('client_id')->references('id')->on('clients')->cascadeOnDelete();
            $table->foreign('category_id')->references('id')->on('categories')->nullOnDelete();

            $table->index('status');
            $table->index('priority');
            $table->index('assigned_agent_id');
            $table->index(['is_deleted', 'is_archived']);
        });

        // Ticket comments
        Schema::create('ticket_comments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('ticket_id');
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->uuid('client_id')->nullable();
            $table->text('content');
            $table->text('body_html')->nullable();
            $table->text('body_plain')->nullable();
            $table->boolean('is_internal_note')->default(false);
            $table->json('attachments')->nullable();
            $table->string('from_address')->nullable();
            $table->json('to_addresses')->nullable();
            $table->json('cc_addresses')->nullable();
            $table->string('subject')->nullable();
            $table->json('headers')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamps();

            $table->foreign('ticket_id')->references('id')->on('tickets')->cascadeOnDelete();
            $table->foreign('client_id')->references('id')->on('clients')->nullOnDelete();

            $table->index(['ticket_id', 'created_at']);
        });

        // Comment read tracking
        Schema::create('comment_reads', function (Blueprint $table) {
            $table->uuid('comment_id');
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamp('read_at')->useCurrent();

            $table->primary(['comment_id', 'user_id']);
            $table->foreign('comment_id')->references('id')->on('ticket_comments')->cascadeOnDelete();
        });

        // Ticket history
        Schema::create('ticket_history', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('ticket_id');
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action'); // created, updated, assigned, status_changed, etc.
            $table->string('field_name')->nullable();
            $table->text('old_value')->nullable();
            $table->text('new_value')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->foreign('ticket_id')->references('id')->on('tickets')->cascadeOnDelete();
            $table->index(['ticket_id', 'created_at']);
        });

        // Attachments
        Schema::create('attachments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('ticket_id');
            $table->uuid('comment_id')->nullable();
            $table->foreignId('uploaded_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->uuid('uploaded_by_client_id')->nullable();
            $table->string('file_name');
            $table->string('file_type')->nullable();
            $table->integer('file_size')->nullable();
            $table->string('storage_path');
            $table->string('mime_type')->nullable();
            $table->boolean('is_inline')->default(false);
            $table->timestamps();

            $table->foreign('ticket_id')->references('id')->on('tickets')->cascadeOnDelete();
            $table->foreign('comment_id')->references('id')->on('ticket_comments')->cascadeOnDelete();
            $table->foreign('uploaded_by_client_id')->references('id')->on('clients')->nullOnDelete();
        });

        // Email accounts
        Schema::create('email_accounts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('imap_host');
            $table->integer('imap_port')->default(993);
            $table->string('imap_encryption')->default('ssl');
            $table->string('smtp_host');
            $table->integer('smtp_port')->default(587);
            $table->string('smtp_encryption')->default('tls');
            $table->string('username');
            $table->text('password'); // encrypted
            $table->boolean('is_active')->default(true);
            $table->boolean('is_default')->default(false);
            $table->timestamp('last_fetched_at')->nullable();
            $table->timestamps();
        });

        // Email queue
        Schema::create('email_queue', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('email_account_id');
            $table->uuid('ticket_id')->nullable();
            $table->string('message_id')->nullable();
            $table->string('in_reply_to')->nullable();
            $table->string('from_address');
            $table->json('to_addresses');
            $table->json('cc_addresses')->nullable();
            $table->string('subject');
            $table->text('body_html')->nullable();
            $table->text('body_plain')->nullable();
            $table->json('attachments')->nullable();
            $table->string('status')->default('pending'); // pending, processing, sent, failed
            $table->text('error_message')->nullable();
            $table->integer('retry_count')->default(0);
            $table->timestamp('scheduled_at')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->foreign('email_account_id')->references('id')->on('email_accounts')->cascadeOnDelete();
            $table->foreign('ticket_id')->references('id')->on('tickets')->nullOnDelete();
            $table->index(['status', 'scheduled_at']);
        });

        // Notifications
        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('type'); // ticket_created, ticket_assigned, comment_added, etc.
            $table->morphs('notifiable'); // user or client
            $table->uuid('ticket_id')->nullable();
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->string('channel')->default('database'); // database, email, slack, sms
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->foreign('ticket_id')->references('id')->on('tickets')->cascadeOnDelete();
            $table->index(['notifiable_type', 'notifiable_id', 'is_read']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('email_queue');
        Schema::dropIfExists('email_accounts');
        Schema::dropIfExists('attachments');
        Schema::dropIfExists('ticket_history');
        Schema::dropIfExists('comment_reads');
        Schema::dropIfExists('ticket_comments');
        Schema::dropIfExists('tickets');
        Schema::dropIfExists('categories');
        Schema::dropIfExists('clients');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'role', 'department_id', 'avatar_url', 'is_active',
                'two_factor_enabled', 'two_factor_secret',
                'last_login_at', 'last_login_ip', 'last_active_at'
            ]);
        });

        DB::statement('DROP SEQUENCE IF EXISTS ticket_number_seq');
    }
};
