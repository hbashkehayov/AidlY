# AidlY Consolidated

A streamlined customer support platform - consolidated from 7 microservices into a single efficient backend.

## Architecture Comparison

### Before (Original)
```
7 separate Laravel installations (~7GB+ dependencies)
├── auth-service         (Port 8001)
├── ticket-service       (Port 8002)
├── client-service       (Port 8003)
├── notification-service (Port 8004)
├── email-service        (Port 8005)
├── ai-integration       (Port 8006)
└── analytics-service    (Port 8007)
```

### After (Consolidated)
```
1 Laravel application (~200MB dependencies)
└── backend/
    ├── Auth Module
    ├── Tickets Module
    ├── Clients Module
    ├── Notifications Module
    ├── Email Module
    └── Analytics Module
```

## Benefits of Consolidation

| Aspect | Before | After |
|--------|--------|-------|
| Dependencies | ~7GB (7x Laravel) | ~200MB (1x Laravel) |
| Docker Containers | 10+ containers | 5 containers |
| Memory Usage | ~2GB+ | ~300MB |
| Startup Time | ~2-3 minutes | ~20 seconds |
| Deployment Complexity | High | Low |
| Development Setup | Complex | Simple |

## Quick Start

### 1. Clone and Setup
```bash
cd /root/aidly-consolidated

# Copy environment file
cp .env.example .env

# Generate APP_KEY for backend
cd backend
php artisan key:generate
cd ..
```

### 2. Start with Docker
```bash
docker-compose up -d
```

### 3. Run Migrations
```bash
docker-compose exec api php artisan migrate
```

### 4. Create Admin User
```bash
docker-compose exec api php artisan tinker
# In tinker:
User::create(['name' => 'Admin', 'email' => 'admin@aidly.local', 'password' => 'password', 'role' => 'admin', 'is_active' => true]);
```

### 5. Access the Application
- **Frontend**: http://localhost:3000
- **API**: http://localhost:8000/api/v1

## Development (Without Docker)

### Backend
```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve --port=8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Queue Worker (for background jobs)
```bash
cd backend
php artisan queue:work
```

### Email Fetching (cron job)
```bash
cd backend
php artisan emails:fetch
```

## Project Structure

```
aidly-consolidated/
├── backend/                    # Laravel API
│   ├── app/
│   │   ├── Http/Controllers/
│   │   │   ├── Auth/          # Authentication
│   │   │   ├── Tickets/       # Ticket management
│   │   │   ├── Clients/       # Client management
│   │   │   ├── Notifications/ # Notifications
│   │   │   └── Analytics/     # Analytics & reports
│   │   ├── Models/            # Eloquent models
│   │   ├── Services/          # Business logic
│   │   │   ├── JwtService.php
│   │   │   ├── EmailService.php
│   │   │   └── NotificationService.php
│   │   └── Jobs/              # Background jobs
│   ├── database/migrations/   # Database schema
│   ├── routes/api.php         # API routes
│   └── tests/                 # PHPUnit tests
├── frontend/                   # Next.js frontend
│   ├── app/                   # App router pages
│   ├── components/            # React components
│   └── lib/api.ts            # API client
├── docker-compose.yml         # Docker orchestration
└── README.md
```

## API Endpoints

### Authentication
```
POST   /api/v1/register          Register new user
POST   /api/v1/login             Login
POST   /api/v1/logout            Logout
POST   /api/v1/refresh           Refresh token
GET    /api/v1/me                Get current user
PUT    /api/v1/update-profile    Update profile
POST   /api/v1/change-password   Change password
```

### Tickets
```
GET    /api/v1/tickets           List tickets
POST   /api/v1/tickets           Create ticket
GET    /api/v1/tickets/{id}      Get ticket
PUT    /api/v1/tickets/{id}      Update ticket
DELETE /api/v1/tickets/{id}      Archive ticket
POST   /api/v1/tickets/{id}/comments  Add comment
GET    /api/v1/tickets/stats     Ticket statistics
```

### Clients
```
GET    /api/v1/clients           List clients
POST   /api/v1/clients           Create client
GET    /api/v1/clients/{id}      Get client
PUT    /api/v1/clients/{id}      Update client
DELETE /api/v1/clients/{id}      Delete client
GET    /api/v1/clients/{id}/tickets  Client tickets
POST   /api/v1/clients/merge     Merge clients
```

### Users (Admin)
```
GET    /api/v1/users             List users
POST   /api/v1/users             Create user
PUT    /api/v1/users/{id}        Update user
DELETE /api/v1/users/{id}        Delete user
GET    /api/v1/users/assignable  List assignable agents
```

### Analytics
```
GET    /api/v1/dashboard/stats           Dashboard statistics
GET    /api/v1/dashboard/trends          Ticket trends
GET    /api/v1/dashboard/agent-performance  Agent metrics
GET    /api/v1/dashboard/sla-compliance  SLA compliance
```

## Environment Variables

### Backend (.env)
```env
APP_KEY=                    # Laravel app key
DB_DATABASE=aidly
DB_USERNAME=aidly_user
DB_PASSWORD=aidly_secret_2024
REDIS_PASSWORD=redis_secret_2024
JWT_SECRET=your-secret-key
```

### Frontend (.env.local)
```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
```

## Running Tests

```bash
cd backend
php artisan test
```

## Docker Services

| Service | Port | Description |
|---------|------|-------------|
| postgres | 5432 | PostgreSQL database |
| redis | 6379 | Cache & queues |
| api | 8000 | Laravel API |
| queue-worker | - | Background jobs |
| scheduler | - | Cron jobs |
| frontend | 3000 | Next.js frontend |

## Comparison with Original AidlY

| Feature | Original | Consolidated |
|---------|----------|--------------|
| Auth | ✅ Separate service | ✅ Module |
| Tickets | ✅ Separate service | ✅ Module |
| Clients | ✅ Separate service | ✅ Module |
| Notifications | ✅ Separate service | ✅ Module |
| Email | ✅ Separate service | ✅ Module + Job |
| Analytics | ✅ Separate service | ✅ Module |
| AI Integration | ✅ Separate service | ⏳ Placeholder |
| Frontend | ✅ Next.js | ✅ Same frontend |

## License

MIT
