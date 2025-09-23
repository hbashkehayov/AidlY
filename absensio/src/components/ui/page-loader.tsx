'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'

interface PageLoaderProps {
  isLoading?: boolean
  text?: string
  minimal?: boolean
  delay?: number
}

export function PageLoader({ 
  isLoading = true, 
  text = 'Loading...', 
  minimal = false,
  delay = 200 
}: PageLoaderProps) {
  const [show, setShow] = useState(!delay)

  useEffect(() => {
    if (delay && isLoading) {
      const timer = setTimeout(() => setShow(true), delay)
      return () => clearTimeout(timer)
    }
    setShow(isLoading)
  }, [isLoading, delay])

  if (!show || !isLoading) return null

  if (minimal) {
    return (
      <div className="flex items-center justify-center p-4">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] p-8">
      <div className="relative">
        <div className="w-16 h-16 border-4 border-gray-200 border-t-blue-600 rounded-full animate-spin"></div>
        <Loader2 className="absolute inset-0 m-auto h-8 w-8 text-blue-600 animate-pulse" />
      </div>
      <p className="mt-4 text-gray-600 text-sm animate-pulse">{text}</p>
    </div>
  )
}

// Skeleton loaders for specific components
export function TableSkeleton({ rows = 5, columns = 4 }) {
  return (
    <div className="animate-pulse">
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
            {Array.from({ length: columns }).map((_, j) => (
              <div key={j} className="h-4 bg-gray-200 rounded"></div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function CardSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="bg-white p-6 rounded-lg border border-gray-200 space-y-4">
        <div className="h-6 bg-gray-200 rounded w-3/4"></div>
        <div className="space-y-2">
          <div className="h-4 bg-gray-200 rounded"></div>
          <div className="h-4 bg-gray-200 rounded w-5/6"></div>
        </div>
      </div>
    </div>
  )
}

export function CalendarSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="bg-white p-6 rounded-lg border border-gray-200">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div className="h-8 bg-gray-200 rounded w-48"></div>
          <div className="flex gap-2">
            <div className="h-8 w-20 bg-gray-200 rounded"></div>
            <div className="h-8 w-20 bg-gray-200 rounded"></div>
          </div>
        </div>
        
        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 35 }).map((_, i) => (
            <div key={i} className="h-20 bg-gray-100 rounded border border-gray-200">
              <div className="p-2">
                <div className="h-4 bg-gray-200 rounded w-6 mb-2"></div>
                <div className="space-y-1">
                  <div className="h-3 bg-gray-200 rounded w-full"></div>
                  <div className="h-3 bg-gray-200 rounded w-3/4"></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}