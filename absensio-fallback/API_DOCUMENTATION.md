# API Documentation - Absensio Leave Management System

## Overview

The Absensio API provides RESTful endpoints for managing leave requests, user balances, and notifications. All API routes are built using Next.js 15 App Router and integrate with Supabase for data persistence and authentication.

## Base URL
```
Local Development: http://localhost:3000/api
Production: https://your-domain.com/api
```

## Authentication

All API endpoints require authentication via Supabase JWT tokens, except where noted. The token should be included in requests via cookies (handled automatically by Supabase client).

### Authorization Levels
- **Employee**: Basic leave request operations
- **Team Lead**: Approve/reject team member requests
- **Accountant**: View reports and approved requests
- **Admin**: Full system access

## Error Responses

All endpoints return consistent error responses:

```json
{
  "error": "Error message description",
  "code": "ERROR_CODE" // Optional
}
```

Common HTTP status codes:
- `200`: Success
- `201`: Created
- `400`: Bad Request
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `500`: Internal Server Error

---

## Leave Request Management

### Approve Leave Request

**Endpoint:** `POST /api/leave-requests/[id]/approve`

**Description:** Approves a pending leave request and updates the user's leave balance for paid leave types.

**Authorization:** Team Lead, Accountant, Admin

**Parameters:**
- `id` (path): Leave request ID (UUID)

**Request Body:** None

**Response:**
```json
{
  "data": {
    "id": "uuid",
    "user_id": "uuid",
    "type": "paid|unpaid|sick|maternity|paternity|emergency",
    "start_date": "2024-01-15",
    "end_date": "2024-01-17",
    "working_days": 3,
    "status": "approved",
    "approver_id": "uuid",
    "approved_at": "2024-01-10T10:00:00Z",
    "note": "Vacation request",
    "profiles": {
      "full_name": "John Doe",
      "email": "john@example.com"
    }
  },
  "message": "Leave request approved successfully"
}
```

**Business Logic:**
- Only pending requests can be approved
- Sick leaves are auto-approved and cannot be manually approved
- For paid leave: Validates available balance before approval
- Updates user's `used_leave_days` for paid leave types
- Sends email notification to employee
- Calculates working days excluding weekends and holidays

**Error Cases:**
```json
// Request not found
{ "error": "Leave request not found" } // 404

// Already processed
{ "error": "Only pending requests can be approved" } // 400

// Insufficient permissions
{ "error": "Insufficient permissions to approve this request" } // 403

// Insufficient balance (paid leave)
{ "error": "Employee has insufficient leave days. Requested: 5, Available: 3" } // 400
```

---

### Reject Leave Request

**Endpoint:** `POST /api/leave-requests/[id]/reject`

**Description:** Rejects a leave request with an optional reason and restores leave balance if previously deducted.

**Authorization:** Team Lead, Accountant, Admin

**Parameters:**
- `id` (path): Leave request ID (UUID)

**Request Body:**
```json
{
  "rejection_reason": "Overlaps with team meeting" // Optional
}
```

**Response:**
```json
{
  "data": {
    "id": "uuid",
    "status": "rejected",
    "rejection_reason": "Overlaps with team meeting",
    "approver_id": "uuid",
    "updated_at": "2024-01-10T10:00:00Z"
  },
  "message": "Leave request rejected successfully"
}
```

**Business Logic:**
- Only pending requests can be rejected
- Restores leave balance if request was previously approved and then rejected
- Sends email notification to employee with rejection reason
- Maintains audit trail of rejection

---

### Cancel Leave Request

**Endpoint:** `DELETE /api/leave-requests/[id]/cancel`

**Description:** Cancels a pending leave request. Only the request owner or admin can cancel.

**Authorization:** Request Owner, Admin

**Parameters:**
- `id` (path): Leave request ID (UUID)

**Response:**
```json
{
  "message": "Leave request cancelled successfully"
}
```

**Business Logic:**
- Only pending requests can be cancelled
- Request owner can cancel their own requests
- Admins can cancel any pending request
- No balance restoration needed as pending requests don't affect balance

---

### Upload Documents

**Endpoint:** `POST /api/leave-requests/upload`

**Description:** Uploads supporting documents for leave requests (e.g., sick notes, medical certificates).

**Authorization:** All authenticated users

**Request Body:** `multipart/form-data`
```
files: File[] // One or more files
leave_request_id: string // UUID of the leave request
```

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "originalName": "sick_note.pdf",
      "fileName": "sick_note_uuid.pdf",
      "url": "https://storage.url/sick_note_uuid.pdf",
      "size": 1024576,
      "type": "application/pdf",
      "uploadedAt": "2024-01-10T10:00:00Z"
    }
  ],
  "message": "Files uploaded successfully"
}
```

**File Restrictions:**
- Max file size: 10MB per file
- Allowed types: PDF, JPG, PNG, DOC, DOCX
- Max files per request: 5

---

## Leave Balance Management

### Manual Balance Reset

**Endpoint:** `POST /api/leave-balance/reset`

**Description:** Manually resets leave balance for a specific user or all users.

**Authorization:** Admin only

**Request Body:**
```json
{
  "user_id": "uuid", // Optional - if not provided, resets all users
  "carry_forward_days": 5 // Optional - days to carry forward (max 5)
}
```

**Response:**
```json
{
  "success": true,
  "reset_count": 1,
  "year": 2024,
  "timestamp": "2024-01-01T00:00:00Z"
}
```

**Business Logic:**
- Creates entry in `leave_balance_history` for audit trail
- Resets `used_leave_days` to 0
- Sets `current_year` to current year
- Applies carry-forward days (capped at 5)
- Can reset individual user or all users

---

### Check Yearly Reset

**Endpoint:** `GET /api/leave-balance/check-yearly-reset`

**Description:** Checks if any users need yearly balance reset and returns count.

**Authorization:** Admin, Accountant

**Response:**
```json
{
  "needs_reset": true,
  "users_count": 15,
  "current_year": 2024,
  "users_needing_reset": [
    {
      "id": "uuid",
      "full_name": "John Doe",
      "current_year": 2023
    }
  ]
}
```

---

### Edge Function Reset

**Endpoint:** `POST /api/leave-balance/edge-reset`

**Description:** Triggers automated yearly reset via Supabase Edge Function. Used for scheduled resets.

**Authorization:** Service Role Key required

**Request Headers:**
```
Authorization: Bearer {service_role_key}
```

**Response:**
```json
{
  "success": true,
  "reset_count": 25,
  "year": 2024,
  "timestamp": "2024-01-01T00:00:00Z"
}
```

---

## Notification System

### Send Reminders

**Endpoint:** `POST /api/notifications/send-reminders`

**Description:** Sends automated email reminders for leave expiry and upcoming leave notifications.

**Authorization:** Service Role Key required (automated system)

**Request Headers:**
```
Authorization: Bearer {service_role_key}
```

**Request Body:**
```json
{
  "type": "leave_expiry|upcoming_leave", // Type of reminder
  "days_threshold": 30 // Days before expiry/leave to send reminder
}
```

**Response:**
```json
{
  "success": true,
  "emails_sent": 12,
  "type": "leave_expiry",
  "threshold_days": 30,
  "timestamp": "2024-01-10T10:00:00Z",
  "recipients": [
    {
      "email": "john@example.com",
      "leave_days_expiring": 5,
      "expiry_date": "2024-12-31"
    }
  ]
}
```

**Business Logic:**
- **Leave Expiry Reminders**: Notify users with unused leave days that expire soon
- **Upcoming Leave Reminders**: Notify users and managers about upcoming approved leave
- Calculates working days and business rules
- Handles bulk email sending with error recovery
- Maintains delivery status tracking

---

### Test Email

**Endpoint:** `POST /api/test-email`

**Description:** Tests email configuration and delivery. Useful for system health checks.

**Authorization:** Admin only

**Request Body:**
```json
{
  "recipient": "test@example.com",
  "template": "test_email|leave_approval|leave_rejection"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Test email sent successfully",
  "recipient": "test@example.com",
  "template": "test_email",
  "sent_at": "2024-01-10T10:00:00Z"
}
```

---

## Data Models

### Leave Request Object
```typescript
interface LeaveRequest {
  id: string
  user_id: string
  type: 'paid' | 'unpaid' | 'sick' | 'maternity' | 'paternity' | 'emergency'
  start_date: string // ISO date
  end_date: string // ISO date
  working_days: number
  status: 'pending' | 'approved' | 'rejected'
  approver_id?: string
  approved_at?: string // ISO datetime
  note?: string
  rejection_reason?: string
  attachments?: LeaveAttachment[]
  created_at: string // ISO datetime
  updated_at: string // ISO datetime
  metadata?: Record<string, unknown>
  user?: User
  approver?: User
}
```

### User Profile Object
```typescript
interface User {
  id: string
  email: string
  full_name: string
  role: 'employee' | 'team_lead' | 'team_leader' | 'accountant' | 'admin'
  team_id?: string
  annual_leave_days: number
  used_leave_days: number
  carry_forward_days: number
  current_year: number
  metadata?: Record<string, unknown>
  created_at: string
  updated_at: string
}
```

### Leave Attachment Object
```typescript
interface LeaveAttachment {
  id: string
  originalName: string
  fileName: string
  url: string
  size: number
  type: string
  uploadedAt: string
}
```

---

## Rate Limiting

API endpoints implement rate limiting to prevent abuse:

- **General endpoints**: 100 requests per minute per IP
- **Upload endpoints**: 10 requests per minute per user
- **Email endpoints**: 5 requests per minute per user

Rate limit headers are included in responses:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640995200
```

---

## Webhooks

The system supports webhooks for real-time integrations:

### Leave Request Status Change
```json
{
  "event": "leave_request.approved|rejected|cancelled",
  "data": {
    "leave_request": { /* LeaveRequest object */ },
    "user": { /* User object */ },
    "approver": { /* User object */ }
  },
  "timestamp": "2024-01-10T10:00:00Z"
}
```

### Yearly Balance Reset
```json
{
  "event": "balance.yearly_reset",
  "data": {
    "reset_count": 25,
    "year": 2024,
    "reset_type": "automatic|manual"
  },
  "timestamp": "2024-01-01T00:00:00Z"
}
```

---

## SDK Examples

### JavaScript/TypeScript
```typescript
// Approve leave request
const response = await fetch('/api/leave-requests/123/approve', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
});

const result = await response.json();
```

### cURL
```bash
# Reject leave request
curl -X POST \
  http://localhost:3000/api/leave-requests/123/reject \
  -H 'Content-Type: application/json' \
  -d '{"rejection_reason": "Overlaps with project deadline"}'
```

---

## Testing

All API endpoints are covered by comprehensive tests:

- **Unit tests**: Individual endpoint logic
- **Integration tests**: Full request/response cycles
- **Security tests**: Authorization and input validation
- **Performance tests**: Load testing with 100+ concurrent requests

Run API tests:
```bash
npm run test:api
npm run test:integration
```

---

## Monitoring

Monitor API health and performance:

- **Health check**: `GET /api/health` (if implemented)
- **Metrics**: Response times, error rates, throughput
- **Alerting**: Critical failures, performance degradation
- **Logging**: Structured logs with correlation IDs

---

## Changelog

### Version 0.1.0 (Current)
- Initial API implementation
- Leave request management endpoints
- Balance reset functionality
- Email notification system
- Comprehensive error handling
- Security implementation
- Test coverage

---

**Last Updated:** 2024 | **API Version:** 0.1.0