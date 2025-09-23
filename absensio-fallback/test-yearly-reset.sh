#!/bin/bash

# Test script for yearly leave balance reset functionality
# This script demonstrates multiple ways to test the reset functionality

echo "=== Absensio Leave Balance Reset Test Script ==="
echo ""

# Configuration
BASE_URL="http://localhost:3000"
SUPABASE_URL="https://yrbwqnaedyjrntujexsy.supabase.co"
SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlyYndxbmFlZHlqcm50dWpleHN5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY4ODcxOTMsImV4cCI6MjA3MjQ2MzE5M30.skmhDEtpo03MqEDLWK7a4fnKJrc4p967lzL1kvS-DS8"

# Color codes for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Test user credentials - you'll need to update these
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="your_admin_password"
USER_EMAIL="user@example.com"
USER_PASSWORD="your_user_password"

echo -e "${YELLOW}Note: Update the email and password variables in this script before running${NC}"
echo ""

# Function to authenticate and get access token
authenticate() {
    local email=$1
    local password=$2

    echo "Authenticating as $email..."

    response=$(curl -s -X POST \
        "${SUPABASE_URL}/auth/v1/token?grant_type=password" \
        -H "apikey: ${SUPABASE_ANON_KEY}" \
        -H "Content-Type: application/json" \
        -d "{
            \"email\": \"${email}\",
            \"password\": \"${password}\"
        }")

    access_token=$(echo $response | grep -o '"access_token":"[^"]*' | cut -d'"' -f4)

    if [ -z "$access_token" ]; then
        echo -e "${RED}Authentication failed!${NC}"
        echo "Response: $response"
        return 1
    fi

    echo -e "${GREEN}Authentication successful!${NC}"
    echo "$access_token"
}

# Test 1: Check current reset status (GET)
test_check_status() {
    echo -e "\n${YELLOW}Test 1: Check Reset Status${NC}"
    echo "Checking which users need yearly reset..."

    curl -s -X GET \
        "${BASE_URL}/api/leave-balance/check-yearly-reset" \
        -H "Accept: application/json" | json_pp
}

# Test 2: Check individual user balance (GET)
test_user_balance() {
    local token=$1

    echo -e "\n${YELLOW}Test 2: Check User Balance${NC}"
    echo "Checking current user's balance and reset status..."

    curl -s -X GET \
        "${BASE_URL}/api/leave-balance/reset" \
        -H "Authorization: Bearer ${token}" \
        -H "Accept: application/json" | json_pp
}

# Test 3: Trigger automatic reset check (POST)
test_automatic_reset() {
    echo -e "\n${YELLOW}Test 3: Trigger Automatic Reset Check${NC}"
    echo "This would typically be called by a cron job..."

    # Optional: Add CRON_SECRET_KEY if configured
    curl -s -X POST \
        "${BASE_URL}/api/leave-balance/check-yearly-reset" \
        -H "Accept: application/json" \
        -H "Content-Type: application/json" | json_pp
}

# Test 4: Manual reset for specific user (Admin only)
test_manual_reset_user() {
    local admin_token=$1
    local user_id=$2

    echo -e "\n${YELLOW}Test 4: Manual Reset for Specific User${NC}"
    echo "Resetting balance for user: ${user_id}"

    curl -s -X POST \
        "${BASE_URL}/api/leave-balance/reset" \
        -H "Authorization: Bearer ${admin_token}" \
        -H "Content-Type: application/json" \
        -H "Accept: application/json" \
        -d "{
            \"userId\": \"${user_id}\",
            \"carryForwardDays\": 5
        }" | json_pp
}

# Test 5: Manual reset for all users (Admin only)
test_manual_reset_all() {
    local admin_token=$1

    echo -e "\n${YELLOW}Test 5: Manual Reset for All Users${NC}"
    echo "Resetting balance for all users..."

    curl -s -X POST \
        "${BASE_URL}/api/leave-balance/reset" \
        -H "Authorization: Bearer ${admin_token}" \
        -H "Content-Type: application/json" \
        -H "Accept: application/json" \
        -d "{
            \"carryForwardDays\": 3
        }" | json_pp
}

# Test 6: Direct Supabase RPC call
test_supabase_rpc() {
    local token=$1

    echo -e "\n${YELLOW}Test 6: Direct Supabase RPC Call${NC}"
    echo "Calling check_and_perform_yearly_reset function..."

    curl -s -X POST \
        "${SUPABASE_URL}/rest/v1/rpc/check_and_perform_yearly_reset" \
        -H "apikey: ${SUPABASE_ANON_KEY}" \
        -H "Authorization: Bearer ${token}" \
        -H "Content-Type: application/json" \
        -H "Accept: application/json" \
        -d '{}' | json_pp
}

# Test 7: Check balance history
test_balance_history() {
    local token=$1

    echo -e "\n${YELLOW}Test 7: Check Balance History${NC}"
    echo "Fetching leave balance history..."

    curl -s -X GET \
        "${SUPABASE_URL}/rest/v1/leave_balance_history?select=*&order=created_at.desc&limit=10" \
        -H "apikey: ${SUPABASE_ANON_KEY}" \
        -H "Authorization: Bearer ${token}" \
        -H "Accept: application/json" | json_pp
}

# Main execution
main() {
    echo "Starting tests..."
    echo ""

    # Check if json_pp is available
    if ! command -v json_pp &> /dev/null; then
        echo -e "${YELLOW}Warning: json_pp not found. Output will not be formatted.${NC}"
        alias json_pp='cat'
    fi

    # Run tests that don't require authentication
    test_check_status
    test_automatic_reset

    # Authenticate as admin for admin-only tests
    echo -e "\n${GREEN}=== Admin Authentication ===${NC}"
    ADMIN_TOKEN=$(authenticate "$ADMIN_EMAIL" "$ADMIN_PASSWORD")

    if [ ! -z "$ADMIN_TOKEN" ]; then
        test_user_balance "$ADMIN_TOKEN"

        # Example user ID - replace with actual
        # test_manual_reset_user "$ADMIN_TOKEN" "uuid-of-specific-user"

        # Uncomment to test reset all users
        # test_manual_reset_all "$ADMIN_TOKEN"

        test_supabase_rpc "$ADMIN_TOKEN"
        test_balance_history "$ADMIN_TOKEN"
    fi

    # Authenticate as regular user
    echo -e "\n${GREEN}=== User Authentication ===${NC}"
    USER_TOKEN=$(authenticate "$USER_EMAIL" "$USER_PASSWORD")

    if [ ! -z "$USER_TOKEN" ]; then
        test_user_balance "$USER_TOKEN"
    fi

    echo -e "\n${GREEN}=== Tests Complete ===${NC}"
}

# Show usage
show_usage() {
    echo "Usage: $0 [options]"
    echo ""
    echo "Options:"
    echo "  -h, --help        Show this help message"
    echo "  -s, --status      Check reset status only"
    echo "  -a, --auto        Trigger automatic reset"
    echo "  -m, --manual      Run manual reset tests (requires admin)"
    echo ""
    echo "Environment Variables:"
    echo "  ADMIN_EMAIL       Admin email for authentication"
    echo "  ADMIN_PASSWORD    Admin password"
    echo "  USER_EMAIL        Regular user email"
    echo "  USER_PASSWORD     Regular user password"
}

# Parse command line arguments
case "$1" in
    -h|--help)
        show_usage
        exit 0
        ;;
    -s|--status)
        test_check_status
        exit 0
        ;;
    -a|--auto)
        test_automatic_reset
        exit 0
        ;;
    -m|--manual)
        ADMIN_TOKEN=$(authenticate "$ADMIN_EMAIL" "$ADMIN_PASSWORD")
        if [ ! -z "$ADMIN_TOKEN" ]; then
            test_manual_reset_all "$ADMIN_TOKEN"
        fi
        exit 0
        ;;
    *)
        main
        ;;
esac