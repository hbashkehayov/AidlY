<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Supabase Connection Test</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-gray-100 p-8">
    <div class="max-w-2xl mx-auto bg-white rounded-lg shadow-md p-6">
        <h1 class="text-2xl font-bold mb-4">Supabase Configuration Test</h1>
        
        <div class="space-y-4">
            <div>
                <h2 class="font-semibold">Environment Variables:</h2>
                <pre class="bg-gray-100 p-2 rounded text-sm">
SUPABASE_URL: {{ substr(env('SUPABASE_URL'), 0, 40) }}...
VITE_SUPABASE_URL: {{ substr(env('VITE_SUPABASE_URL'), 0, 40) }}...
ANON_KEY: {{ env('SUPABASE_ANON_KEY') ? 'Set (length: ' . strlen(env('SUPABASE_ANON_KEY')) . ')' : 'Not Set' }}
                </pre>
            </div>
            
            <div>
                <h2 class="font-semibold">JavaScript Test:</h2>
                <div id="js-test" class="bg-gray-100 p-2 rounded">
                    <p>Testing connection...</p>
                </div>
            </div>
            
            <div>
                <h2 class="font-semibold">Auth Test:</h2>
                <button id="test-auth" class="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">
                    Test Authentication
                </button>
                <div id="auth-result" class="mt-2"></div>
            </div>
        </div>
    </div>

    <script type="module">
        import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
        
        // Get configuration from meta tags or environment
        const supabaseUrl = '{{ env('VITE_SUPABASE_URL') }}';
        const supabaseAnonKey = '{{ env('VITE_SUPABASE_ANON_KEY') }}';
        
        const jsTestDiv = document.getElementById('js-test');
        const authResultDiv = document.getElementById('auth-result');
        
        // Test configuration
        if (!supabaseUrl || supabaseUrl.includes('your-project')) {
            jsTestDiv.innerHTML = `
                <p class="text-red-600">❌ Supabase URL not configured properly</p>
                <p class="text-sm">Current URL: ${supabaseUrl}</p>
            `;
        } else if (!supabaseAnonKey || supabaseAnonKey.includes('your-anon-key') || supabaseAnonKey.includes('placeholder')) {
            jsTestDiv.innerHTML = `
                <p class="text-orange-600">⚠️ Supabase Anon Key needs to be updated</p>
                <p class="text-sm">You need to get your actual API keys from Supabase dashboard</p>
            `;
        } else {
            try {
                const supabase = createClient(supabaseUrl, supabaseAnonKey);
                jsTestDiv.innerHTML = `
                    <p class="text-green-600">✅ Supabase client created successfully</p>
                    <p class="text-sm">URL: ${supabaseUrl}</p>
                `;
                
                // Test authentication
                document.getElementById('test-auth').addEventListener('click', async () => {
                    authResultDiv.innerHTML = '<p>Testing...</p>';
                    
                    try {
                        const { data, error } = await supabase.auth.getSession();
                        
                        if (error) {
                            authResultDiv.innerHTML = `
                                <p class="text-red-600">Auth Error: ${error.message}</p>
                            `;
                        } else {
                            authResultDiv.innerHTML = `
                                <p class="text-green-600">✅ Auth working! Session: ${data.session ? 'Active' : 'No session'}</p>
                            `;
                        }
                    } catch (err) {
                        authResultDiv.innerHTML = `
                            <p class="text-red-600">Connection Error: ${err.message}</p>
                        `;
                    }
                });
                
            } catch (error) {
                jsTestDiv.innerHTML = `
                    <p class="text-red-600">❌ Error creating Supabase client</p>
                    <p class="text-sm">${error.message}</p>
                `;
            }
        }
    </script>
</body>
</html>