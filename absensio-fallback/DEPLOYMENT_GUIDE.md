# Deployment Guide - Absensio Leave Management System

## Overview

This guide covers deploying the Absensio Leave Management System to production environments. The application is built with Next.js 15 and designed for deployment on modern cloud platforms with Supabase as the backend.

## Prerequisites

### System Requirements
- **Node.js**: 18.0.0 or higher
- **npm**: 9.0.0 or higher (or yarn 1.22.0+)
- **Git**: For version control
- **Domain**: For production deployment (optional for testing)

### External Services
- **Supabase Account**: Database, auth, and storage
- **Resend Account**: Email delivery service
- **Domain Name**: Custom domain (recommended)
- **SSL Certificate**: Automatic with most platforms

---

## Environment Configuration

### Environment Variables

Create a `.env.local` file with the following variables:

```env
# Supabase Configuration (Required)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here

# Email Configuration (Required)
RESEND_API_KEY=your_resend_api_key
RESEND_FROM_EMAIL=noreply@yourdomain.com

# Application Configuration
NEXT_PUBLIC_APP_NAME=Absensio
NEXT_PUBLIC_APP_URL=https://yourdomain.com

# Optional: Analytics and Monitoring
NEXT_PUBLIC_ANALYTICS_ID=your_analytics_id
SENTRY_DSN=your_sentry_dsn
```

### Production Environment Variables

For production, ensure these additional security measures:

```env
# Security
NODE_ENV=production
NEXTAUTH_SECRET=your_long_random_secret_string
NEXTAUTH_URL=https://yourdomain.com

# Performance
NEXT_TELEMETRY_DISABLED=1

# Logging
LOG_LEVEL=info
```

---

## Deployment Platforms

### 1. Vercel (Recommended)

Vercel is the easiest deployment option for Next.js applications.

#### Prerequisites
- Vercel account
- GitHub repository

#### Steps

1. **Connect Repository:**
   ```bash
   # Install Vercel CLI
   npm i -g vercel

   # Login to Vercel
   vercel login

   # Deploy from project directory
   vercel
   ```

2. **Configure Environment Variables:**
   - Go to Vercel Dashboard → Project → Settings → Environment Variables
   - Add all required environment variables
   - Set them for Production, Preview, and Development environments

3. **Custom Domain (Optional):**
   - Go to Project Settings → Domains
   - Add your custom domain
   - Configure DNS records as instructed

#### Vercel Configuration

Create `vercel.json` in project root:

```json
{
  "buildCommand": "npm run build",
  "devCommand": "npm run dev",
  "installCommand": "npm install",
  "framework": "nextjs",
  "regions": ["iad1"],
  "env": {
    "NODE_ENV": "production"
  },
  "functions": {
    "src/app/api/**": {
      "maxDuration": 30
    }
  }
}
```

#### Automatic Deployments

```bash
# Connect to Git for automatic deployments
vercel --prod

# Every push to main branch will auto-deploy
```

---

### 2. Netlify

Alternative platform with good Next.js support.

#### Steps

1. **Build Configuration:**
   Create `netlify.toml`:
   ```toml
   [build]
     command = "npm run build"
     publish = ".next"

   [[plugins]]
     package = "@netlify/plugin-nextjs"

   [build.environment]
     NODE_VERSION = "18"
   ```

2. **Deploy:**
   ```bash
   # Install Netlify CLI
   npm install -g netlify-cli

   # Login and deploy
   netlify login
   netlify deploy --prod
   ```

---

### 3. Docker Deployment

For self-hosted or container-based deployments.

#### Dockerfile

```dockerfile
# Multi-stage build for optimization
FROM node:18-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./
RUN npm ci --only=production

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Build application
RUN npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy built application
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

CMD ["node", "server.js"]
```

#### Docker Compose

```yaml
version: '3.8'

services:
  absensio:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL}
      - NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY}
      - SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY}
      - RESEND_API_KEY=${RESEND_API_KEY}
      - RESEND_FROM_EMAIL=${RESEND_FROM_EMAIL}
    restart: unless-stopped

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/ssl
    depends_on:
      - absensio
    restart: unless-stopped
```

#### Build and Deploy

```bash
# Build image
docker build -t absensio-app .

# Run container
docker run -p 3000:3000 --env-file .env.local absensio-app

# Using Docker Compose
docker-compose up -d
```

---

### 4. AWS Deployment

#### Using AWS Amplify

1. **Connect Repository:**
   - Go to AWS Amplify Console
   - Connect your GitHub repository
   - Configure build settings

2. **Build Settings:**
   ```yaml
   version: 1
   frontend:
     phases:
       preBuild:
         commands:
           - npm ci
       build:
         commands:
           - npm run build
     artifacts:
       baseDirectory: .next
       files:
         - '**/*'
     cache:
       paths:
         - node_modules/**/*
   ```

#### Using EC2 + Load Balancer

1. **EC2 Setup:**
   ```bash
   # Install Node.js and PM2
   curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
   sudo apt-get install -y nodejs
   sudo npm install -g pm2

   # Clone and setup project
   git clone <your-repo-url>
   cd absensio-fallback
   npm install
   npm run build

   # Start with PM2
   pm2 start npm --name "absensio" -- start
   pm2 startup
   pm2 save
   ```

2. **Nginx Configuration:**
   ```nginx
   server {
       listen 80;
       server_name yourdomain.com;

       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

---

## Database Setup

### Supabase Configuration

1. **Create Supabase Project:**
   - Go to [supabase.com](https://supabase.com)
   - Create new project
   - Note down URL and anon key

2. **Run Migrations:**
   ```bash
   # Install Supabase CLI
   npm install -g supabase

   # Initialize project
   supabase init

   # Link to your project
   supabase link --project-ref your-project-ref

   # Push migrations
   supabase db push
   ```

3. **Setup RLS Policies:**
   All RLS policies are included in migration files. Verify they're applied:
   ```sql
   -- Check RLS is enabled
   SELECT schemaname, tablename, rowsecurity
   FROM pg_tables
   WHERE schemaname = 'public';
   ```

4. **Create Admin User:**
   ```sql
   -- Create initial admin user (run in Supabase SQL editor)
   INSERT INTO auth.users (id, email, email_confirmed_at, created_at, updated_at)
   VALUES (gen_random_uuid(), 'admin@yourdomain.com', now(), now(), now());

   INSERT INTO profiles (id, email, full_name, role, annual_leave_days)
   VALUES (
     (SELECT id FROM auth.users WHERE email = 'admin@yourdomain.com'),
     'admin@yourdomain.com',
     'System Administrator',
     'admin',
     25
   );
   ```

---

## Email Service Setup

### Resend Configuration

1. **Create Resend Account:**
   - Go to [resend.com](https://resend.com)
   - Create account and verify email

2. **Add Domain:**
   - Add your domain in Resend dashboard
   - Configure DNS records for domain verification
   - Wait for verification (usually 5-10 minutes)

3. **Create API Key:**
   - Generate API key with send permissions
   - Add to environment variables

4. **Test Email:**
   ```bash
   # Test via API endpoint
   curl -X POST http://localhost:3000/api/test-email \
     -H "Content-Type: application/json" \
     -d '{"recipient":"test@yourdomain.com","template":"test_email"}'
   ```

---

## SSL and Security

### SSL Certificate

#### Automatic (Recommended)
Most platforms provide automatic SSL:
- **Vercel**: Automatic SSL for all deployments
- **Netlify**: Automatic SSL with Let's Encrypt
- **Cloudflare**: SSL termination at edge

#### Manual SSL
For self-hosted deployments:

```bash
# Using Let's Encrypt with Certbot
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

### Security Headers

Add to `next.config.ts`:

```typescript
const nextConfig = {
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains'
          }
        ]
      }
    ]
  }
}
```

---

## Performance Optimization

### Build Optimization

```json
{
  "scripts": {
    "build": "next build",
    "analyze": "ANALYZE=true npm run build",
    "start": "next start -p $PORT"
  }
}
```

### Caching Strategy

```typescript
// next.config.ts
const nextConfig = {
  async headers() {
    return [
      {
        source: '/static/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable'
          }
        ]
      }
    ]
  }
}
```

### CDN Configuration

For better global performance:

1. **Cloudflare:**
   - Add domain to Cloudflare
   - Configure caching rules
   - Enable Brotli compression

2. **AWS CloudFront:**
   - Create distribution
   - Configure origins and behaviors
   - Set up custom error pages

---

## Monitoring and Logging

### Application Monitoring

#### Sentry Integration

```bash
npm install @sentry/nextjs
```

```javascript
// sentry.client.config.js
import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 1.0
})
```

#### Health Checks

Create `src/app/api/health/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  try {
    const supabase = await createClient()

    // Test database connection
    const { error } = await supabase
      .from('profiles')
      .select('count')
      .limit(1)

    if (error) throw error

    return NextResponse.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: 'up',
        api: 'up'
      }
    })
  } catch (error) {
    return NextResponse.json(
      {
        status: 'unhealthy',
        error: error.message
      },
      { status: 503 }
    )
  }
}
```

### Log Management

#### Structured Logging

```typescript
// lib/logger.ts
export const logger = {
  info: (message: string, meta?: object) => {
    console.log(JSON.stringify({
      level: 'info',
      message,
      timestamp: new Date().toISOString(),
      ...meta
    }))
  },
  error: (message: string, error?: Error, meta?: object) => {
    console.error(JSON.stringify({
      level: 'error',
      message,
      error: error?.message,
      stack: error?.stack,
      timestamp: new Date().toISOString(),
      ...meta
    }))
  }
}
```

---

## Backup and Disaster Recovery

### Database Backups

Supabase provides automated backups:
- **Point-in-time recovery**: 7 days for free tier
- **Manual snapshots**: Create before major changes
- **Cross-region replication**: Available on Pro plans

### Application Backups

```bash
# Backup environment configuration
cp .env.local .env.backup

# Backup custom configurations
tar -czf config-backup.tar.gz next.config.ts tailwind.config.js package.json
```

### Disaster Recovery Plan

1. **Database Recovery:**
   ```bash
   # Restore from Supabase backup
   supabase db restore --ref your-project-ref --backup-id backup-id
   ```

2. **Application Recovery:**
   ```bash
   # Redeploy from Git
   git clone <backup-repo>
   npm install
   npm run build
   npm start
   ```

---

## Production Checklist

### Pre-Deployment

- [ ] Environment variables configured
- [ ] Database migrations applied
- [ ] Email service tested
- [ ] SSL certificate configured
- [ ] Domain DNS configured
- [ ] Security headers enabled
- [ ] Error monitoring setup
- [ ] Health checks working

### Post-Deployment

- [ ] Application loads successfully
- [ ] Authentication flow works
- [ ] Email notifications send
- [ ] Database operations function
- [ ] File uploads work
- [ ] All user roles tested
- [ ] Performance acceptable
- [ ] Monitoring alerts configured

### Security Verification

- [ ] RLS policies active
- [ ] Admin access restricted
- [ ] API endpoints protected
- [ ] File upload validation
- [ ] Input sanitization working
- [ ] Session management secure
- [ ] HTTPS enforced
- [ ] Security headers present

---

## Scaling Considerations

### Horizontal Scaling

```yaml
# Docker Swarm example
version: '3.8'
services:
  absensio:
    image: absensio-app
    deploy:
      replicas: 3
      update_config:
        parallelism: 1
        delay: 10s
      restart_policy:
        condition: on-failure
```

### Database Scaling

- **Read Replicas**: For heavy read workloads
- **Connection Pooling**: PgBouncer configuration
- **Query Optimization**: Regular EXPLAIN ANALYZE
- **Indexing Strategy**: Monitor slow queries

### Caching Strategy

```typescript
// Redis caching example
import Redis from 'ioredis'

const redis = new Redis(process.env.REDIS_URL)

export async function getCachedData(key: string) {
  const cached = await redis.get(key)
  return cached ? JSON.parse(cached) : null
}

export async function setCachedData(key: string, data: any, ttl: number = 3600) {
  await redis.setex(key, ttl, JSON.stringify(data))
}
```

---

## Troubleshooting

### Common Issues

**Build Failures:**
```bash
# Clear cache and reinstall
rm -rf .next node_modules package-lock.json
npm install
npm run build
```

**Database Connection Issues:**
```typescript
// Test connection
const { data, error } = await supabase
  .from('profiles')
  .select('count')
  .limit(1)

if (error) {
  console.error('Database connection failed:', error)
}
```

**Environment Variable Issues:**
```bash
# Verify variables are loaded
node -e "console.log(process.env.NEXT_PUBLIC_SUPABASE_URL)"
```

### Performance Issues

```bash
# Analyze bundle size
npm run analyze

# Check lighthouse scores
npx lighthouse http://localhost:3000

# Monitor memory usage
node --inspect npm start
```

---

## Maintenance

### Regular Tasks

**Weekly:**
- [ ] Check application health
- [ ] Review error logs
- [ ] Monitor performance metrics
- [ ] Verify backups

**Monthly:**
- [ ] Update dependencies
- [ ] Review security settings
- [ ] Analyze usage patterns
- [ ] Optimize database queries

**Quarterly:**
- [ ] Security audit
- [ ] Performance review
- [ ] Disaster recovery test
- [ ] Documentation updates

### Updates and Patches

```bash
# Check for updates
npm outdated

# Update dependencies
npm update

# Update Next.js
npm install next@latest react@latest react-dom@latest

# Test after updates
npm run test
npm run build
```

---

## Support and Resources

### Documentation
- [Next.js Documentation](https://nextjs.org/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [Vercel Documentation](https://vercel.com/docs)

### Community
- [Next.js GitHub](https://github.com/vercel/next.js)
- [Supabase Discord](https://discord.supabase.com)
- [Stack Overflow](https://stackoverflow.com/questions/tagged/next.js)

### Professional Support
- **Vercel Pro**: Advanced deployment features
- **Supabase Pro**: Enhanced database and support
- **Custom Support**: Contact for enterprise needs

---

**Last Updated:** 2024 | **Deployment Version:** 0.1.0