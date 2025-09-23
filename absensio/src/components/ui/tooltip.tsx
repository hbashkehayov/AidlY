'use client'

import React from 'react'
import { clsx } from 'clsx'

interface TooltipProps {
  children: React.ReactNode
  delayDuration?: number
}

interface TooltipTriggerProps {
  asChild?: boolean
  children: React.ReactNode
}

interface TooltipContentProps {
  children: React.ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  className?: string
}

const TooltipContext = React.createContext<{
  isOpen: boolean
  setIsOpen: (open: boolean) => void
}>({
  isOpen: false,
  setIsOpen: () => {}
})

export function TooltipProvider({ 
  children, 
  delayDuration = 700 
}: { 
  children: React.ReactNode
  delayDuration?: number 
}) {
  return <>{children}</>
}

export function Tooltip({ children, delayDuration = 700 }: TooltipProps) {
  const [isOpen, setIsOpen] = React.useState(false)
  const timeoutRef = React.useRef<NodeJS.Timeout | null>(null)

  const showTooltip = () => {
    timeoutRef.current = setTimeout(() => {
      setIsOpen(true)
    }, delayDuration)
  }

  const hideTooltip = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
    }
    setIsOpen(false)
  }

  React.useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [])

  return (
    <TooltipContext.Provider value={{ isOpen, setIsOpen }}>
      <div 
        className="relative inline-block"
        onMouseEnter={showTooltip}
        onMouseLeave={hideTooltip}
      >
        {children}
      </div>
    </TooltipContext.Provider>
  )
}

export function TooltipTrigger({ asChild, children }: TooltipTriggerProps) {
  return <>{children}</>
}

export function TooltipContent({ 
  children, 
  side = 'top', 
  align = 'center',
  className 
}: TooltipContentProps) {
  const { isOpen } = React.useContext(TooltipContext)

  if (!isOpen) return null

  const sideClasses = {
    top: 'bottom-full mb-2',
    bottom: 'top-full mt-2',
    left: 'right-full mr-2',
    right: 'left-full ml-2'
  }

  const alignClasses = {
    start: {
      top: 'left-0',
      bottom: 'left-0',
      left: 'top-0',
      right: 'top-0'
    },
    center: {
      top: 'left-1/2 transform -translate-x-1/2',
      bottom: 'left-1/2 transform -translate-x-1/2',
      left: 'top-1/2 transform -translate-y-1/2',
      right: 'top-1/2 transform -translate-y-1/2'
    },
    end: {
      top: 'right-0',
      bottom: 'right-0',
      left: 'bottom-0',
      right: 'bottom-0'
    }
  }

  return (
    <div
      className={clsx(
        'absolute z-50 rounded-md bg-white px-3 py-2 text-sm text-gray-900 shadow-lg border border-gray-200',
        'animate-in fade-in-0 zoom-in-95 duration-200',
        sideClasses[side],
        alignClasses[align][side],
        className
      )}
    >
      {children}
      {/* Arrow */}
      <div 
        className={clsx(
          'absolute w-0 h-0',
          {
            'top-full left-1/2 transform -translate-x-1/2 border-l-4 border-r-4 border-t-4 border-l-transparent border-r-transparent border-t-white': side === 'top',
            'bottom-full left-1/2 transform -translate-x-1/2 border-l-4 border-r-4 border-b-4 border-l-transparent border-r-transparent border-b-white': side === 'bottom',
            'right-full top-1/2 transform -translate-y-1/2 border-t-4 border-b-4 border-l-4 border-t-transparent border-b-transparent border-l-white': side === 'left',
            'left-full top-1/2 transform -translate-y-1/2 border-t-4 border-b-4 border-r-4 border-t-transparent border-b-transparent border-r-white': side === 'right'
          }
        )}
      />
      {/* Arrow border */}
      <div 
        className={clsx(
          'absolute w-0 h-0 z-[-1]',
          {
            'top-full left-1/2 transform -translate-x-1/2 translate-y-[-1px] border-l-[5px] border-r-[5px] border-t-[5px] border-l-transparent border-r-transparent border-t-gray-200': side === 'top',
            'bottom-full left-1/2 transform -translate-x-1/2 translate-y-[1px] border-l-[5px] border-r-[5px] border-b-[5px] border-l-transparent border-r-transparent border-b-gray-200': side === 'bottom',
            'right-full top-1/2 transform -translate-y-1/2 translate-x-[1px] border-t-[5px] border-b-[5px] border-l-[5px] border-t-transparent border-b-transparent border-l-gray-200': side === 'left',
            'left-full top-1/2 transform -translate-y-1/2 translate-x-[-1px] border-t-[5px] border-b-[5px] border-r-[5px] border-t-transparent border-b-transparent border-r-gray-200': side === 'right'
          }
        )}
      />
    </div>
  )
}