import { createClient } from '@supabase/supabase-js';

// Get Supabase credentials from environment variables or meta tags
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || document.querySelector('meta[name="supabase-url"]')?.content || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || document.querySelector('meta[name="supabase-anon-key"]')?.content || '';

// Clean up the URL (remove quotes if present)
const cleanUrl = supabaseUrl.replace(/['"]/g, '').trim();
const cleanKey = supabaseAnonKey.replace(/['"]/g, '').trim();

console.log('Supabase Configuration:', {
    url: cleanUrl ? cleanUrl.substring(0, 30) + '...' : 'NOT SET',
    keyPresent: !!cleanKey,
    keyLength: cleanKey.length
});

let supabase;

if (!cleanUrl || cleanUrl === 'your_supabase_project_url' || cleanUrl === 'https://your-project-ref.supabase.co' || 
    !cleanKey || cleanKey === 'your_supabase_anon_key' || cleanKey === 'your-anon-key') {
    console.error('⚠️ Supabase credentials not configured!');
    console.error('Please set the following in your .env file:');
    console.error('VITE_SUPABASE_URL=https://ggytrjishfbbkceyltxb.supabase.co');
    console.error('VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdneXRyamlzaGZiYmtjZXlsdHhiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU3Njc2NzksImV4cCI6MjA3MTM0MzY3OX0.owBZst0tD9DY2CGOh133n1BiFin883yGighRdrpnWl4');
    
    // Create a mock client that will show helpful error messages
    supabase = {
        auth: {
            signUp: async () => ({ error: { message: 'Supabase not configured. Check console for setup instructions.' } }),
            signInWithPassword: async () => ({ error: { message: 'Supabase not configured. Check console for setup instructions.' } }),
            signOut: async () => ({ error: { message: 'Supabase not configured. Check console for setup instructions.' } }),
            getSession: async () => ({ data: { session: null } }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } })
        },
        from: () => ({
            select: () => Promise.resolve({ data: [], error: null }),
            insert: () => Promise.resolve({ data: null, error: { message: 'Supabase not configured' } }),
            update: () => Promise.resolve({ data: null, error: { message: 'Supabase not configured' } })
        }),
        channel: () => ({
            on: () => ({ subscribe: () => ({}) })
        })
    };
} else {
    supabase = createClient(cleanUrl, cleanKey);
}

export { supabase };