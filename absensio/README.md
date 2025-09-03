# Absensio - Attendance Management System

A modern attendance management system built with Next.js, TypeScript, Supabase, and Tailwind CSS.

## Tech Stack

- **Frontend**: Next.js 14 (App Router), TypeScript, Tailwind CSS
- **UI Components**: shadcn/ui
- **Backend**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth with role-based access control
- **Email**: Resend API (hybrid approach with Supabase Edge Functions)
- **PDF Generation**: @react-pdf/renderer
- **Deployment**: Vercel (recommended)

## Features

- 🔐 **Authentication & Authorization**
  - Email/password authentication
  - Role-based access control (Admin, Manager, Employee, Viewer)
  - Protected routes with middleware

- 👥 **User Management**
  - User profiles with departments
  - Role assignment and permissions
  - Employee directory

- ⏰ **Attendance Tracking**
  - Clock in/out functionality
  - Attendance status tracking (Present, Absent, Late, Leave)
  - Daily attendance records
  - Schedule management

- 📅 **Leave Management**
  - Leave request submission
  - Approval workflow
  - Leave balance tracking

- 📊 **Reporting**
  - Monthly attendance reports
  - PDF export functionality
  - Email report delivery
  - Department-wise analytics

- 📧 **Email Notifications**
  - Welcome emails
  - Attendance reminders
  - Report delivery
  - Password reset

## Project Structure

```
absensio/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── api/                # API routes
│   │   │   ├── send-email/     # Email sending endpoint
│   │   │   └── generate-report/ # Report generation endpoint
│   │   ├── (auth)/             # Authentication pages
│   │   ├── dashboard/          # Dashboard pages
│   │   └── layout.tsx          # Root layout
│   ├── components/             # React components
│   ├── lib/                    # Utility libraries
│   │   ├── auth/              # Authentication utilities
│   │   ├── email/             # Email templates and utilities
│   │   ├── pdf/               # PDF generation
│   │   └── supabase/          # Supabase clients
│   └── types/                  # TypeScript type definitions
├── supabase/
│   ├── functions/              # Edge Functions
│   │   └── send-email/        # Email sending function
│   └── migrations/            # Database migrations
└── public/                     # Static assets
```

## Getting Started

### Prerequisites

1. Node.js 18+ and npm
2. Supabase account
3. Resend account for email functionality

### Installation

1. Clone the repository:
```bash
git clone <your-repo-url>
cd absensio
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env.local
```

4. Configure environment variables in `.env.local`:
```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Resend Configuration
RESEND_API_KEY=your_resend_api_key
RESEND_FROM_EMAIL=noreply@yourdomain.com

# Application Configuration
NEXT_PUBLIC_APP_NAME=Absensio
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Supabase Setup

1. Create a new Supabase project
2. Run the migration script in Supabase SQL Editor:
```sql
-- Copy contents from supabase/migrations/001_initial_schema.sql
```

3. Enable Email Auth in Supabase Authentication settings
4. Configure auth email templates as needed

### Deploy Supabase Edge Functions

```bash
# Install Supabase CLI
npm install -g supabase

# Link to your project
supabase link --project-ref your-project-ref

# Deploy edge functions
supabase functions deploy send-email
```

### Development

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the application.

## User Roles & Permissions

### Admin
- Full system access
- User management
- System configuration
- All reports access

### Manager
- View team attendance
- Approve leave requests
- Generate team reports
- Manage team schedules

### Employee
- View own attendance
- Submit attendance
- Request leaves
- View own reports

### Viewer
- Limited read-only access
- View assigned data only

## API Endpoints

### Email Sending
```typescript
POST /api/send-email
{
  type: 'welcome' | 'passwordReset' | 'attendanceReminder' | 'monthlyReport',
  to: string | string[],
  data: object
}
```

### Report Generation
```typescript
POST /api/generate-report
{
  userId: string,
  startDate: string,
  endDate: string
}
```

## Database Schema

### Main Tables
- `profiles` - User profiles and roles
- `attendance` - Attendance records
- `leave_requests` - Leave management
- `departments` - Department structure
- `schedules` - Work schedules
- `email_logs` - Email tracking

## Deployment

### Vercel Deployment

1. Push your code to GitHub
2. Connect your GitHub repository to Vercel
3. Configure environment variables in Vercel dashboard
4. Deploy

### Environment Variables for Production

Ensure all environment variables are properly configured in your deployment platform:
- Supabase credentials
- Resend API key
- Application URL (update NEXT_PUBLIC_APP_URL)

## Security Considerations

- All API routes are protected with authentication
- Role-based access control implemented at database level
- Row Level Security (RLS) enabled on all tables
- Service role key only used server-side
- Input validation and sanitization

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

## License

This project is licensed under the MIT License.

## Support

For issues and questions, please open an issue in the GitHub repository.