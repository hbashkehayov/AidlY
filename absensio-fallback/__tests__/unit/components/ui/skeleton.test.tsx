import React from 'react'
import { render } from '@testing-library/react'
import { Skeleton } from '@/components/ui/skeleton'

describe('Skeleton Component', () => {
  test('should render skeleton element', () => {
    const { container } = render(<Skeleton />)
    const skeleton = container.firstChild
    expect(skeleton).toBeInTheDocument()
  })

  test('should have correct default classes', () => {
    const { container } = render(<Skeleton />)
    const skeleton = container.firstChild as HTMLElement
    expect(skeleton).toHaveClass('animate-pulse')
    expect(skeleton).toHaveClass('rounded-md')
    expect(skeleton).toHaveClass('bg-muted')
  })

  test('should apply custom className', () => {
    const { container } = render(<Skeleton className="custom-class" />)
    const skeleton = container.firstChild as HTMLElement
    expect(skeleton).toHaveClass('custom-class')
    expect(skeleton).toHaveClass('animate-pulse') // Should still have default classes
  })

  test('should merge classes correctly', () => {
    const { container } = render(<Skeleton className="h-4 w-full" />)
    const skeleton = container.firstChild as HTMLElement
    expect(skeleton).toHaveClass('h-4')
    expect(skeleton).toHaveClass('w-full')
    expect(skeleton).toHaveClass('animate-pulse')
    expect(skeleton).toHaveClass('rounded-md')
    expect(skeleton).toHaveClass('bg-muted')
  })

  test('should render as div element by default', () => {
    const { container } = render(<Skeleton />)
    const skeleton = container.firstChild as HTMLElement
    expect(skeleton.tagName).toBe('DIV')
  })

  test('should accept data attributes', () => {
    const { container } = render(<Skeleton data-testid="loading-skeleton" />)
    const skeleton = container.firstChild as HTMLElement
    expect(skeleton).toHaveAttribute('data-testid', 'loading-skeleton')
  })

  test('should work with different sizes', () => {
    const { container: container1 } = render(<Skeleton className="h-4 w-4" />)
    const { container: container2 } = render(<Skeleton className="h-8 w-20" />)
    const { container: container3 } = render(<Skeleton className="h-12 w-full" />)

    expect(container1.firstChild).toHaveClass('h-4', 'w-4')
    expect(container2.firstChild).toHaveClass('h-8', 'w-20')
    expect(container3.firstChild).toHaveClass('h-12', 'w-full')
  })

  test('should work for text skeletons', () => {
    const { container } = render(
      <div className="space-y-2">
        <Skeleton className="h-4 w-[250px]" />
        <Skeleton className="h-4 w-[200px]" />
        <Skeleton className="h-4 w-[150px]" />
      </div>
    )

    const skeletons = container.querySelectorAll('.animate-pulse')
    expect(skeletons).toHaveLength(3)
    expect(skeletons[0]).toHaveClass('h-4', 'w-[250px]')
    expect(skeletons[1]).toHaveClass('h-4', 'w-[200px]')
    expect(skeletons[2]).toHaveClass('h-4', 'w-[150px]')
  })

  test('should work for card skeletons', () => {
    const { container } = render(
      <div className="flex items-center space-x-4">
        <Skeleton className="h-12 w-12 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-[250px]" />
          <Skeleton className="h-4 w-[200px]" />
        </div>
      </div>
    )

    const skeletons = container.querySelectorAll('.animate-pulse')
    expect(skeletons).toHaveLength(3)
    expect(skeletons[0]).toHaveClass('h-12', 'w-12', 'rounded-full')
  })
})