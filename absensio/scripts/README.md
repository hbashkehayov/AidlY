# Database Seeders

This directory contains database seeding scripts for the Absensio application.

## Available Seeders

### Admin User Seeder
Creates a system administrator user for initial application access.

**Usage:**
```bash
npm run seed:admin
```

**Creates:**
- **Email:** admin@absensio.com
- **Password:** Admin123!@#
- **Role:** admin
- **Full Name:** System Administrator
- **Team:** Administration (as team leader)
- **Annual Leave:** 25 days

## Prerequisites

1. **Environment Configuration**
   Ensure your `.env.local` file contains:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
   SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
   ```

2. **Database Migrations**
   Make sure all database migrations have been applied to your Supabase project.

3. **Dependencies**
   Install required packages:
   ```bash
   npm install
   ```

## Security Notes

⚠️ **Important Security Considerations:**

1. **Change Default Password:** The seeder creates an admin user with a default password. **Change this immediately** after first login.

2. **Production Environment:** Never run seeders with default credentials in production. Create environment-specific admin users with secure passwords.

3. **Service Role Key:** The `SUPABASE_SERVICE_ROLE_KEY` bypasses Row Level Security (RLS). Keep this key secure and never expose it in client-side code.

## Troubleshooting

### Common Issues

**1. Missing Environment Variables**
```
❌ Missing required environment variables
```
- Solution: Check your `.env.local` file has the required Supabase credentials

**2. User Already Exists**
```
⚠️ Admin user already exists
```
- Solution: This is normal - the seeder won't create duplicate users

**3. Database Connection Error**
```
❌ Seeder failed: Invalid API key
```
- Solution: Verify your `SUPABASE_SERVICE_ROLE_KEY` is correct

**4. Profile Creation Failed**
```
❌ Profile creation failed
```
- Solution: Ensure database migrations are applied and the profiles table exists

### Manual Cleanup

If you need to remove a seeded admin user:

1. **Via Supabase Dashboard:**
   - Go to Authentication > Users
   - Delete the user `admin@absensio.com`
   - The profile will be automatically deleted due to CASCADE constraint

2. **Via SQL:**
   ```sql
   -- This will also delete the auth user due to CASCADE
   DELETE FROM profiles WHERE email = 'admin@absensio.com';
   ```

## Development Workflow

1. **Initial Setup:**
   ```bash
   # Apply database migrations first
   # Then seed admin user
   npm run seed:admin
   ```

2. **Start Development:**
   ```bash
   npm run dev
   ```

3. **Login as Admin:**
   - Navigate to `http://localhost:3000`
   - Email: `admin@absensio.com`
   - Password: `Admin123!@#`

4. **First Login Tasks:**
   - Change the default password
   - Update profile information
   - Create additional teams/users as needed

## Adding New Seeders

To create additional seeders:

1. Create a new script in `/scripts/`
2. Follow the pattern from `seed-admin.js`
3. Add to `package.json` scripts
4. Document in this README

Example structure:
```javascript
// scripts/seed-[name].js
require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');

// Your seeding logic here
```

## Help Command

For a quick reference of available seeders:
```bash
npm run seed:help
```