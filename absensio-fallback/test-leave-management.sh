#!/bin/bash

# Comprehensive Leave Management System Test Suite
# Tests cross-year requests, balance calculations, and security

set -e

echo "🧪 Starting Comprehensive Leave Management System Tests..."
echo "============================================================"

# Configuration
BASE_URL="http://localhost:3000"
API_URL="$BASE_URL/api"
TEST_USER_EMAIL="test.employee@absensio.com"
TEST_USER_PASSWORD="testpassword123"
ADMIN_EMAIL="admin@absensio.com"
ADMIN_PASSWORD="adminpassword123"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test counters
TESTS_PASSED=0
TESTS_FAILED=0
TOTAL_TESTS=0

# Helper functions
log_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
    ((TESTS_PASSED++))
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
    ((TESTS_FAILED++))
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

run_test() {
    local test_name="$1"
    local test_function="$2"

    echo ""
    log_info "Running Test: $test_name"
    echo "----------------------------------------"
    ((TOTAL_TESTS++))

    if $test_function; then
        log_success "Test passed: $test_name"
    else
        log_error "Test failed: $test_name"
    fi
}

# Authentication helper
get_auth_token() {
    local email="$1"
    local password="$2"

    local response=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$email\",\"password\":\"$password\"}")

    echo "$response" | jq -r '.access_token // empty'
}

# Database helper functions
execute_sql() {
    local sql_query="$1"
    echo "$sql_query" | psql "$DATABASE_URL" -t -A 2>/dev/null || true
}

get_user_balance() {
    local user_email="$1"
    execute_sql "
        SELECT
            annual_leave_days,
            used_leave_days,
            (annual_leave_days - used_leave_days) as available
        FROM profiles
        WHERE email = '$user_email';"
}

# Test Data Setup
setup_test_data() {
    log_info "Setting up test data..."

    # Create test user if not exists
    execute_sql "
        INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at)
        VALUES (
            gen_random_uuid(),
            '$TEST_USER_EMAIL',
            crypt('$TEST_USER_PASSWORD', gen_salt('bf')),
            NOW(),
            NOW(),
            NOW()
        ) ON CONFLICT (email) DO NOTHING;"

    # Create test user profile
    execute_sql "
        INSERT INTO profiles (id, email, full_name, role, annual_leave_days, used_leave_days, current_year)
        SELECT
            u.id,
            '$TEST_USER_EMAIL',
            'Test Employee',
            'employee',
            25,
            0,
            EXTRACT(YEAR FROM CURRENT_DATE)
        FROM auth.users u
        WHERE u.email = '$TEST_USER_EMAIL'
        ON CONFLICT (id) DO UPDATE SET
            annual_leave_days = 25,
            used_leave_days = 0,
            current_year = EXTRACT(YEAR FROM CURRENT_DATE);"

    log_success "Test data setup completed"
}

# TEST 1: Basic Leave Request Creation
test_basic_leave_request() {
    local token=$(get_auth_token "$TEST_USER_EMAIL" "$TEST_USER_PASSWORD")

    if [[ -z "$token" ]]; then
        log_error "Failed to authenticate test user"
        return 1
    fi

    # Get initial balance
    local initial_balance=$(execute_sql "
        SELECT (annual_leave_days - used_leave_days)
        FROM profiles
        WHERE email = '$TEST_USER_EMAIL';")

    log_info "Initial balance: $initial_balance days"

    # Create a 3-day leave request
    local start_date=$(date -d "+7 days" +%Y-%m-%d)
    local end_date=$(date -d "+9 days" +%Y-%m-%d)

    local response=$(curl -s -X POST "$API_URL/leave-requests" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $token" \
        -d "{
            \"type\": \"paid\",
            \"start_date\": \"$start_date\",
            \"end_date\": \"$end_date\",
            \"note\": \"Test leave request\"
        }")

    local request_id=$(echo "$response" | jq -r '.id // empty')

    if [[ -z "$request_id" ]]; then
        log_error "Failed to create leave request: $response"
        return 1
    fi

    log_success "Created leave request: $request_id"

    # Verify balance deduction (should be pending, not deducted yet)
    local current_balance=$(execute_sql "
        SELECT (annual_leave_days - used_leave_days)
        FROM profiles
        WHERE email = '$TEST_USER_EMAIL';")

    if [[ "$current_balance" -eq "$initial_balance" ]]; then
        log_success "Balance correctly unchanged for pending request"
    else
        log_error "Balance incorrectly changed for pending request"
        return 1
    fi

    return 0
}

# TEST 2: Cross-Year Leave Request
test_cross_year_request() {
    local token=$(get_auth_token "$TEST_USER_EMAIL" "$TEST_USER_PASSWORD")

    if [[ -z "$token" ]]; then
        log_error "Failed to authenticate test user"
        return 1
    fi

    # Create a cross-year request (Dec 30 - Jan 3)
    local current_year=$(date +%Y)
    local next_year=$((current_year + 1))
    local start_date="$current_year-12-30"
    local end_date="$next_year-01-03"

    log_info "Testing cross-year request: $start_date to $end_date"

    local response=$(curl -s -X POST "$API_URL/leave-requests" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $token" \
        -d "{
            \"type\": \"paid\",
            \"start_date\": \"$start_date\",
            \"end_date\": \"$end_date\",
            \"note\": \"Cross-year test request\"
        }")

    local success=$(echo "$response" | jq -r '.success // false')

    if [[ "$success" == "true" ]]; then
        # Check if multiple linked requests were created
        local link_id=$(echo "$response" | jq -r '.link_id // empty')

        if [[ -n "$link_id" ]]; then
            log_success "Cross-year request created with link ID: $link_id"

            # Verify linked requests in database
            local linked_count=$(execute_sql "
                SELECT COUNT(*)
                FROM leave_requests
                WHERE metadata->>'cross_year_link_id' = '$link_id';")

            if [[ "$linked_count" -ge 2 ]]; then
                log_success "Multiple linked requests created: $linked_count"
                return 0
            else
                log_error "Expected multiple linked requests, got: $linked_count"
                return 1
            fi
        else
            log_error "Cross-year request missing link ID"
            return 1
        fi
    else
        log_error "Cross-year request failed: $response"
        return 1
    fi
}

# TEST 3: Balance Validation
test_balance_validation() {
    local token=$(get_auth_token "$TEST_USER_EMAIL" "$TEST_USER_PASSWORD")

    if [[ -z "$token" ]]; then
        log_error "Failed to authenticate test user"
        return 1
    fi

    # Set user balance to only 2 days
    execute_sql "
        UPDATE profiles
        SET used_leave_days = 23
        WHERE email = '$TEST_USER_EMAIL';"

    log_info "Set user balance to 2 days (25 - 23 = 2)"

    # Try to request 5 days (should fail)
    local start_date=$(date -d "+14 days" +%Y-%m-%d)
    local end_date=$(date -d "+18 days" +%Y-%m-%d)

    local response=$(curl -s -X POST "$API_URL/leave-requests" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $token" \
        -d "{
            \"type\": \"paid\",
            \"start_date\": \"$start_date\",
            \"end_date\": \"$end_date\",
            \"note\": \"Should fail - insufficient balance\"
        }")

    local error=$(echo "$response" | jq -r '.error // empty')

    if [[ -n "$error" && "$error" == *"Insufficient"* ]]; then
        log_success "Correctly rejected request with insufficient balance"

        # Reset balance for other tests
        execute_sql "
            UPDATE profiles
            SET used_leave_days = 0
            WHERE email = '$TEST_USER_EMAIL';"

        return 0
    else
        log_error "Should have rejected insufficient balance request: $response"
        return 1
    fi
}

# TEST 4: Multi-Year Balance Check Function
test_multi_year_balance_function() {
    log_info "Testing multi-year balance check function..."

    # Get test user ID
    local user_id=$(execute_sql "
        SELECT id FROM profiles WHERE email = '$TEST_USER_EMAIL';")

    if [[ -z "$user_id" ]]; then
        log_error "Test user not found"
        return 1
    fi

    # Test the function with valid multi-year request
    local current_year=$(date +%Y)
    local next_year=$((current_year + 1))

    local result=$(execute_sql "
        SELECT check_multi_year_leave_balance(
            '$user_id',
            '[
                {\"year\": $current_year, \"working_days\": 5},
                {\"year\": $next_year, \"working_days\": 3}
            ]'::jsonb
        );")

    local has_balance=$(echo "$result" | jq -r '.has_sufficient_balance // false')

    if [[ "$has_balance" == "true" ]]; then
        log_success "Multi-year balance check passed for valid request"
    else
        log_error "Multi-year balance check failed for valid request: $result"
        return 1
    fi

    # Test with excessive request (should fail)
    local result_excessive=$(execute_sql "
        SELECT check_multi_year_leave_balance(
            '$user_id',
            '[
                {\"year\": $current_year, \"working_days\": 30},
                {\"year\": $next_year, \"working_days\": 30}
            ]'::jsonb
        );")

    local has_balance_excessive=$(echo "$result_excessive" | jq -r '.has_sufficient_balance // true')

    if [[ "$has_balance_excessive" == "false" ]]; then
        log_success "Multi-year balance check correctly rejected excessive request"
        return 0
    else
        log_error "Multi-year balance check should have rejected excessive request"
        return 1
    fi
}

# TEST 5: Yearly Reset Function
test_yearly_reset() {
    log_info "Testing yearly reset with cross-year handling..."

    # Get test user ID
    local user_id=$(execute_sql "
        SELECT id FROM profiles WHERE email = '$TEST_USER_EMAIL';")

    # Create a future year cross-year request in database
    local current_year=$(date +%Y)
    local next_year=$((current_year + 1))

    execute_sql "
        INSERT INTO leave_requests (
            user_id, type, start_date, end_date, working_days, status,
            metadata
        ) VALUES (
            '$user_id',
            'paid',
            '$next_year-01-15',
            '$next_year-01-17',
            3,
            'approved',
            '{\"is_cross_year_request\": true, \"request_year\": $next_year, \"cross_year_link_id\": \"test-link-123\"}'::jsonb
        );"

    # Test the reset function
    local reset_result=$(execute_sql "
        SELECT reset_yearly_leave_balance_with_cross_year('$user_id', 2);")

    local reset_success=$(echo "$reset_result" | jq -r '.success // false')
    local cross_year_deductions=$(echo "$reset_result" | jq -r '.cross_year_deductions // 0')

    if [[ "$reset_success" == "true" ]]; then
        log_success "Yearly reset completed successfully"

        if [[ "$cross_year_deductions" -gt 0 ]]; then
            log_success "Cross-year deductions applied: $cross_year_deductions days"
        fi

        # Verify balance was updated
        local new_used_days=$(execute_sql "
            SELECT used_leave_days FROM profiles WHERE id = '$user_id';")

        if [[ "$new_used_days" -eq "$cross_year_deductions" ]]; then
            log_success "Balance correctly updated with cross-year deductions"
            return 0
        else
            log_error "Balance not correctly updated. Expected: $cross_year_deductions, Got: $new_used_days"
            return 1
        fi
    else
        log_error "Yearly reset failed: $reset_result"
        return 1
    fi
}

# TEST 6: Security and Access Control
test_security() {
    log_info "Testing security and access control..."

    # Test unauthorized access
    local response=$(curl -s -X GET "$API_URL/leave-requests" \
        -H "Content-Type: application/json")

    local error=$(echo "$response" | jq -r '.error // empty')

    if [[ -n "$error" && "$error" == *"Unauthorized"* ]]; then
        log_success "Correctly rejected unauthorized request"
    else
        log_warning "Authorization check may need review: $response"
    fi

    # Test invalid token
    local response_invalid=$(curl -s -X GET "$API_URL/leave-requests" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer invalid-token-123")

    local error_invalid=$(echo "$response_invalid" | jq -r '.error // empty')

    if [[ -n "$error_invalid" ]]; then
        log_success "Correctly rejected invalid token"
        return 0
    else
        log_error "Should have rejected invalid token: $response_invalid"
        return 1
    fi
}

# TEST 7: Database Integrity
test_database_integrity() {
    log_info "Testing database integrity and constraints..."

    # Test foreign key constraints
    local constraint_test=$(execute_sql "
        SELECT COUNT(*) FROM information_schema.table_constraints
        WHERE constraint_type = 'FOREIGN KEY'
        AND table_name IN ('leave_requests', 'leave_balance_audit', 'leave_balance_history');")

    if [[ "$constraint_test" -gt 0 ]]; then
        log_success "Foreign key constraints are in place"
    else
        log_warning "Foreign key constraints may be missing"
    fi

    # Test RLS policies
    local rls_test=$(execute_sql "
        SELECT COUNT(*) FROM pg_policies
        WHERE tablename = 'leave_requests';")

    if [[ "$rls_test" -gt 0 ]]; then
        log_success "RLS policies are configured"
        return 0
    else
        log_error "RLS policies are missing"
        return 1
    fi
}

# Main test execution
main() {
    log_info "Setting up test environment..."

    # Check if database is accessible
    if ! execute_sql "SELECT 1;" > /dev/null 2>&1; then
        log_error "Cannot connect to database. Please check DATABASE_URL environment variable."
        exit 1
    fi

    # Check if server is running
    if ! curl -s "$BASE_URL/api/health" > /dev/null 2>&1; then
        log_error "Server is not running at $BASE_URL"
        exit 1
    fi

    setup_test_data

    echo ""
    echo "🚀 Running Test Suite..."
    echo "========================"

    # Run all tests
    run_test "Basic Leave Request Creation" test_basic_leave_request
    run_test "Cross-Year Request Splitting" test_cross_year_request
    run_test "Balance Validation" test_balance_validation
    run_test "Multi-Year Balance Function" test_multi_year_balance_function
    run_test "Yearly Reset with Cross-Year" test_yearly_reset
    run_test "Security and Access Control" test_security
    run_test "Database Integrity" test_database_integrity

    # Summary
    echo ""
    echo "📊 Test Results Summary"
    echo "======================="
    echo "Total Tests: $TOTAL_TESTS"
    echo -e "Passed: ${GREEN}$TESTS_PASSED${NC}"
    echo -e "Failed: ${RED}$TESTS_FAILED${NC}"

    if [[ $TESTS_FAILED -eq 0 ]]; then
        echo ""
        log_success "🎉 All tests passed! Leave management system is working correctly."
        exit 0
    else
        echo ""
        log_error "❌ Some tests failed. Please review the issues above."
        exit 1
    fi
}

# Check dependencies
if ! command -v curl &> /dev/null; then
    log_error "curl is required but not installed."
    exit 1
fi

if ! command -v jq &> /dev/null; then
    log_error "jq is required but not installed."
    exit 1
fi

if ! command -v psql &> /dev/null; then
    log_error "psql is required but not installed."
    exit 1
fi

# Run main function
main "$@"