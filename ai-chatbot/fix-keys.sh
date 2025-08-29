#!/bin/bash

echo "================================================"
echo "Supabase Key Configuration Fix"
echo "================================================"
echo ""
echo "Your .env file still has PLACEHOLDER keys!"
echo ""
echo "Please follow these steps:"
echo ""
echo "1. Open this link in your browser:"
echo "   https://supabase.com/dashboard/project/ggytrjishfbbkceyltxb/settings/api"
echo ""
echo "2. You need to copy TWO keys:"
echo "   - anon public (it's visible immediately)"
echo "   - service_role secret (click 'Reveal' first)"
echo ""
echo "3. These keys are VERY LONG (200+ characters each)"
echo "   They look like: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....(lots more characters)"
echo ""
echo "Press Enter when you have both keys ready..."
read

echo ""
echo "Paste your 'anon public' key here and press Enter:"
read ANON_KEY

if [[ ! "$ANON_KEY" =~ ^eyJ.* ]] || [[ ${#ANON_KEY} -lt 100 ]]; then
    echo "ERROR: That doesn't look like a valid Supabase anon key"
    echo "It should start with 'eyJ' and be very long (200+ characters)"
    exit 1
fi

echo ""
echo "Paste your 'service_role secret' key here and press Enter:"
read SERVICE_KEY

if [[ ! "$SERVICE_KEY" =~ ^eyJ.* ]] || [[ ${#SERVICE_KEY} -lt 100 ]]; then
    echo "ERROR: That doesn't look like a valid Supabase service key"
    echo "It should start with 'eyJ' and be very long (200+ characters)"
    exit 1
fi

echo ""
echo "Updating .env file..."

# Backup current .env
cp .env .env.backup

# Update the keys in .env
sed -i "s|SUPABASE_ANON_KEY=.*|SUPABASE_ANON_KEY=$ANON_KEY|" .env
sed -i "s|SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=$SERVICE_KEY|" .env
sed -i "s|VITE_SUPABASE_ANON_KEY=.*|VITE_SUPABASE_ANON_KEY=$ANON_KEY|" .env

echo "✅ Keys updated in .env"
echo ""
echo "Clearing caches..."
php artisan config:clear
php artisan cache:clear

echo ""
echo "Rebuilding assets..."
npm run build

echo ""
echo "✅ Done! Your Supabase configuration should now work."
echo ""
echo "Test it at: http://localhost:8000/diagnose"