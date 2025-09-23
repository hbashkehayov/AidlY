#!/usr/bin/env node

/**
 * Admin User Seeder for Absensio
 * 
 * Creates an admin user with the following credentials:
 * - Email: admin@absensio.com
 * - Password: Admin123!@#
 * - Role: admin
 * - Full Name: System Administrator
 * 
 * Usage: npm run seed:admin
 */

require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing required environment variables:');
  console.error('   - NEXT_PUBLIC_SUPABASE_URL');
  console.error('   - SUPABASE_SERVICE_ROLE_KEY');
  console.error('');
  console.error('Please check your .env.local file');
  process.exit(1);
}

// Create Supabase client with service role key (bypasses RLS)
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

const ADMIN_USER = {
  email: 'admin@absensio.com',
  password: 'Admin123!@#',
  full_name: 'System Administrator',
  role: 'admin'
};

async function createAdminUser() {
  console.log('🚀 Starting admin user seeder...');
  console.log('');

  try {
    // Check if admin user already exists
    console.log('🔍 Checking if admin user already exists...');
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('email, role')
      .eq('email', ADMIN_USER.email)
      .single();

    if (existingProfile) {
      console.log(`⚠️  Admin user already exists:`);
      console.log(`   Email: ${existingProfile.email}`);
      console.log(`   Role: ${existingProfile.role}`);
      console.log('');
      console.log('💡 If you need to reset the password, delete the user first or use Supabase dashboard');
      return;
    }

    // Create auth user
    console.log('👤 Creating Supabase auth user...');
    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: ADMIN_USER.email,
      password: ADMIN_USER.password,
      email_confirm: true, // Auto-confirm email
      user_metadata: {
        full_name: ADMIN_USER.full_name,
        role: ADMIN_USER.role
      }
    });

    if (authError) {
      throw new Error(`Auth user creation failed: ${authError.message}`);
    }

    console.log(`✅ Auth user created with ID: ${authUser.user.id}`);

    // Create profile record
    console.log('📝 Creating user profile...');
    const { error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: authUser.user.id,
        email: ADMIN_USER.email,
        full_name: ADMIN_USER.full_name,
        role: ADMIN_USER.role,
        annual_leave_days: 25, // Admin gets 25 days
        used_leave_days: 0,
        metadata: {
          created_by: 'seeder',
          is_system_admin: true,
          seeded_at: new Date().toISOString()
        }
      });

    if (profileError) {
      throw new Error(`Profile creation failed: ${profileError.message}`);
    }

    console.log('✅ User profile created successfully');
    console.log('');
    console.log('🎉 Admin user seeding completed successfully!');
    console.log('');
    console.log('📋 Admin Login Credentials:');
    console.log(`   Email: ${ADMIN_USER.email}`);
    console.log(`   Password: ${ADMIN_USER.password}`);
    console.log(`   Role: ${ADMIN_USER.role}`);
    console.log('');
    console.log('🔒 Security Note: Please change the password after first login!');
    console.log('');
    
  } catch (error) {
    console.error('❌ Seeder failed:', error.message);
    console.error('');
    console.error('🔧 Troubleshooting:');
    console.error('   1. Check your .env.local file has correct Supabase credentials');
    console.error('   2. Ensure your Supabase project is running');
    console.error('   3. Verify the service role key has admin permissions');
    console.error('   4. Check database migrations have been applied');
    process.exit(1);
  }
}

async function createSampleTeam() {
  console.log('🏢 Creating sample team for admin...');
  
  try {
    // Check if sample team exists
    const { data: existingTeam } = await supabase
      .from('teams')
      .select('id, name')
      .eq('name', 'Administration')
      .single();

    if (existingTeam) {
      console.log('✅ Administration team already exists');
      return existingTeam.id;
    }

    // Create Administration team
    const { data: team, error } = await supabase
      .from('teams')
      .insert({
        name: 'Administration',
        description: 'System administration and management team',
        max_on_leave: 1
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Team creation failed: ${error.message}`);
    }

    console.log(`✅ Administration team created with ID: ${team.id}`);
    return team.id;

  } catch (error) {
    console.warn('⚠️  Could not create sample team:', error.message);
    return null;
  }
}

async function assignAdminToTeam(teamId) {
  if (!teamId) return;
  
  console.log('👥 Assigning admin to Administration team...');
  
  try {
    // Get admin profile
    const { data: adminProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', ADMIN_USER.email)
      .single();

    if (!adminProfile) {
      throw new Error('Admin profile not found');
    }

    // Update profile with team assignment
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ team_id: teamId })
      .eq('id', adminProfile.id);

    if (updateError) {
      throw new Error(`Team assignment failed: ${updateError.message}`);
    }

    // Set admin as team leader
    const { error: teamUpdateError } = await supabase
      .from('teams')
      .update({ team_leader_id: adminProfile.id })
      .eq('id', teamId);

    if (teamUpdateError) {
      throw new Error(`Team leader assignment failed: ${teamUpdateError.message}`);
    }

    console.log('✅ Admin assigned to Administration team as team leader');

  } catch (error) {
    console.warn('⚠️  Could not assign admin to team:', error.message);
  }
}

// Main execution
async function main() {
  await createAdminUser();
  const teamId = await createSampleTeam();
  await assignAdminToTeam(teamId);
  
  console.log('🏁 Seeding process completed!');
  console.log('');
  console.log('🌐 Next steps:');
  console.log('   1. Start your application: npm run dev');
  console.log('   2. Navigate to: http://localhost:3000');
  console.log('   3. Login with the admin credentials above');
  console.log('   4. Change the default password in Profile settings');
  process.exit(0);
}

// Handle uncaught errors
process.on('unhandledRejection', (error) => {
  console.error('❌ Unhandled error:', error);
  process.exit(1);
});

main();