# 🚧 Absensio Development Roadmap

## Project Overview
**Status**: Backend Complete ✅ | Frontend Development Required 🚧  
**Tech Stack**: Next.js, TypeScript, Supabase, Tailwind CSS, shadcn/ui  
**Target**: Bulgarian Leave Management System (Система за управление на отпуски и болнични)

---

## 📋 Development Progress Tracker

### 🔑 Phase 1: Authentication & Foundation
**Priority**: Critical | **Timeline**: Week 1-2

- [ x ] **Authentication Pages**
  - [ x ] `/login` - Login page with email/password
  - [ x ] `/signup` - Registration page (auto-assign employee role)
  - [ x ] `/forgot-password` - Password reset flow
  - [ x ] `/auth/callback` - Supabase auth callback handler
  - [ x ] `/profile` - User profile page with leave balance display

- [ x ] **Layout & Navigation**
  - [ x ] Main navigation with role-based menu items
  - [ x ] Dashboard layout with sidebar
  - [ x ] Role-based route guards (middleware)
  - [ x ] Loading states and error boundaries
  - [ x ] Mobile-responsive navigation

- [ x ] **First Admin User Creation**
  - [ x ] Create signup flow
  - [ x ] Upgrade first user to admin via SQL
  - [ x ] Test role-based access

---

### 👥 Phase 2: Team Management System ✅
**Priority**: Critical | **Timeline**: Week 2-3

- [x] **Admin Team Management** (`/admin/teams`)
  - [x] CRUD operations for teams
  - [x] Assign team leaders to teams
  - [x] Configure `max_on_leave` limits per team
  - [x] Team member management interface
  - [x] Move employees between teams

- [x] **Team Structure Visualization**
  - [x] Team hierarchy display (`/admin/teams/hierarchy`)
  - [x] Member list with roles
  - [x] Team statistics dashboard
  - [x] Search and filter functionality

- [x] **API Endpoints**
  ```typescript
  GET    /api/teams                           // List teams
  POST   /api/teams                          // Create team
  PUT    /api/teams/:id                      // Update team
  DELETE /api/teams/:id                      // Delete team
  GET    /api/teams/:id                      // Get team details
  POST   /api/teams/:id/members              // Add team members
  DELETE /api/teams/:id/members              // Remove team members
  POST   /api/teams/:id/members/:userId/move // Move member between teams
  ```

---

### 📝 Phase 3: Leave Request System
**Priority**: Critical | **Timeline**: Week 3-4

- [ ] **Leave Request Submission** (`/leave/request`)
  - [ ] Form with date pickers and validation
  - [ ] Leave type selection (paid, unpaid, sick)
  - [ ] Real-time available days calculation
  - [ ] Working days calculation (exclude weekends)
  - [ ] Team limit checker with warnings
  - [ ] Request submission with notes

- [ ] **Request History** (`/leave/my-requests`)
  - [ ] Employee's own requests with status
  - [ ] Filter by date, type, status
  - [ ] Edit pending requests
  - [ ] Request cancellation

- [ ] **Business Logic Implementation**
  ```typescript
  // Validation functions needed:
  - checkAvailableDays(userId: string, requestedDays: number)
  - checkTeamLimit(teamId: string, startDate: Date, endDate: Date)
  - calculateWorkingDays(startDate: Date, endDate: Date)
  - updateLeaveBalance(userId: string, daysUsed: number)
  ```

---

### ✅ Phase 4: Leave Approval Workflow
**Priority**: High | **Timeline**: Week 4-5

- [ ] **Team Leader Dashboard** (`/leave/team-requests`)
  - [ ] Pending requests from team members
  - [ ] Approve/reject buttons with comment modals
  - [ ] Batch operations for multiple requests
  - [ ] Filter by employee, date, type
  - [ ] Team calendar integration

- [ ] **Admin Override Panel** (`/admin/leave-requests`)
  - [ ] Global view of all requests
  - [ ] Override any decision
  - [ ] Bulk approval/rejection
  - [ ] Statistics and analytics

- [ ] **Email Notifications**
  ```typescript
  // Email triggers needed:
  - onLeaveRequestSubmitted → Team Leader + Admin
  - onLeaveApproved → Employee
  - onLeaveRejected → Employee + reason
  - onLeaveExpiring → Employee (reminder)
  ```

---

### 🏥 Phase 5: Sick Notes Management
**Priority**: Medium | **Timeline**: Week 5-6

- [ ] **Sick Notes Upload** (`/sick-notes/upload`)
  - [ ] Supabase Storage integration
  - [ ] File upload (PDF, JPG, PNG validation)
  - [ ] Date range input for sick leave period
  - [ ] Preview uploaded files
  - [ ] Progress indicators

- [ ] **Sick Notes Management** (`/sick-notes`)
  - [ ] List view with thumbnails
  - [ ] Download/view functionality
  - [ ] Delete own uploads
  - [ ] Search and filter by dates

- [ ] **Role-Based Access**
  - [ ] **Employee**: View/upload own sick notes
  - [ ] **Team Leader**: View team sick notes
  - [ ] **Accountant**: View all sick notes
  - [ ] **Admin**: Full access and management

---

### 📅 Phase 6: Calendar System
**Priority**: High | **Timeline**: Week 6-7

- [ ] **Calendar Implementation**
  - [ ] Install calendar library (`react-big-calendar` or similar)
  - [ ] Month view with absence visualization
  - [ ] Color coding system:
    - 🟢 Платен отпуск (Paid Leave)
    - 🟡 Неплатен отпуск (Unpaid Leave)  
    - 🔴 Болничен (Sick Leave)

- [ ] **Calendar Features** (`/calendar`)
  - [ ] Navigate between months/years
  - [ ] Tooltip with employee details
  - [ ] Filter by team, employee, leave type
  - [ ] Export calendar view to PDF
  - [ ] Print functionality

- [ ] **Conflict Detection**
  - [ ] Visual indicators for team over-limit
  - [ ] Highlight conflicting dates
  - [ ] Warning notifications
  - [ ] Suggestion system for alternative dates

---

### 📊 Phase 7: Daily Absence Report
**Priority**: High | **Timeline**: Week 7

- [ ] **"Who's Absent Today" Dashboard** (`/reports/today`)
  - [ ] Real-time absence list
  - [ ] Employee info: name, team, leave type, return date
  - [ ] Team-wise grouping
  - [ ] Quick statistics

- [ ] **Export Functionality**
  - [ ] Excel export with employee details
  - [ ] PDF format for printing
  - [ ] Email digest to managers
  - [ ] Scheduled daily reports

- [ ] **SQL Query Implementation**
  ```sql
  -- Core query for daily absences
  SELECT 
    u.full_name,
    t.name as team_name,
    lr.type,
    lr.end_date
  FROM leave_requests lr
  JOIN profiles u ON lr.user_id = u.id
  JOIN teams t ON u.team_id = t.id
  WHERE lr.status = 'approved'
    AND lr.start_date <= CURRENT_DATE
    AND lr.end_date >= CURRENT_DATE
  ORDER BY t.name, u.full_name;
  ```

---

### 📄 Phase 8: PDF Generation System
**Priority**: Medium | **Timeline**: Week 8

- [ ] **Official Leave Documents**
  - [ ] Enhance existing PDF template
  - [ ] Add company logo and branding
  - [ ] Employee signature fields
  - [ ] Approver signature fields
  - [ ] Official formatting

- [ ] **Bulk PDF Operations** (for Accountants)
  - [ ] Bulk download interface
  - [ ] Filter by date/team/employee
  - [ ] ZIP file generation for multiple PDFs
  - [ ] Progress indicators for large operations

- [ ] **Document Templates**
  - [ ] Leave request form template
  - [ ] Monthly report template
  - [ ] Team summary template
  - [ ] Individual employee report

---

### ⚙️ Phase 9: Admin Panel
**Priority**: High | **Timeline**: Week 9-10

- [ ] **User Management** (`/admin/users`)
  - [ ] Employee CRUD operations
  - [ ] Role assignment interface (dropdown)
  - [ ] Annual leave days configuration
  - [ ] User activation/deactivation
  - [ ] Password reset for users

- [ ] **Bulk Operations**
  - [ ] CSV/Excel import functionality
  - [ ] Bulk role assignment
  - [ ] Bulk leave days update
  - [ ] Data export capabilities

- [ ] **System Statistics Dashboard**
  ```typescript
  // Admin dashboard cards:
  - totalEmployees: count(users)
  - activeLeaveRequests: count(leave_requests.pending)
  - employeesOnLeaveToday: count(currentlyOnLeave)
  - teamsOverLimit: count(getTeamsOverLimit)
  - sickNotesThisMonth: count(sick_notes.thisMonth)
  ```

---

### 📧 Phase 10: Email Notification System
**Priority**: Medium | **Timeline**: Week 10-11

- [ ] **Email Templates Enhancement**
  - [ ] Leave request submitted template
  - [ ] Leave approved template
  - [ ] Leave rejected template
  - [ ] Sick note uploaded template
  - [ ] Upcoming leave reminder template
  - [ ] Daily absence digest template

- [ ] **Email Triggers Implementation**
  - [ ] API route for email sending
  - [ ] Database triggers for automatic emails
  - [ ] Queue system for bulk emails
  - [ ] Email delivery tracking

- [ ] **Scheduled Email Jobs**
  - [ ] Daily absence reports
  - [ ] Weekly team summaries
  - [ ] Monthly leave balance updates
  - [ ] Upcoming leave reminders

---

### 🧮 Phase 11: Advanced Business Logic
**Priority**: Medium | **Timeline**: Week 11

- [ ] **Leave Balance Management**
  - [ ] Automatic balance calculations
  - [ ] Leave carry-over rules
  - [ ] Pro-rated leave for new employees
  - [ ] Leave expiration handling

- [ ] **Advanced Validations**
  - [ ] Holiday calendar integration
  - [ ] Weekend exclusion logic
  - [ ] Minimum notice period validation
  - [ ] Blackout dates configuration

- [ ] **Approval Delegation**
  - [ ] Temporary delegation during manager absence
  - [ ] Escalation rules
  - [ ] Auto-approval for certain conditions

---

### 🎯 Phase 12: Role-Based Dashboards
**Priority**: Medium | **Timeline**: Week 12

- [ ] **Employee Dashboard** (`/dashboard`)
  - [ ] Leave balance widget
  - [ ] Recent requests status
  - [ ] Quick request submission
  - [ ] Upcoming team absences

- [ ] **Team Leader Dashboard**
  - [ ] Pending approvals count
  - [ ] Team calendar widget
  - [ ] Team statistics
  - [ ] Quick approval actions

- [ ] **Accountant Dashboard**
  - [ ] Financial overview
  - [ ] Document management shortcuts
  - [ ] Bulk operations panel
  - [ ] Reporting tools

- [ ] **Admin Dashboard**
  - [ ] System health indicators
  - [ ] User management shortcuts
  - [ ] Global statistics
  - [ ] Recent activity log

---

### 📈 Phase 13: Advanced Reporting
**Priority**: Low | **Timeline**: Week 13

- [ ] **Report Generation**
  - [ ] Monthly attendance reports
  - [ ] Team utilization statistics
  - [ ] Leave pattern analysis
  - [ ] Custom date range reports

- [ ] **Export Capabilities**
  - [ ] Excel format with charts
  - [ ] PDF executive summaries
  - [ ] CSV data export
  - [ ] Email delivery of reports

- [ ] **Analytics Dashboard**
  - [ ] Leave trends visualization
  - [ ] Team comparison charts
  - [ ] Seasonal analysis
  - [ ] Predictive insights

---

### 🧪 Phase 14: Testing & Quality Assurance
**Priority**: High | **Timeline**: Week 14-15

- [ ] **Unit Testing**
  - [ ] API endpoints testing
  - [ ] Business logic functions
  - [ ] Validation functions
  - [ ] Email notification functions

- [ ] **Integration Testing**
  - [ ] Complete leave request workflow
  - [ ] Role-based access control
  - [ ] PDF generation pipeline
  - [ ] Email delivery system

- [ ] **End-to-End Testing**
  - [ ] Employee user journey
  - [ ] Team leader approval flow
  - [ ] Admin management tasks
  - [ ] Accountant operations

- [ ] **Security Testing**
  - [ ] Authentication bypass attempts
  - [ ] Authorization escalation tests
  - [ ] SQL injection protection
  - [ ] File upload security

---

## 🚀 Deployment & Production
**Timeline**: Week 16

- [ ] **Production Environment Setup**
  - [ ] Vercel deployment configuration
  - [ ] Production Supabase project
  - [ ] Environment variables configuration
  - [ ] Domain setup and SSL

- [ ] **Performance Optimization**
  - [ ] Image optimization
  - [ ] Code splitting
  - [ ] Database query optimization
  - [ ] Caching strategy

- [ ] **Monitoring & Maintenance**
  - [ ] Error tracking setup
  - [ ] Performance monitoring
  - [ ] Backup procedures
  - [ ] Update procedures

---

## 📊 Success Criteria

### Functional Requirements ✅
- [ ] 100% automated leave management process
- [ ] Zero manual data entry for basic operations
- [ ] Real-time visibility of absences
- [ ] Automatic document generation

### Technical Requirements ✅
- [ ] < 2s page load times
- [ ] 99.9% uptime
- [ ] Mobile responsive design
- [ ] Cross-browser compatibility

### User Experience ✅
- [ ] Intuitive interface requiring minimal training
- [ ] Positive employee feedback
- [ ] 80% reduction in administrative time
- [ ] Zero-error leave calculations

---

## 🎯 Current Status Summary

**✅ Completed (15%)**:
- Backend architecture
- Database schema
- Authentication configuration
- Email templates
- Storage setup

**🚧 In Progress (0%)**:
- Frontend development

**⏭️ Remaining (85%)**:
- All frontend components
- Business logic implementation
- Testing and deployment

**🎯 Next Action**: Start with Phase 1 (Authentication System)

---

*Last Updated: $(date)*  
*Project: Absensio - Bulgarian Leave Management System*  
*Backend: Complete | Frontend: Pending Development*