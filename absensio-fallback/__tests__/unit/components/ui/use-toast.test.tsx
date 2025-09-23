import React from 'react'
import { renderHook, act } from '@testing-library/react'
import '@testing-library/jest-dom'
import { useToast, ToastProvider, reducer, toast as toastFunction } from '@/components/ui/use-toast'

// Mock nanoid
jest.mock('nanoid', () => ({
  nanoid: jest.fn(() => 'mock-id-123')
}))

describe('useToast', () => {
  test('should return initial empty toasts', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    expect(result.current.toasts).toEqual([])
    expect(typeof result.current.toast).toBe('function')
    expect(typeof result.current.dismiss).toBe('function')
  })

  test('should add toast with default properties', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    act(() => {
      result.current.toast({
        title: 'Test Toast',
        description: 'Test description'
      })
    })

    expect(result.current.toasts).toHaveLength(1)
    expect(result.current.toasts[0]).toMatchObject({
      id: 'mock-id-123',
      title: 'Test Toast',
      description: 'Test description'
    })
  })

  test('should add toast with custom properties', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    act(() => {
      result.current.toast({
        id: 'custom-id',
        title: 'Custom Toast',
        description: 'Custom description',
        variant: 'destructive',
        action: <button>Action</button>
      })
    })

    expect(result.current.toasts).toHaveLength(1)
    expect(result.current.toasts[0]).toMatchObject({
      id: 'custom-id',
      title: 'Custom Toast',
      description: 'Custom description',
      variant: 'destructive'
    })
    expect(result.current.toasts[0].action).toBeDefined()
  })

  test('should dismiss toast by id', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    act(() => {
      result.current.toast({
        id: 'toast-1',
        title: 'Toast 1'
      })
      result.current.toast({
        id: 'toast-2',
        title: 'Toast 2'
      })
    })

    expect(result.current.toasts).toHaveLength(2)

    act(() => {
      result.current.dismiss('toast-1')
    })

    expect(result.current.toasts).toHaveLength(1)
    expect(result.current.toasts[0].id).toBe('toast-2')
  })

  test('should dismiss all toasts when no id provided', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    act(() => {
      result.current.toast({ title: 'Toast 1' })
      result.current.toast({ title: 'Toast 2' })
      result.current.toast({ title: 'Toast 3' })
    })

    expect(result.current.toasts).toHaveLength(3)

    act(() => {
      result.current.dismiss()
    })

    expect(result.current.toasts).toHaveLength(0)
  })

  test('should limit toasts to TOAST_LIMIT', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    // Add more than TOAST_LIMIT toasts
    act(() => {
      for (let i = 0; i < 5; i++) {
        result.current.toast({ title: `Toast ${i}` })
      }
    })

    // Should only keep the most recent toast(s) based on TOAST_LIMIT
    expect(result.current.toasts.length).toBeLessThanOrEqual(1) // TOAST_LIMIT is typically 1
  })

  test('should handle toast with only title', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    act(() => {
      result.current.toast({
        title: 'Simple Toast'
      })
    })

    expect(result.current.toasts[0]).toMatchObject({
      title: 'Simple Toast'
    })
    expect(result.current.toasts[0].description).toBeUndefined()
  })

  test('should handle toast with only description', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    act(() => {
      result.current.toast({
        description: 'Description only'
      })
    })

    expect(result.current.toasts[0]).toMatchObject({
      description: 'Description only'
    })
  })

  test('should update existing toast if same id provided', () => {
    const { result } = renderHook(() => useToast(), {
      wrapper: ToastProvider
    })

    act(() => {
      result.current.toast({
        id: 'update-toast',
        title: 'Original Title'
      })
    })

    expect(result.current.toasts[0].title).toBe('Original Title')

    act(() => {
      result.current.toast({
        id: 'update-toast',
        title: 'Updated Title',
        description: 'Added description'
      })
    })

    expect(result.current.toasts).toHaveLength(1)
    expect(result.current.toasts[0]).toMatchObject({
      id: 'update-toast',
      title: 'Updated Title',
      description: 'Added description'
    })
  })
})

describe('toast reducer', () => {
  const initialState = {
    toasts: []
  }

  test('should handle ADD_TOAST action', () => {
    const toast = {
      id: 'test-id',
      title: 'Test',
      description: 'Test description'
    }

    const action = {
      type: 'ADD_TOAST' as const,
      toast
    }

    const newState = reducer(initialState, action)

    expect(newState.toasts).toHaveLength(1)
    expect(newState.toasts[0]).toEqual(toast)
  })

  test('should handle UPDATE_TOAST action', () => {
    const existingToast = {
      id: 'test-id',
      title: 'Original',
      description: 'Original description'
    }

    const stateWithToast = {
      toasts: [existingToast]
    }

    const action = {
      type: 'UPDATE_TOAST' as const,
      toast: {
        id: 'test-id',
        title: 'Updated',
        description: 'Updated description'
      }
    }

    const newState = reducer(stateWithToast, action)

    expect(newState.toasts).toHaveLength(1)
    expect(newState.toasts[0]).toEqual({
      id: 'test-id',
      title: 'Updated',
      description: 'Updated description'
    })
  })

  test('should handle DISMISS_TOAST action with id', () => {
    const stateWithToasts = {
      toasts: [
        { id: 'toast-1', title: 'Toast 1' },
        { id: 'toast-2', title: 'Toast 2' }
      ]
    }

    const action = {
      type: 'DISMISS_TOAST' as const,
      toastId: 'toast-1'
    }

    const newState = reducer(stateWithToasts, action)

    expect(newState.toasts).toHaveLength(1)
    expect(newState.toasts[0].id).toBe('toast-2')
  })

  test('should handle DISMISS_TOAST action without id (dismiss all)', () => {
    const stateWithToasts = {
      toasts: [
        { id: 'toast-1', title: 'Toast 1' },
        { id: 'toast-2', title: 'Toast 2' }
      ]
    }

    const action = {
      type: 'DISMISS_TOAST' as const
    }

    const newState = reducer(stateWithToasts, action)

    expect(newState.toasts).toHaveLength(0)
  })

  test('should handle REMOVE_TOAST action', () => {
    const stateWithToasts = {
      toasts: [
        { id: 'toast-1', title: 'Toast 1' },
        { id: 'toast-2', title: 'Toast 2' }
      ]
    }

    const action = {
      type: 'REMOVE_TOAST' as const,
      toastId: 'toast-1'
    }

    const newState = reducer(stateWithToasts, action)

    expect(newState.toasts).toHaveLength(1)
    expect(newState.toasts[0].id).toBe('toast-2')
  })

  test('should return current state for unknown action', () => {
    const action = {
      type: 'UNKNOWN_ACTION' as any
    }

    const newState = reducer(initialState, action)

    expect(newState).toBe(initialState)
  })

  test('should enforce TOAST_LIMIT when adding toasts', () => {
    const stateWithMaxToasts = {
      toasts: [
        { id: 'existing-toast', title: 'Existing' }
      ]
    }

    const action = {
      type: 'ADD_TOAST' as const,
      toast: {
        id: 'new-toast',
        title: 'New Toast'
      }
    }

    const newState = reducer(stateWithMaxToasts, action)

    // Should replace the old toast with the new one (TOAST_LIMIT = 1)
    expect(newState.toasts).toHaveLength(1)
    expect(newState.toasts[0].id).toBe('new-toast')
  })
})

describe('toast function', () => {
  test('should be a function', () => {
    expect(typeof toastFunction).toBe('function')
  })

  test('should have convenience methods', () => {
    expect(typeof toastFunction.success).toBe('function')
    expect(typeof toastFunction.error).toBe('function')
    expect(typeof toastFunction.destructive).toBe('function')
  })
})