import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { Separator } from '@/components/ui/separator'

// Mock Radix UI Separator
jest.mock('@radix-ui/react-separator', () => ({
  Root: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <div ref={ref} data-testid="separator-root" {...props}>
      {children}
    </div>
  ))
}))

describe('Separator', () => {
  test('should render with default horizontal orientation', () => {
    render(<Separator />)

    const separator = screen.getByTestId('separator-root')
    expect(separator).toBeInTheDocument()
    expect(separator).toHaveClass(
      'shrink-0',
      'bg-border',
      'h-[1px]',
      'w-full'
    )
    expect(separator).toHaveAttribute('orientation', 'horizontal')
    expect(separator).toHaveAttribute('decorative', 'true')
  })

  test('should render with vertical orientation', () => {
    render(<Separator orientation="vertical" />)

    const separator = screen.getByTestId('separator-root')
    expect(separator).toBeInTheDocument()
    expect(separator).toHaveClass(
      'shrink-0',
      'bg-border',
      'h-full',
      'w-[1px]'
    )
    expect(separator).toHaveAttribute('orientation', 'vertical')
  })

  test('should apply custom className', () => {
    render(<Separator className="custom-separator" />)

    const separator = screen.getByTestId('separator-root')
    expect(separator).toHaveClass('custom-separator')
    expect(separator).toHaveClass('shrink-0', 'bg-border') // Should still have base classes
  })

  test('should handle decorative prop', () => {
    render(<Separator decorative={false} />)

    const separator = screen.getByTestId('separator-root')
    expect(separator).toHaveAttribute('decorative', 'false')
  })

  test('should handle explicit decorative true', () => {
    render(<Separator decorative={true} />)

    const separator = screen.getByTestId('separator-root')
    expect(separator).toHaveAttribute('decorative', 'true')
  })

  test('should forward ref correctly', () => {
    const ref = React.createRef<React.ElementRef<typeof Separator>>()
    render(<Separator ref={ref} />)

    expect(ref.current).toBeDefined()
    expect(ref.current).toHaveAttribute('data-testid', 'separator-root')
  })

  test('should pass through additional props', () => {
    render(
      <Separator
        data-custom="test-value"
        role="separator"
        aria-label="Content separator"
      />
    )

    const separator = screen.getByTestId('separator-root')
    expect(separator).toHaveAttribute('data-custom', 'test-value')
    expect(separator).toHaveAttribute('role', 'separator')
    expect(separator).toHaveAttribute('aria-label', 'Content separator')
  })

  test('should handle style prop', () => {
    render(<Separator style={{ backgroundColor: 'red', height: '2px' }} />)

    const separator = screen.getByTestId('separator-root')
    expect(separator).toHaveStyle('background-color: red')
    expect(separator).toHaveStyle('height: 2px')
  })

  test('should combine custom className with orientation classes', () => {
    render(<Separator orientation="vertical" className="my-custom-class border-red-500" />)

    const separator = screen.getByTestId('separator-root')
    expect(separator).toHaveClass(
      'my-custom-class',
      'border-red-500',
      'shrink-0',
      'bg-border',
      'h-full',
      'w-[1px]'
    )
  })

  test('should handle both orientations with custom classes', () => {
    const { rerender } = render(<Separator orientation="horizontal" className="custom" />)

    let separator = screen.getByTestId('separator-root')
    expect(separator).toHaveClass('custom', 'h-[1px]', 'w-full')
    expect(separator).not.toHaveClass('h-full', 'w-[1px]')

    rerender(<Separator orientation="vertical" className="custom" />)

    separator = screen.getByTestId('separator-root')
    expect(separator).toHaveClass('custom', 'h-full', 'w-[1px]')
    expect(separator).not.toHaveClass('h-[1px]', 'w-full')
  })

  test('should maintain accessibility attributes', () => {
    render(<Separator aria-orientation="horizontal" />)

    const separator = screen.getByTestId('separator-root')
    expect(separator).toHaveAttribute('aria-orientation', 'horizontal')
    expect(separator).toHaveAttribute('decorative', 'true')
  })

  test('should handle edge case with undefined orientation', () => {
    render(<Separator orientation={undefined} />)

    const separator = screen.getByTestId('separator-root')
    // Should default to horizontal behavior
    expect(separator).toHaveClass('h-[1px]', 'w-full')
  })

  test('should work in different container contexts', () => {
    render(
      <div style={{ display: 'flex', flexDirection: 'column', height: '200px' }}>
        <div>Content above</div>
        <Separator />
        <div>Content below</div>
      </div>
    )

    const separator = screen.getByTestId('separator-root')
    expect(separator).toBeInTheDocument()
    expect(separator).toHaveClass('w-full', 'h-[1px]')
  })

  test('should work with vertical layout', () => {
    render(
      <div style={{ display: 'flex', flexDirection: 'row', width: '200px' }}>
        <div>Left content</div>
        <Separator orientation="vertical" />
        <div>Right content</div>
      </div>
    )

    const separator = screen.getByTestId('separator-root')
    expect(separator).toBeInTheDocument()
    expect(separator).toHaveClass('h-full', 'w-[1px]')
  })
})