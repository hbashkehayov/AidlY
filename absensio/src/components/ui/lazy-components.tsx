'use client'

import { lazy, Suspense, ComponentType } from 'react'
import { CardSkeleton } from './page-loader'

// Lazy load heavy components to reduce initial bundle size
export const LazyPDFRenderer = lazy(() => 
  import('@react-pdf/renderer').then(module => ({ default: module.PDFViewer }))
)

export const LazyCalendarView = lazy(() => 
  import('../calendar/calendar-view').then(module => ({ default: module.CalendarView }))
)

export const LazyAdminDashboard = lazy(() => 
  import('../../app/(dashboard)/admin-dashboard/page').then(module => ({ default: module.default }))
)

export const LazyReportsPage = lazy(() => 
  import('../../app/(dashboard)/reports/page').then(module => ({ default: module.default }))
)

// Wrapper component for lazy loading with suspense
interface LazyWrapperProps {
  children: React.ReactNode
  fallback?: React.ReactNode
}

export function LazyWrapper({ children, fallback = <CardSkeleton /> }: LazyWrapperProps) {
  return (
    <Suspense fallback={fallback}>
      {children}
    </Suspense>
  )
}

// Higher-order component for lazy loading
export function withLazyLoading<P extends object>(
  Component: ComponentType<P>,
  fallback?: React.ReactNode
) {
  return function LazyComponent(props: P) {
    return (
      <Suspense fallback={fallback || <CardSkeleton />}>
        <Component {...props} />
      </Suspense>
    )
  }
}

// Utility to create route-level code splitting
export function createLazyRoute(importFn: () => Promise<{ default: ComponentType<any> }>) {
  return lazy(importFn)
}

// Pre-optimized lazy components for common heavy features
export const LazyComponents = {
  PDFRenderer: LazyPDFRenderer,
  CalendarView: LazyCalendarView,
  AdminDashboard: LazyAdminDashboard,
  ReportsPage: LazyReportsPage,
}

// Bundle size monitoring (dev only)
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
  // @ts-ignore
  window.__BUNDLE_MONITOR = {
    lazyComponents: Object.keys(LazyComponents),
    loadedComponents: new Set(),
    
    trackLoad(componentName: string) {
      // @ts-ignore
      this.loadedComponents.add(componentName)
      console.log(`[Bundle Monitor] Loaded: ${componentName}`, {
        total: this.loadedComponents.size,
        remaining: this.lazyComponents.length - this.loadedComponents.size
      })
    }
  }
}