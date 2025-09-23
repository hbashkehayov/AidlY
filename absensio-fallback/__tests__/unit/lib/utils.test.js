/**
 * @jest-environment node
 */

const { cn } = require('../../../src/lib/utils')

describe('Utils Module', () => {
  describe('cn - Class Name Utility', () => {
    test('should merge single class name', () => {
      const result = cn('text-red-500')
      expect(result).toBe('text-red-500')
    })

    test('should merge multiple class names', () => {
      const result = cn('text-red-500', 'bg-blue-500')
      expect(result).toBe('text-red-500 bg-blue-500')
    })

    test('should handle conditional classes', () => {
      const isActive = true
      const isDisabled = false
      const result = cn(
        'base-class',
        isActive && 'active-class',
        isDisabled && 'disabled-class'
      )
      expect(result).toBe('base-class active-class')
    })

    test('should handle undefined and null values', () => {
      const result = cn('base-class', undefined, null, 'another-class')
      expect(result).toBe('base-class another-class')
    })

    test('should merge tailwind classes correctly (last wins)', () => {
      const result = cn('text-red-500', 'text-blue-500')
      expect(result).toBe('text-blue-500')
    })

    test('should handle padding and margin conflicts', () => {
      const result = cn('p-4', 'px-8')
      expect(result).toBe('p-4 px-8')
    })

    test('should handle arrays of classes', () => {
      const result = cn(['text-sm', 'font-bold'], 'text-lg')
      expect(result).toBe('font-bold text-lg')
    })

    test('should handle object notation', () => {
      const result = cn({
        'text-red-500': true,
        'bg-blue-500': false,
        'font-bold': true
      })
      expect(result).toBe('text-red-500 font-bold')
    })

    test('should handle complex nested conditions', () => {
      const theme = 'dark'
      const size = 'lg'
      const result = cn(
        'base-button',
        theme === 'dark' && 'dark:bg-gray-800',
        {
          'text-sm': size === 'sm',
          'text-base': size === 'md',
          'text-lg': size === 'lg'
        }
      )
      expect(result).toBe('base-button dark:bg-gray-800 text-lg')
    })

    test('should handle empty strings', () => {
      const result = cn('', 'valid-class', '')
      expect(result).toBe('valid-class')
    })

    test('should handle no arguments', () => {
      const result = cn()
      expect(result).toBe('')
    })

    test('should deduplicate identical classes', () => {
      const result = cn('text-red-500', 'text-red-500', 'font-bold')
      expect(result).toBe('text-red-500 font-bold')
    })

    test('should handle responsive variants', () => {
      const result = cn('text-sm', 'md:text-lg', 'lg:text-xl')
      expect(result).toBe('text-sm md:text-lg lg:text-xl')
    })

    test('should merge hover and focus states', () => {
      const result = cn(
        'text-blue-500',
        'hover:text-blue-700',
        'focus:ring-2'
      )
      expect(result).toBe('text-blue-500 hover:text-blue-700 focus:ring-2')
    })

    test('should handle arbitrary values', () => {
      const result = cn('text-[14px]', 'bg-[#1a1a1a]')
      expect(result).toBe('text-[14px] bg-[#1a1a1a]')
    })

    test('should handle important modifier', () => {
      const result = cn('!text-red-500', 'text-blue-500')
      expect(result).toBe('!text-red-500 text-blue-500')
    })

    test('should handle mixed input types', () => {
      const result = cn(
        'base',
        ['array-class'],
        { 'object-class': true },
        null,
        undefined,
        'final-class'
      )
      expect(result).toBe('base array-class object-class final-class')
    })
  })
})