# Component Library Documentation - Absensio Leave Management System

## Overview

The Absensio component library is built on **shadcn/ui** and **Radix UI** primitives, providing a comprehensive set of accessible, customizable, and production-ready components. All components follow consistent design patterns and accessibility standards.

**Design System:** Modern, clean interface inspired by contemporary HR platforms
**Accessibility:** WCAG 2.1 AA compliant
**Customization:** Full theme support with CSS variables

## Component Architecture

### Design Principles

1. **Accessibility First** - All components meet WCAG 2.1 AA standards
2. **Composition Over Configuration** - Flexible, composable components
3. **Consistent Patterns** - Unified design language across all components
4. **Performance Optimized** - Minimal bundle impact, lazy loading
5. **Type Safety** - Full TypeScript support with proper type definitions

### Technology Stack

- **Base Library:** Radix UI primitives
- **Styling:** TailwindCSS with CSS variables
- **Icons:** Lucide React
- **Animations:** Tailwind CSS and Framer Motion (where needed)
- **Form Handling:** React Hook Form integration
- **Validation:** Zod schema validation

---

## Base UI Components

### Button Component

**Location:** `src/components/ui/button.tsx`

**Features:**
- Multiple variants (default, destructive, outline, secondary, ghost, link)
- Size options (default, sm, lg, icon)
- Loading states with spinner
- Accessibility support (focus, keyboard navigation)

```typescript
import { Button } from "@/components/ui/button"

// Basic usage
<Button>Click me</Button>

// Variants
<Button variant="destructive">Delete</Button>
<Button variant="outline">Cancel</Button>
<Button variant="ghost">Subtle action</Button>

// Sizes
<Button size="sm">Small</Button>
<Button size="lg">Large</Button>
<Button size="icon">
  <Icon className="h-4 w-4" />
</Button>

// States
<Button disabled>Disabled</Button>
<Button loading>Processing...</Button>

// With icons
<Button>
  <PlusIcon className="mr-2 h-4 w-4" />
  Add New
</Button>
```

**Props Interface:**
```typescript
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
  size?: 'default' | 'sm' | 'lg' | 'icon'
  loading?: boolean
  asChild?: boolean
}
```

### Input Component

**Location:** `src/components/ui/input.tsx`

**Features:**
- Standard text input with consistent styling
- Error state styling
- Integration with form libraries
- Accessibility attributes

```typescript
import { Input } from "@/components/ui/input"

// Basic usage
<Input placeholder="Enter your name" />

// With error state
<Input
  placeholder="Email address"
  className="border-red-500"
  aria-invalid="true"
/>

// Form integration
<Input
  {...register("email")}
  placeholder="Email"
  type="email"
/>
```

### Label Component

**Location:** `src/components/ui/label.tsx`

```typescript
import { Label } from "@/components/ui/label"

<Label htmlFor="email">Email Address</Label>
<Input id="email" type="email" />
```

### Textarea Component

**Location:** `src/components/ui/textarea.tsx`

```typescript
import { Textarea } from "@/components/ui/textarea"

<Textarea
  placeholder="Enter your message..."
  rows={4}
/>
```

### Select Component

**Location:** `src/components/ui/select.tsx`

**Features:**
- Accessible dropdown with keyboard navigation
- Search functionality
- Multi-select support
- Custom option rendering

```typescript
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

<Select>
  <SelectTrigger className="w-[180px]">
    <SelectValue placeholder="Select a fruit" />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="apple">Apple</SelectItem>
    <SelectItem value="banana">Banana</SelectItem>
    <SelectItem value="orange">Orange</SelectItem>
  </SelectContent>
</Select>
```

---

## Layout Components

### Navigation Components

#### Sidebar Navigation

**Location:** `src/components/layout/sidebar.tsx`

**Features:**
- Responsive design (desktop/mobile)
- Role-based navigation items
- Active state indication
- Collapsible on mobile

```typescript
import { Sidebar } from "@/components/layout/sidebar"

<Sidebar
  userRole="admin"
  collapsed={false}
  onToggle={() => setCollapsed(!collapsed)}
>
  <SidebarItem
    href="/dashboard"
    icon={HomeIcon}
    label="Dashboard"
    active={pathname === '/dashboard'}
  />
  <SidebarItem
    href="/requests"
    icon={FileTextIcon}
    label="Leave Requests"
  />
</Sidebar>
```

#### Header Component

**Location:** `src/components/layout/header.tsx`

```typescript
import { Header } from "@/components/layout/header"

<Header
  user={currentUser}
  onMenuToggle={() => setMobileMenuOpen(!mobileMenuOpen)}
  notifications={unreadNotifications}
/>
```

### Page Layout

**Location:** `src/components/layout/page-layout.tsx`

```typescript
import { PageLayout } from "@/components/layout/page-layout"

<PageLayout
  title="Dashboard"
  subtitle="Welcome back, John"
  actions={
    <Button>
      <PlusIcon className="mr-2 h-4 w-4" />
      New Request
    </Button>
  }
>
  <div className="grid gap-6">
    {/* Page content */}
  </div>
</PageLayout>
```

---

## Form Components

### Form Wrapper

**Location:** `src/components/forms/form-wrapper.tsx`

**Features:**
- React Hook Form integration
- Zod validation
- Error handling and display
- Loading states

```typescript
import { FormWrapper } from "@/components/forms/form-wrapper"
import { z } from "zod"

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8)
})

<FormWrapper
  schema={schema}
  onSubmit={handleSubmit}
  loading={isSubmitting}
>
  {({ register, formState: { errors } }) => (
    <>
      <FormField
        label="Email"
        error={errors.email?.message}
      >
        <Input
          {...register("email")}
          type="email"
          placeholder="john@example.com"
        />
      </FormField>

      <FormField
        label="Password"
        error={errors.password?.message}
      >
        <Input
          {...register("password")}
          type="password"
        />
      </FormField>

      <Button type="submit" loading={isSubmitting}>
        Sign In
      </Button>
    </>
  )}
</FormWrapper>
```

### Leave Request Form

**Location:** `src/components/forms/leave-request-form.tsx`

**Features:**
- Date range selection with validation
- Leave type selection
- Working days calculation
- File attachment support

```typescript
import { LeaveRequestForm } from "@/components/forms/leave-request-form"

<LeaveRequestForm
  onSubmit={handleLeaveRequest}
  userBalance={userLeaveBalance}
  loading={isSubmitting}
  initialData={editData} // For edit mode
/>
```

### Date Picker

**Location:** `src/components/forms/date-picker.tsx`

```typescript
import { DatePicker } from "@/components/forms/date-picker"

<DatePicker
  value={selectedDate}
  onChange={setSelectedDate}
  placeholder="Select date"
  disabled={(date) => date < new Date()}
/>
```

---

## Data Display Components

### Data Table

**Location:** `src/components/tables/data-table.tsx`

**Features:**
- Sorting and filtering
- Pagination
- Row selection
- Action buttons
- Responsive design

```typescript
import { DataTable } from "@/components/tables/data-table"
import { ColumnDef } from "@tanstack/react-table"

const columns: ColumnDef<LeaveRequest>[] = [
  {
    accessorKey: "employee_name",
    header: "Employee"
  },
  {
    accessorKey: "type",
    header: "Type",
    cell: ({ row }) => (
      <Badge variant={row.original.type === 'paid' ? 'default' : 'secondary'}>
        {row.original.type}
      </Badge>
    )
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <StatusBadge status={row.original.status} />
    )
  },
  {
    id: "actions",
    cell: ({ row }) => (
      <TableActions
        onEdit={() => handleEdit(row.original)}
        onDelete={() => handleDelete(row.original)}
        onApprove={() => handleApprove(row.original)}
      />
    )
  }
]

<DataTable
  columns={columns}
  data={leaveRequests}
  filtering={true}
  pagination={true}
  loading={isLoading}
  onRowClick={(row) => handleRowClick(row)}
/>
```

### Stats Cards

**Location:** `src/components/dashboard/stats-cards.tsx`

```typescript
import { StatsCards } from "@/components/dashboard/stats-cards"

const stats = [
  {
    title: "Total Employees",
    value: "150",
    icon: UsersIcon,
    change: "+5%",
    changeType: "positive"
  },
  {
    title: "Pending Requests",
    value: "12",
    icon: ClockIcon,
    change: "-2%",
    changeType: "negative"
  }
]

<StatsCards stats={stats} />
```

### Calendar Component

**Location:** `src/components/calendar/leave-calendar.tsx`

```typescript
import { LeaveCalendar } from "@/components/calendar/leave-calendar"

<LeaveCalendar
  events={leaveEvents}
  onDateSelect={handleDateSelect}
  onEventClick={handleEventClick}
  view="month"
/>
```

---

## Feedback Components

### Toast Notifications

**Location:** `src/components/ui/sonner.tsx`

```typescript
import { toast } from "sonner"

// Success notification
toast.success("Leave request submitted successfully!")

// Error notification
toast.error("Failed to submit request. Please try again.")

// Custom notification
toast("Custom message", {
  description: "Additional details here",
  action: {
    label: "Undo",
    onClick: () => handleUndo()
  }
})
```

### Loading States

**Location:** `src/components/ui/page-loader.tsx`

```typescript
import { PageLoader } from "@/components/ui/page-loader"
import { Skeleton } from "@/components/ui/skeleton"

// Full page loader
<PageLoader />

// Skeleton loading
<div className="space-y-4">
  <Skeleton className="h-12 w-full" />
  <Skeleton className="h-4 w-3/4" />
  <Skeleton className="h-4 w-1/2" />
</div>
```

### Error Boundary

**Location:** `src/components/error-boundary.tsx`

```typescript
import { ErrorBoundary } from "@/components/error-boundary"

<ErrorBoundary
  fallback={<ErrorFallback />}
  onError={(error, errorInfo) => {
    console.error('Component error:', error)
    // Log to error reporting service
  }}
>
  <YourComponent />
</ErrorBoundary>
```

---

## Modal Components

### Dialog

**Location:** `src/components/ui/dialog.tsx`

```typescript
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

<Dialog>
  <DialogTrigger asChild>
    <Button>Open Dialog</Button>
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Confirm Action</DialogTitle>
      <DialogDescription>
        Are you sure you want to delete this leave request?
      </DialogDescription>
    </DialogHeader>
    <div className="flex justify-end space-x-2">
      <Button variant="outline">Cancel</Button>
      <Button variant="destructive">Delete</Button>
    </div>
  </DialogContent>
</Dialog>
```

### Sheet (Slide-over)

**Location:** `src/components/ui/sheet.tsx`

```typescript
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

<Sheet>
  <SheetTrigger asChild>
    <Button>Open Sheet</Button>
  </SheetTrigger>
  <SheetContent>
    <SheetHeader>
      <SheetTitle>Leave Request Details</SheetTitle>
      <SheetDescription>
        Review and manage this leave request
      </SheetDescription>
    </SheetHeader>
    {/* Sheet content */}
  </SheetContent>
</Sheet>
```

---

## Specialized Components

### File Upload

**Location:** `src/components/ui/file-upload.tsx`

```typescript
import { FileUpload } from "@/components/ui/file-upload"

<FileUpload
  accept=".pdf,.jpg,.png"
  maxSize={10 * 1024 * 1024} // 10MB
  onUpload={handleFileUpload}
  multiple={true}
>
  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
    <UploadIcon className="mx-auto h-12 w-12 text-gray-400" />
    <p className="mt-2 text-sm text-gray-600">
      Drop files here or click to upload
    </p>
  </div>
</FileUpload>
```

### Status Badge

**Location:** `src/components/ui/status-badge.tsx`

```typescript
import { StatusBadge } from "@/components/ui/status-badge"

<StatusBadge status="approved" />
<StatusBadge status="pending" />
<StatusBadge status="rejected" />
```

### User Avatar

**Location:** `src/components/ui/avatar.tsx`

```typescript
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

<Avatar>
  <AvatarImage src={user.avatar_url} alt={user.full_name} />
  <AvatarFallback>
    {user.full_name.split(' ').map(n => n[0]).join('')}
  </AvatarFallback>
</Avatar>
```

---

## Theme and Customization

### CSS Variables

**Location:** `src/app/globals.css`

```css
:root {
  /* Colors */
  --background: 0 0% 100%;
  --foreground: 222.2 84% 4.9%;
  --primary: 222.2 47.4% 11.2%;
  --primary-foreground: 210 40% 98%;
  --secondary: 210 40% 96%;
  --secondary-foreground: 222.2 84% 4.9%;
  --muted: 210 40% 96%;
  --muted-foreground: 215.4 16.3% 46.9%;
  --accent: 210 40% 96%;
  --accent-foreground: 222.2 84% 4.9%;
  --destructive: 0 84.2% 60.2%;
  --destructive-foreground: 210 40% 98%;
  --border: 214.3 31.8% 91.4%;
  --input: 214.3 31.8% 91.4%;
  --ring: 222.2 84% 4.9%;
  --radius: 0.5rem;

  /* Leave request specific colors */
  --leave-approved: 142 71% 45%;
  --leave-pending: 45 93% 47%;
  --leave-rejected: 0 84% 60%;
}

.dark {
  --background: 222.2 84% 4.9%;
  --foreground: 210 40% 98%;
  /* ... dark theme variables */
}
```

### Theme Provider

**Location:** `src/components/theme-provider.tsx`

```typescript
import { ThemeProvider } from "@/components/theme-provider"

export default function App({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  )
}
```

### Theme Toggle

```typescript
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { MoonIcon, SunIcon } from "lucide-react"

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    >
      <SunIcon className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <MoonIcon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
      <span className="sr-only">Toggle theme</span>
    </Button>
  )
}
```

---

## Accessibility Guidelines

### ARIA Support

All components include proper ARIA attributes:

```typescript
// Button with loading state
<Button
  aria-disabled={loading}
  aria-describedby={loading ? "loading-text" : undefined}
>
  {loading && <span id="loading-text" className="sr-only">Loading</span>}
  Submit
</Button>

// Form field with error
<div>
  <Label htmlFor="email" className={errors.email ? "text-red-500" : ""}>
    Email
  </Label>
  <Input
    id="email"
    aria-invalid={!!errors.email}
    aria-describedby={errors.email ? "email-error" : undefined}
  />
  {errors.email && (
    <p id="email-error" className="text-red-500 text-sm mt-1">
      {errors.email.message}
    </p>
  )}
</div>
```

### Keyboard Navigation

```typescript
// Custom keyboard navigation example
const handleKeyDown = (event: React.KeyboardEvent) => {
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      focusNextItem()
      break
    case 'ArrowUp':
      event.preventDefault()
      focusPreviousItem()
      break
    case 'Enter':
    case ' ':
      event.preventDefault()
      selectCurrentItem()
      break
    case 'Escape':
      event.preventDefault()
      closeMenu()
      break
  }
}
```

### Screen Reader Support

```typescript
// Live region for dynamic content
<div aria-live="polite" aria-atomic="true" className="sr-only">
  {statusMessage}
</div>

// Skip links
<a
  href="#main-content"
  className="sr-only focus:not-sr-only focus:absolute focus:top-0 focus:left-0"
>
  Skip to main content
</a>
```

---

## Component Testing

### Component Test Example

```typescript
// __tests__/components/ui/button.test.tsx
import { render, screen, fireEvent } from '@testing-library/react'
import { Button } from '@/components/ui/button'

describe('Button Component', () => {
  test('renders with correct text', () => {
    render(<Button>Click me</Button>)
    expect(screen.getByRole('button', { name: /click me/i })).toBeInTheDocument()
  })

  test('handles click events', () => {
    const handleClick = jest.fn()
    render(<Button onClick={handleClick}>Click me</Button>)

    fireEvent.click(screen.getByRole('button'))
    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  test('shows loading state', () => {
    render(<Button loading>Submit</Button>)

    expect(screen.getByRole('button')).toBeDisabled()
    expect(screen.getByText(/loading/i)).toBeInTheDocument()
  })

  test('applies correct variant classes', () => {
    render(<Button variant="destructive">Delete</Button>)

    expect(screen.getByRole('button')).toHaveClass('bg-destructive')
  })
})
```

### Accessibility Testing

```typescript
// __tests__/components/accessibility.test.tsx
import { render } from '@testing-library/react'
import { axe, toHaveNoViolations } from 'jest-axe'
import { LeaveRequestForm } from '@/components/forms/leave-request-form'

expect.extend(toHaveNoViolations)

describe('Accessibility Tests', () => {
  test('leave request form has no accessibility violations', async () => {
    const { container } = render(<LeaveRequestForm />)
    const results = await axe(container)

    expect(results).toHaveNoViolations()
  })
})
```

---

## Performance Optimization

### Code Splitting

```typescript
// Lazy loading components
import { lazy, Suspense } from 'react'
import { PageLoader } from '@/components/ui/page-loader'

const LazyCalendar = lazy(() => import('@/components/calendar/leave-calendar'))

export function CalendarPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <LazyCalendar />
    </Suspense>
  )
}
```

### Memoization

```typescript
import { memo, useMemo } from 'react'

// Memoized component
export const StatsCard = memo(({ stat }: { stat: StatItem }) => {
  const formattedValue = useMemo(() => {
    return new Intl.NumberFormat().format(stat.value)
  }, [stat.value])

  return (
    <div className="bg-card p-6 rounded-lg">
      <h3 className="text-sm font-medium text-muted-foreground">
        {stat.title}
      </h3>
      <p className="text-2xl font-bold">{formattedValue}</p>
    </div>
  )
})
```

---

## Component Guidelines

### Creating New Components

1. **Follow the established patterns:**
   ```typescript
   // Component structure template
   interface ComponentProps {
     children?: React.ReactNode
     className?: string
     // Specific props...
   }

   export const Component = forwardRef<HTMLElement, ComponentProps>(
     ({ children, className, ...props }, ref) => {
       return (
         <element
           ref={ref}
           className={cn("base-classes", className)}
           {...props}
         >
           {children}
         </element>
       )
     }
   )
   Component.displayName = "Component"
   ```

2. **Include proper TypeScript types:**
   ```typescript
   export interface ComponentProps extends
     React.HTMLAttributes<HTMLDivElement> {
     variant?: 'default' | 'secondary'
     size?: 'sm' | 'md' | 'lg'
   }
   ```

3. **Add documentation comments:**
   ```typescript
   /**
    * A flexible button component with multiple variants and sizes.
    *
    * @param variant - The visual style variant
    * @param size - The size of the button
    * @param loading - Whether to show loading state
    */
   export const Button = ({ variant = 'default', ...props }) => {
     // Component implementation
   }
   ```

### Component Checklist

Before creating a new component, ensure:

- [ ] **Accessibility** - ARIA attributes, keyboard navigation
- [ ] **Responsiveness** - Works on all screen sizes
- [ ] **Theme Support** - Uses CSS variables, supports dark/light mode
- [ ] **TypeScript** - Proper type definitions
- [ ] **Testing** - Unit tests and accessibility tests
- [ ] **Documentation** - Clear props documentation
- [ ] **Performance** - Optimized for re-renders
- [ ] **Consistency** - Follows design system patterns

---

## Storybook Integration

### Component Stories

```typescript
// Button.stories.tsx
import type { Meta, StoryObj } from '@storybook/react'
import { Button } from '@/components/ui/button'

const meta: Meta<typeof Button> = {
  title: 'UI/Button',
  component: Button,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['default', 'destructive', 'outline', 'secondary', 'ghost', 'link']
    }
  }
}

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    children: 'Button'
  }
}

export const Destructive: Story = {
  args: {
    variant: 'destructive',
    children: 'Delete'
  }
}

export const Loading: Story = {
  args: {
    loading: true,
    children: 'Please wait...'
  }
}
```

---

## Migration Guide

### Updating Components

When updating components, follow semantic versioning:

1. **Patch (0.0.X)** - Bug fixes, no breaking changes
2. **Minor (0.X.0)** - New features, backward compatible
3. **Major (X.0.0)** - Breaking changes

### Breaking Changes

Document breaking changes with migration paths:

```typescript
// v1.0.0 -> v2.0.0 Migration
// BREAKING: Button variant "primary" renamed to "default"

// Before (v1.0.0)
<Button variant="primary">Submit</Button>

// After (v2.0.0)
<Button variant="default">Submit</Button>

// Migration helper
const ButtonV1 = ({ variant, ...props }) => {
  const newVariant = variant === 'primary' ? 'default' : variant
  return <Button variant={newVariant} {...props} />
}
```

---

## Future Enhancements

### Planned Components

1. **Advanced Data Visualization**
   - Chart components for analytics
   - Interactive dashboard widgets
   - Real-time data displays

2. **Enhanced Forms**
   - Multi-step form wizard
   - Conditional field rendering
   - Advanced validation patterns

3. **Rich Text Editing**
   - WYSIWYG editor for notes
   - Markdown support
   - Collaborative editing

4. **Mobile-First Components**
   - Touch-optimized interactions
   - Gesture support
   - Native app-like components

---

**Last Updated:** 2024 | **Component Library Version:** 0.1.0 | **Components:** 40+