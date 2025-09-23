#!/bin/bash

# Test script for Supabase Edge Function yearly reset
# This approach doesn't require database migrations

echo "=== Supabase Edge Function Yearly Reset Test ==="
echo ""

# Configuration
BASE_URL="http://localhost:3000"
SUPABASE_URL="https://yrbwqnaedyjrntujexsy.supabase.co"
SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlyYndxbmFlZHlqcm50dWpleHN5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY4ODcxOTMsImV4cCI6MjA3MjQ2MzE5M30.skmhDEtpo03MqEDLWK7a4fnKJrc4p967lzL1kvS-DS8"
SUPABASE_SERVICE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlyYndxbmFlZHlqcm50dWpleHN5Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Njg4NzE5MywiZXhwIjoyMDcyNDYzMTkzfQ.Hc0NV6_JAPbWus13bZwgYPMlmfvBJg4ZJZRtbCPpGTE"

# Color codes
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${YELLOW}Testing Edge Function approach (no database migration needed)${NC}"
echo ""

# Test 1: Direct Edge Function call - Check status
test_edge_function_check() {
    echo -e "\n${YELLOW}Test 1: Direct Edge Function - Check Status${NC}"
    echo "URL: ${SUPABASE_URL}/functions/v1/yearly-leave-reset?action=check"

    curl -s -X GET \
        "${SUPABASE_URL}/functions/v1/yearly-leave-reset?action=check" \
        -H "Authorization: Bearer ${SUPABASE_ANON_KEY}" \
        -H "Content-Type: application/json" | python3 -m json.tool 2>/dev/null || \
        echo -e "${RED}Edge function not deployed or error occurred${NC}"
}

# Test 2: Direct Edge Function call - Perform reset
test_edge_function_reset() {
    echo -e "\n${YELLOW}Test 2: Direct Edge Function - Perform Reset${NC}"
    echo "URL: ${SUPABASE_URL}/functions/v1/yearly-leave-reset?action=reset"

    curl -s -X POST \
        "${SUPABASE_URL}/functions/v1/yearly-leave-reset?action=reset" \
        -H "Authorization: Bearer ${SUPABASE_SERVICE_KEY}" \
        -H "Content-Type: application/json" \
        -d '{
            "carryForwardDays": 5,
            "forceReset": false
        }' | python3 -m json.tool 2>/dev/null || \
        echo -e "${RED}Edge function not deployed or error occurred${NC}"
}

# Test 3: Via Next.js API endpoint - Check
test_nextjs_edge_check() {
    echo -e "\n${YELLOW}Test 3: Next.js API Endpoint (Edge) - Check Status${NC}"
    echo "URL: ${BASE_URL}/api/leave-balance/edge-reset"

    curl -s -X GET \
        "${BASE_URL}/api/leave-balance/edge-reset" \
        -H "Accept: application/json" | python3 -m json.tool 2>/dev/null || \
        echo -e "${YELLOW}Next.js server may not be running or endpoint error${NC}"
}

# Test 4: Via Next.js API endpoint - Reset (requires auth)
test_nextjs_edge_reset() {
    echo -e "\n${YELLOW}Test 4: Next.js API Endpoint (Edge) - Perform Reset${NC}"
    echo "URL: ${BASE_URL}/api/leave-balance/edge-reset"
    echo -e "${YELLOW}Note: This requires authentication. Will show unauthorized if not logged in.${NC}"

    curl -s -X POST \
        "${BASE_URL}/api/leave-balance/edge-reset" \
        -H "Content-Type: application/json" \
        -H "Accept: application/json" \
        -d '{
            "carryForwardDays": 5,
            "forceReset": false
        }' | python3 -m json.tool 2>/dev/null || \
        echo -e "${YELLOW}Authentication required or server not running${NC}"
}

# Deploy instructions
show_deploy_instructions() {
    echo -e "\n${GREEN}=== How to Deploy the Edge Function ===${NC}"
    echo ""
    echo "1. Install Supabase CLI (if not already installed):"
    echo "   npm install -g supabase"
    echo ""
    echo "2. Link your project:"
    echo "   cd absensio-fallback"
    echo "   supabase link --project-ref yrbwqnaedyjrntujexsy"
    echo ""
    echo "3. Deploy the Edge Function:"
    echo "   supabase functions deploy yearly-leave-reset"
    echo ""
    echo "4. Test the deployed function:"
    echo "   supabase functions invoke yearly-leave-reset --body '{}'"
    echo ""
    echo -e "${YELLOW}Alternative: Deploy via Supabase Dashboard${NC}"
    echo "1. Go to your Supabase project dashboard"
    echo "2. Navigate to Edge Functions"
    echo "3. Create new function named 'yearly-leave-reset'"
    echo "4. Copy the content from supabase/functions/yearly-leave-reset/index.ts"
    echo "5. Deploy the function"
}

# Main execution
main() {
    echo "Starting Edge Function tests..."
    echo ""

    # Check if json formatter is available
    if ! command -v python3 &> /dev/null; then
        echo -e "${YELLOW}Warning: python3 not found. Output will not be formatted.${NC}"
    fi

    # Run tests
    test_edge_function_check
    test_edge_function_reset
    test_nextjs_edge_check
    test_nextjs_edge_reset

    echo -e "\n${GREEN}=== Tests Complete ===${NC}"
    echo ""

    # Show deploy instructions
    read -p "Would you like to see deployment instructions? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        show_deploy_instructions
    fi
}

# Parse command line arguments
case "$1" in
    -h|--help)
        echo "Usage: $0 [options]"
        echo ""
        echo "Options:"
        echo "  -h, --help        Show this help message"
        echo "  -c, --check       Test check status only"
        echo "  -r, --reset       Test reset function only"
        echo "  -d, --deploy      Show deployment instructions"
        echo ""
        exit 0
        ;;
    -c|--check)
        test_edge_function_check
        test_nextjs_edge_check
        exit 0
        ;;
    -r|--reset)
        test_edge_function_reset
        test_nextjs_edge_reset
        exit 0
        ;;
    -d|--deploy)
        show_deploy_instructions
        exit 0
        ;;
    *)
        main
        ;;
esac