#!/bin/bash

# Apply new migrations to Supabase database
# Run this script after ensuring you have the correct DATABASE_URL in your .env

set -e

echo "🔄 Applying new Absensio migrations..."

# Check if we have the database connection
if [ ! -f ".env.local" ] && [ ! -f ".env" ]; then
    echo "❌ Error: No .env or .env.local file found."
    echo "Please create one with your DATABASE_URL or SUPABASE_DB_PASSWORD"
    exit 1
fi

# Load environment variables
if [ -f ".env.local" ]; then
    source .env.local
elif [ -f ".env" ]; then
    source .env
fi

# Check if supabase CLI is available
if command -v supabase &> /dev/null; then
    echo "✅ Using Supabase CLI to apply migrations..."
    supabase db push
    echo "✅ All migrations applied successfully via CLI!"
    exit 0
fi

# Fallback: Manual application instructions
echo "⚠️  Supabase CLI not found. Please apply migrations manually:"
echo ""
echo "1. Go to your Supabase project dashboard"
echo "2. Navigate to SQL Editor"
echo "3. Apply these migrations in order:"
echo ""
echo "   📁 004_holidays_table.sql - Bulgarian holidays and working days"
echo "   📁 005_audit_logs.sql - Comprehensive audit logging"
echo "   📁 006_performance_optimizations.sql - Database performance improvements"
echo ""
echo "4. Copy and paste each file's content and execute"
echo ""

# Show migration details
echo "🔍 Migration Details:"
echo ""
echo "📅 004_holidays_table.sql:"
echo "   - Adds Bulgarian holidays table (2024-2025)"
echo "   - Creates working days calculation functions"
echo "   - Adds working_days column to leave_requests"
echo "   - Updates existing leave requests with working days"
echo ""
echo "🔍 005_audit_logs.sql:"
echo "   - Creates comprehensive audit_logs table"
echo "   - Adds audit triggers to all important tables"
echo "   - Creates audit analysis functions"
echo "   - Schedules automatic cleanup (2 year retention)"
echo ""
echo "⚡ 006_performance_optimizations.sql:"
echo "   - Adds 25+ strategic database indexes"
echo "   - Creates 3 materialized views for dashboard performance"
echo "   - Adds complex query functions"
echo "   - Schedules automatic materialized view refresh"
echo ""

echo "🎯 After applying these migrations, your system will be 100% complete!"
echo ""
echo "💡 To verify migrations were applied, you can check:"
echo "   SELECT table_name FROM information_schema.tables WHERE table_name IN ('holidays', 'audit_logs');"
echo ""