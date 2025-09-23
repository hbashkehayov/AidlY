# 🔑 Get Your Supabase API Keys - Quick Guide

## Step 1: Open Your Supabase Dashboard
Click this link: https://supabase.com/dashboard/project/ggytrjishfbbkceyltxb/settings/api

## Step 2: Find Your Keys
On that page, you'll see:

### 1. **Project URL** ✅ 
   - Already configured: `https://ggytrjishfbbkceyltxb.supabase.co`

### 2. **anon public** key (You need this!)
   - Look for a box labeled "anon public"
   - It's a long string starting with `eyJ...`
   - Click the "Copy" button next to it

### 3. **service_role secret** key (You need this!)
   - Look for a box labeled "service_role (secret)"
   - Click "Reveal" to show it
   - Click the "Copy" button next to it

## Step 3: Update Your .env File

Replace these lines in `/root/ai-chatbot/.env`:

```env
# REPLACE THESE LINES:
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdneXRyamlzaGZiYmtjZXlsdHhiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQ2MDA4NDIsImV4cCI6MjA1MDE3Njg0Mn0.placeholder_anon_key

# WITH YOUR ACTUAL KEY (paste the anon public key here):
SUPABASE_ANON_KEY=paste_your_actual_anon_public_key_here
```

And:

```env
# REPLACE THIS LINE:
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdneXRyamlzaGZiYmtjZXlsdHhiIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTczNDYwMDg0MiwiZXhwIjoyMDUwMTc2ODQyfQ.placeholder_service_key

# WITH YOUR ACTUAL KEY (paste the service_role key here):
SUPABASE_SERVICE_ROLE_KEY=paste_your_actual_service_role_key_here
```

Also update:
```env
# REPLACE THIS:
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdneXRyamlzaGZiYmtjZXlsdHhiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQ2MDA4NDIsImV4cCI6MjA1MDE3Njg0Mn0.placeholder_anon_key

# WITH THE SAME ANON KEY:
VITE_SUPABASE_ANON_KEY=paste_your_actual_anon_public_key_here
```

## Step 4: Rebuild Your App

After updating the .env file, run:
```bash
npm run build
```

## What the Keys Look Like

Your real keys will look something like this (but longer):
- **anon key**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS...xyz123`
- **service_role key**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS...abc456`

## Still Having Issues?

1. Make sure you're copying the ENTIRE key (they're very long!)
2. Don't include any quotes or spaces
3. The anon key should be used in both `SUPABASE_ANON_KEY` and `VITE_SUPABASE_ANON_KEY`
4. After updating, always run `npm run build`

## Test Your Configuration
Visit: http://localhost:8000/test-supabase to verify everything works!