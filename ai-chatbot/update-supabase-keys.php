<?php
// This script will help you update your Supabase keys

echo "\n=================================\n";
echo "Supabase Key Configuration Helper\n";
echo "=================================\n\n";

echo "Please follow these steps:\n\n";
echo "1. Go to: https://supabase.com/dashboard/project/ggytrjishfbbkceyltxb/settings/api\n";
echo "2. Copy your 'anon public' key\n";
echo "3. Copy your 'service_role secret' key\n\n";

echo "Enter your anon public key (it should start with eyJ): ";
$anon_key = trim(fgets(STDIN));

if (empty($anon_key) || !str_starts_with($anon_key, 'eyJ')) {
    echo "Error: Invalid anon key. It should start with 'eyJ'\n";
    exit(1);
}

echo "Enter your service_role secret key (it should start with eyJ): ";
$service_key = trim(fgets(STDIN));

if (empty($service_key) || !str_starts_with($service_key, 'eyJ')) {
    echo "Error: Invalid service role key. It should start with 'eyJ'\n";
    exit(1);
}

// Read current .env file
$env_file = __DIR__ . '/.env';
$env_content = file_get_contents($env_file);

// Replace the keys
$env_content = preg_replace(
    '/SUPABASE_ANON_KEY=.*/',
    'SUPABASE_ANON_KEY=' . $anon_key,
    $env_content
);

$env_content = preg_replace(
    '/SUPABASE_SERVICE_ROLE_KEY=.*/',
    'SUPABASE_SERVICE_ROLE_KEY=' . $service_key,
    $env_content
);

$env_content = preg_replace(
    '/VITE_SUPABASE_ANON_KEY=.*/',
    'VITE_SUPABASE_ANON_KEY=' . $anon_key,
    $env_content
);

// Write back to .env
file_put_contents($env_file, $env_content);

echo "\n✅ Keys updated successfully!\n";
echo "Now running: npm run build\n\n";

// Run npm build
exec('npm run build 2>&1', $output, $return_var);
echo implode("\n", $output) . "\n";

if ($return_var === 0) {
    echo "\n✅ Build completed successfully!\n";
    echo "Your Supabase configuration should now be working.\n";
    echo "Visit http://localhost:8000 to test it.\n";
} else {
    echo "\n❌ Build failed. Please run 'npm run build' manually.\n";
}