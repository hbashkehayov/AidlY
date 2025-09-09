#!/bin/bash

# Script to apply pending migrations to Supabase
# Make sure you have configured your Supabase project first

echo "🚀 Applying Supabase Migrations"
echo "================================"

# Check if .env.local exists
if [ ! -f .env.local ]; then
    echo "❌ Error: .env.local file not found"
    echo "Please create .env.local with your Supabase credentials"
    exit 1
fi

# Load environment variables
export $(cat .env.local | grep -v '^#' | xargs)

# Check required environment variables
if [ -z "$NEXT_PUBLIC_SUPABASE_URL" ] || [ -z "$NEXT_PUBLIC_SUPABASE_ANON_KEY" ]; then
    echo "❌ Error: Missing Supabase environment variables"
    echo "Please ensure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set in .env.local"
    exit 1
fi

echo "📋 Found the following migration files:"
ls -la supabase/migrations/

echo ""
echo "🔄 Applying migrations to Supabase..."
echo ""

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "❌ Supabase CLI is not installed"
    echo "Please install it with: npm install -g supabase"
    exit 1
fi

# Initialize Supabase if not already initialized
if [ ! -f supabase/config.toml ]; then
    echo "⚠️  Supabase project not initialized. Initializing now..."
    supabase init
fi

# Link to your Supabase project (you'll need to provide your project ID)
echo "📎 Linking to Supabase project..."
echo "Please enter your Supabase project ID (found in your Supabase dashboard URL):"
read -p "Project ID: " PROJECT_ID

if [ -z "$PROJECT_ID" ]; then
    echo "❌ Project ID is required"
    exit 1
fi

# Link the project
supabase link --project-ref $PROJECT_ID

# Push the migrations
echo ""
echo "🚀 Pushing migrations to Supabase..."
supabase db push

# Deploy Edge Functions
echo ""
echo "🔧 Deploying Edge Functions..."
supabase functions deploy send-email
supabase functions deploy leave-reminders

echo ""
echo "✅ Migrations and functions deployed successfully!"
echo ""
echo "⚠️  Important Notes:"
echo "1. The cron jobs (pg_cron) might need to be enabled in your Supabase dashboard"
echo "2. Go to Database > Extensions and enable 'pg_cron' if not already enabled"
echo "3. You may need to configure the cron jobs manually in the Supabase dashboard"
echo "4. Make sure to set up your Resend API key in Supabase Edge Function secrets:"
echo "   supabase secrets set RESEND_API_KEY=your_api_key_here"
echo "   supabase secrets set RESEND_FROM_EMAIL=noreply@yourdomain.com"
echo ""
echo "📊 To verify migrations were applied:"
echo "1. Check your Supabase dashboard > Database > Tables"
echo "2. Look for the new views: 'currently_absent' and 'upcoming_leaves'"
echo "3. Check that email_logs table has new indexes"
echo ""