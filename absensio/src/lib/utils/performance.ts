/**
 * Performance monitoring utilities
 */

interface PerformanceMetrics {
  componentRender: number
  apiRequest: number
  pageLoad: number
  cacheHit: number
  cacheMiss: number
}

class PerformanceMonitor {
  private metrics: Partial<PerformanceMetrics> = {}
  private timers = new Map<string, number>()

  // Start timing an operation
  startTimer(key: string) {
    this.timers.set(key, performance.now())
  }

  // End timing and record metric
  endTimer(key: string, category: keyof PerformanceMetrics) {
    const startTime = this.timers.get(key)
    if (startTime) {
      const duration = performance.now() - startTime
      this.recordMetric(category, duration)
      this.timers.delete(key)
      
      // Log slow operations
      if (duration > 1000) {
        console.warn(`Slow ${category}: ${key} took ${duration.toFixed(2)}ms`)
      }
      
      return duration
    }
    return null
  }

  // Record a metric
  recordMetric(category: keyof PerformanceMetrics, value: number) {
    if (!this.metrics[category]) {
      this.metrics[category] = 0
    }
    this.metrics[category]! += value
  }

  // Get current metrics
  getMetrics() {
    return { ...this.metrics }
  }

  // Clear metrics
  clearMetrics() {
    this.metrics = {}
    this.timers.clear()
  }

  // Log performance summary
  logSummary() {
    console.group('Performance Summary')
    Object.entries(this.metrics).forEach(([key, value]) => {
      console.log(`${key}: ${value?.toFixed(2)}ms`)
    })
    console.groupEnd()
  }
}

export const perfMonitor = new PerformanceMonitor()

// React component performance HOC
export function withPerformanceMonitoring<P extends object>(
  Component: React.ComponentType<P>,
  componentName: string
) {
  return function MonitoredComponent(props: P) {
    const renderKey = `${componentName}-render-${Date.now()}`
    
    React.useEffect(() => {
      perfMonitor.startTimer(renderKey)
      return () => {
        perfMonitor.endTimer(renderKey, 'componentRender')
      }
    }, [renderKey])

    return React.createElement(Component, props)
  }
}

// API performance wrapper
export function withAPIMonitoring<T extends (...args: any[]) => Promise<any>>(
  apiFunction: T,
  functionName: string
): T {
  return (async (...args: any[]) => {
    const requestKey = `${functionName}-${Date.now()}`
    perfMonitor.startTimer(requestKey)
    
    try {
      const result = await apiFunction(...args)
      perfMonitor.endTimer(requestKey, 'apiRequest')
      return result
    } catch (error) {
      perfMonitor.endTimer(requestKey, 'apiRequest')
      throw error
    }
  }) as T
}

// Page load monitoring
export function measurePageLoad() {
  if (typeof window !== 'undefined') {
    window.addEventListener('load', () => {
      const loadTime = performance.now()
      perfMonitor.recordMetric('pageLoad', loadTime)
      
      // Report Web Vitals if available
      if ('getEntriesByType' in performance) {
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
        if (navigation) {
          console.log('Page Performance:', {
            DOMContentLoaded: navigation.domContentLoadedEventEnd - navigation.domContentLoadedEventStart,
            LoadComplete: navigation.loadEventEnd - navigation.loadEventStart,
            FirstByte: navigation.responseStart - navigation.requestStart,
            DNS: navigation.domainLookupEnd - navigation.domainLookupStart,
          })
        }
      }
    })
  }
}

// Cache monitoring
export function trackCacheHit() {
  perfMonitor.recordMetric('cacheHit', 1)
}

export function trackCacheMiss() {
  perfMonitor.recordMetric('cacheMiss', 1)
}

// Bundle size monitoring
export function trackBundleLoad(componentName: string, size?: number) {
  console.log(`[Bundle] Loaded: ${componentName}${size ? ` (${size} bytes)` : ''}`)
}

// Performance budget checker
export function checkPerformanceBudget() {
  const metrics = perfMonitor.getMetrics()
  const budget = {
    componentRender: 100, // 100ms max per component
    apiRequest: 2000,     // 2s max per API request
    pageLoad: 3000,       // 3s max page load
  }

  const violations = []
  Object.entries(budget).forEach(([key, limit]) => {
    const value = metrics[key as keyof PerformanceMetrics]
    if (value && value > limit) {
      violations.push(`${key}: ${value}ms exceeds ${limit}ms budget`)
    }
  })

  if (violations.length > 0) {
    console.warn('Performance Budget Violations:', violations)
  }

  return violations
}

// Initialize monitoring
if (typeof window !== 'undefined') {
  measurePageLoad()
  
  // Report metrics every 30 seconds in development
  if (process.env.NODE_ENV === 'development') {
    setInterval(() => {
      checkPerformanceBudget()
    }, 30000)
  }
}