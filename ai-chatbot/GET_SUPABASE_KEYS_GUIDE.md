# How to Get Your Supabase API Keys

This guide will walk you through getting your actual Supabase API keys and updating your .env file.

## Step 1: Access Your Supabase Dashboard

1. Open your web browser and go to: https://supabase.com/dashboard
2. Log in with your Supabase account credentials
3. You should see your project dashboard

## Step 2: Navigate to Your Project Settings

1. In the Supabase dashboard, locate your project: `ggytrjishfbbkceyltxb`
2. Click on your project to open it
3. In the left sidebar, click on the **gear icon** (Settings)
4. In the Settings menu, click on **API**

**Screenshot reference**: The API settings page should look like this:
![Supabase API Settings](https://supabase.com/docs/img/api/api-url-anon-key.png)

## Step 3: Copy Your API Keys

On the API settings page, you'll find:

### Project URL
- This should be: `https://ggytrjishfbbkceyltxb.supabase.co`
- ✅ This is already correct in your .env file

### API Keys Section
You'll see two important keys:

1. **anon public key** - This is safe to use in your frontend
2. **service_role secret key** - This should NEVER be exposed in frontend code

**Important**: 
- Click the "eye" icon next to each key to reveal the full key
- Copy each key completely (they are very long strings)

## Step 4: Update Your .env File

Replace the placeholder keys in your .env file with your actual keys:

```bash
# Current placeholder keys (REPLACE THESE):
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdneXRyamlzaGZiYmtjZXlsdHhiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQ2MDA4NDIsImV4cCI6MjA1MDE3Njg0Mn0.placeholder_anon_key
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdneXRyamlzaGZiYmtjZXlsdHhiIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTczNDYwMDg0MiwiZXhwIjoyMDUwMTc2ODQyfQ.placeholder_service_key
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdneXRyamlzaGZiYmtjZXlsdHhiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQ2MDA4NDIsImV4cCI6MjA1MDE3Njg0Mn0.placeholder_anon_key

# Replace with your ACTUAL keys from Supabase dashboard:
SUPABASE_ANON_KEY=YOUR_ACTUAL_ANON_KEY_HERE
SUPABASE_SERVICE_ROLE_KEY=YOUR_ACTUAL_SERVICE_ROLE_KEY_HERE  
VITE_SUPABASE_ANON_KEY=YOUR_ACTUAL_ANON_KEY_HERE
```

## Step 5: Verify Your Keys

Your actual keys should:
- Be very long strings (typically 100+ characters)
- Start with `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.`
- Have different content after the first dot
- NOT contain the word "placeholder"

## Additional Resources

- **Supabase Documentation**: https://supabase.com/docs/guides/api/api-keys
- **API Settings Direct Link**: https://supabase.com/dashboard/project/ggytrjishfbbkceyltxb/settings/api

## Security Notes

⚠️ **Important Security Reminders**:
- Never commit your actual API keys to version control
- The service_role key has admin privileges - keep it secret
- Only use the anon key in frontend/client-side code
- Consider adding `.env` to your `.gitignore` file if it's not already there

## Troubleshooting

If you can't find your project:
1. Make sure you're logged into the correct Supabase account
2. Check if you have access to the project `ggytrjishfbbkceyltxb`
3. Contact your team lead if this is a shared project

If the keys don't work:
1. Double-check you copied the entire key
2. Make sure there are no extra spaces or line breaks
3. Regenerate the keys from the Supabase dashboard if needed