<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Supabase Diagnostic</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-gray-100 p-8">
    <div class="max-w-4xl mx-auto space-y-6">
        <h1 class="text-3xl font-bold">Supabase Configuration Diagnostic</h1>
        
        <!-- Backend Check -->
        <div class="bg-white rounded-lg shadow p-6">
            <h2 class="text-xl font-semibold mb-4">1. Backend Environment Check</h2>
            <div class="space-y-2 font-mono text-sm">
                <div>SUPABASE_URL: <span class="text-blue-600">{{ env('SUPABASE_URL') }}</span></div>
                <div>URL Valid: <span class="{{ str_contains(env('SUPABASE_URL'), 'ggytrjishfbbkceyltxb') ? 'text-green-600' : 'text-red-600' }}">
                    {{ str_contains(env('SUPABASE_URL'), 'ggytrjishfbbkceyltxb') ? '✅ Yes' : '❌ No' }}
                </span></div>
                <div>ANON_KEY Length: <span class="{{ strlen(env('SUPABASE_ANON_KEY')) > 100 ? 'text-green-600' : 'text-red-600' }}">
                    {{ strlen(env('SUPABASE_ANON_KEY')) }} chars {{ strlen(env('SUPABASE_ANON_KEY')) > 100 ? '✅' : '❌ Too short!' }}
                </span></div>
                <div>Has placeholder?: <span class="{{ str_contains(env('SUPABASE_ANON_KEY'), 'placeholder') ? 'text-red-600' : 'text-green-600' }}">
                    {{ str_contains(env('SUPABASE_ANON_KEY'), 'placeholder') ? '❌ YES - REPLACE IT!' : '✅ No' }}
                </span></div>
            </div>
        </div>

        <!-- Frontend Check -->
        <div class="bg-white rounded-lg shadow p-6">
            <h2 class="text-xl font-semibold mb-4">2. Frontend Environment Check</h2>
            <div id="frontend-check" class="space-y-2 font-mono text-sm">
                <div>Loading...</div>
            </div>
        </div>

        <!-- Connection Test -->
        <div class="bg-white rounded-lg shadow p-6">
            <h2 class="text-xl font-semibold mb-4">3. Connection Test</h2>
            <button id="test-connection" class="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">
                Test Supabase Connection
            </button>
            <div id="connection-result" class="mt-4"></div>
        </div>

        <!-- Auth Test -->
        <div class="bg-white rounded-lg shadow p-6">
            <h2 class="text-xl font-semibold mb-4">4. Authentication Test</h2>
            <div class="space-y-4">
                <div>
                    <input type="email" id="test-email" placeholder="test@example.com" 
                           class="border rounded px-3 py-2 w-full max-w-xs">
                </div>
                <div>
                    <input type="password" id="test-password" placeholder="password123" 
                           class="border rounded px-3 py-2 w-full max-w-xs">
                </div>
                <button id="test-signup" class="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600">
                    Test Sign Up
                </button>
                <div id="auth-result" class="mt-4"></div>
            </div>
        </div>

        <!-- Manual Key Input -->
        <div class="bg-white rounded-lg shadow p-6">
            <h2 class="text-xl font-semibold mb-4">5. Manual Key Test</h2>
            <p class="text-sm text-gray-600 mb-4">Paste your anon key here to test it directly:</p>
            <textarea id="manual-key" rows="3" class="w-full border rounded p-2 font-mono text-xs" 
                      placeholder="Paste your anon public key here..."></textarea>
            <button id="test-manual" class="mt-2 bg-purple-500 text-white px-4 py-2 rounded hover:bg-purple-600">
                Test This Key
            </button>
            <div id="manual-result" class="mt-4"></div>
        </div>
    </div>

    <script type="module">
        // Import Supabase
        import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
        
        // Get values from Laravel
        const envUrl = @json(env('VITE_SUPABASE_URL'));
        const envKey = @json(env('VITE_SUPABASE_ANON_KEY'));
        
        // Frontend check
        const frontendCheck = document.getElementById('frontend-check');
        frontendCheck.innerHTML = `
            <div>VITE_SUPABASE_URL: <span class="text-blue-600">${envUrl || 'NOT SET'}</span></div>
            <div>URL Valid: <span class="${envUrl && envUrl.includes('ggytrjishfbbkceyltxb') ? 'text-green-600' : 'text-red-600'}">
                ${envUrl && envUrl.includes('ggytrjishfbbkceyltxb') ? '✅ Yes' : '❌ No'}
            </span></div>
            <div>ANON_KEY Length: <span class="${envKey && envKey.length > 100 ? 'text-green-600' : 'text-red-600'}">
                ${envKey ? envKey.length : 0} chars ${envKey && envKey.length > 100 ? '✅' : '❌ Too short!'}
            </span></div>
            <div>Has placeholder?: <span class="${envKey && envKey.includes('placeholder') ? 'text-red-600' : 'text-green-600'}">
                ${envKey && envKey.includes('placeholder') ? '❌ YES - REPLACE IT!' : '✅ No'}
            </span></div>
            <div>Key Preview: <span class="text-gray-600">${envKey ? envKey.substring(0, 50) + '...' : 'NOT SET'}</span></div>
        `;
        
        // Connection test
        document.getElementById('test-connection').addEventListener('click', async () => {
            const resultDiv = document.getElementById('connection-result');
            resultDiv.innerHTML = '<div class="text-blue-600">Testing connection...</div>';
            
            try {
                if (!envUrl || !envKey) {
                    throw new Error('Missing environment variables');
                }
                
                if (envKey.includes('placeholder')) {
                    throw new Error('You are still using placeholder keys! Please update your .env file with real keys.');
                }
                
                const supabase = createClient(envUrl, envKey);
                const { data, error } = await supabase.auth.getSession();
                
                if (error) {
                    resultDiv.innerHTML = `<div class="text-red-600">❌ Connection Error: ${error.message}</div>`;
                } else {
                    resultDiv.innerHTML = `<div class="text-green-600">✅ Connection successful! Supabase is working.</div>`;
                }
            } catch (err) {
                resultDiv.innerHTML = `<div class="text-red-600">❌ Error: ${err.message}</div>`;
            }
        });
        
        // Auth test
        document.getElementById('test-signup').addEventListener('click', async () => {
            const email = document.getElementById('test-email').value;
            const password = document.getElementById('test-password').value;
            const resultDiv = document.getElementById('auth-result');
            
            if (!email || !password) {
                resultDiv.innerHTML = '<div class="text-red-600">Please enter email and password</div>';
                return;
            }
            
            resultDiv.innerHTML = '<div class="text-blue-600">Testing sign up...</div>';
            
            try {
                if (!envUrl || !envKey) {
                    throw new Error('Missing environment variables');
                }
                
                if (envKey.includes('placeholder')) {
                    throw new Error('You are still using placeholder keys!');
                }
                
                const supabase = createClient(envUrl, envKey);
                const { data, error } = await supabase.auth.signUp({ email, password });
                
                if (error) {
                    resultDiv.innerHTML = `<div class="text-red-600">❌ Auth Error: ${error.message}</div>`;
                } else {
                    resultDiv.innerHTML = `<div class="text-green-600">✅ Sign up successful! Check your email for confirmation.</div>`;
                }
            } catch (err) {
                resultDiv.innerHTML = `<div class="text-red-600">❌ Error: ${err.message}</div>`;
            }
        });
        
        // Manual key test
        document.getElementById('test-manual').addEventListener('click', async () => {
            const manualKey = document.getElementById('manual-key').value.trim();
            const resultDiv = document.getElementById('manual-result');
            
            if (!manualKey) {
                resultDiv.innerHTML = '<div class="text-red-600">Please paste your anon key</div>';
                return;
            }
            
            resultDiv.innerHTML = '<div class="text-blue-600">Testing your key...</div>';
            
            try {
                const testUrl = 'https://ggytrjishfbbkceyltxb.supabase.co';
                const supabase = createClient(testUrl, manualKey);
                const { data, error } = await supabase.auth.getSession();
                
                if (error) {
                    resultDiv.innerHTML = `<div class="text-red-600">❌ Invalid Key: ${error.message}</div>`;
                } else {
                    resultDiv.innerHTML = `
                        <div class="text-green-600">✅ This key works!</div>
                        <div class="mt-2 p-2 bg-green-50 rounded">
                            <p class="font-semibold">Copy this working key to your .env file:</p>
                            <code class="text-xs">SUPABASE_ANON_KEY=${manualKey}</code><br>
                            <code class="text-xs">VITE_SUPABASE_ANON_KEY=${manualKey}</code>
                        </div>
                    `;
                }
            } catch (err) {
                resultDiv.innerHTML = `<div class="text-red-600">❌ Error: ${err.message}</div>`;
            }
        });
    </script>
</body>
</html>