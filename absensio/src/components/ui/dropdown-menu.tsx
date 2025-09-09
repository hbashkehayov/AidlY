'use client'

import React, { createContext, useContext, useRef, useState, useEffect } from 'react'
import { clsx } from 'clsx'

interface DropdownContextType {
  isOpen: boolean
  setIsOpen: (open: boolean) => void
}

const DropdownContext = createContext<DropdownContextType>({
  isOpen: false,
  setIsOpen: () => {}
})

export function DropdownMenu({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  
  return (
    <DropdownContext.Provider value={{ isOpen, setIsOpen }}>
      <div className="relative inline-block">
        {children}
      </div>
    </DropdownContext.Provider>
  )
}

export function DropdownMenuTrigger({ 
  asChild, 
  children 
}: { 
  asChild?: boolean
  children: React.ReactNode 
}) {
  const { isOpen, setIsOpen } = useContext(DropdownContext)
  
  const handleClick = () => {
    setIsOpen(!isOpen)
  }

  if (asChild && React.isValidElement(children)) {
    return React.cloneElement(children, {
      onClick: handleClick
    })
  }

  return (
    <button
      onClick={handleClick}
      aria-expanded={isOpen}
      aria-haspopup={true}
    >
      {children}
    </button>
  )
}

export function DropdownMenuContent({ 
  children, 
  align = 'start',
  className 
}: { 
  children: React.ReactNode
  align?: 'start' | 'end' | 'center'
  className?: string
}) {
  const { isOpen, setIsOpen } = useContext(DropdownContext)
  const contentRef = useRef<HTMLDivElement>(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (contentRef.current && !contentRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen, setIsOpen])

  // Close dropdown on Escape key
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
    }

    return () => {
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, setIsOpen])

  if (!isOpen) return null

  const alignClasses = {
    start: 'left-0',
    end: 'right-0',
    center: 'left-1/2 transform -translate-x-1/2'
  }

  return (
    <div
      ref={contentRef}
      className={clsx(
        'absolute top-full mt-1 z-50',
        'min-w-[8rem] rounded-md bg-white shadow-lg ring-1 ring-black ring-opacity-5',
        'animate-in fade-in-0 zoom-in-95 duration-200',
        alignClasses[align],
        className
      )}
    >
      <div className="py-1">
        {children}
      </div>
    </div>
  )
}

export function DropdownMenuItem({ 
  children, 
  onClick,
  disabled = false,
  className 
}: { 
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  className?: string
}) {
  const { setIsOpen } = useContext(DropdownContext)

  const handleClick = () => {
    if (!disabled && onClick) {
      onClick()
    }
    setIsOpen(false)
  }

  return (
    <button
      onClick={handleClick}
      disabled={disabled}
      className={clsx(
        'flex w-full items-center px-4 py-2 text-sm text-left',
        'hover:bg-gray-100 focus:bg-gray-100 focus:outline-none',
        disabled ? 'text-gray-400 cursor-not-allowed' : 'text-gray-700 cursor-pointer',
        className
      )}
    >
      {children}
    </button>
  )
}