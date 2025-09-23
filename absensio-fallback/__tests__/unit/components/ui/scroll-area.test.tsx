import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'

// Mock Radix UI ScrollArea
jest.mock('@radix-ui/react-scroll-area', () => ({
  Root: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <div ref={ref} data-testid="scroll-area-root" {...props}>{children}</div>
  )),
  Viewport: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <div ref={ref} data-testid="scroll-area-viewport" {...props}>{children}</div>
  )),
  Scrollbar: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <div ref={ref} data-testid="scroll-area-scrollbar" {...props}>{children}</div>
  )),
  Thumb: React.forwardRef(({ ...props }: any, ref: any) => (
    <div ref={ref} data-testid="scroll-area-thumb" {...props} />
  )),
  Corner: ({ ...props }: any) => <div data-testid="scroll-area-corner" {...props} />
}))

describe('ScrollArea Components', () => {
  describe('ScrollArea', () => {
    test('should render scroll area with default styles', () => {
      render(
        <ScrollArea>
          <div>Scrollable content</div>
        </ScrollArea>
      )

      const root = screen.getByTestId('scroll-area-root')
      const viewport = screen.getByTestId('scroll-area-viewport')

      expect(root).toBeInTheDocument()
      expect(root).toHaveClass('relative', 'overflow-hidden')

      expect(viewport).toBeInTheDocument()
      expect(viewport).toHaveClass('h-full', 'w-full', 'rounded-[inherit]')

      expect(screen.getByText('Scrollable content')).toBeInTheDocument()
    })

    test('should apply custom className to root', () => {
      render(
        <ScrollArea className="custom-scroll-area">
          <div>Content</div>
        </ScrollArea>
      )

      const root = screen.getByTestId('scroll-area-root')
      expect(root).toHaveClass('custom-scroll-area')
      expect(root).toHaveClass('relative', 'overflow-hidden') // Should keep base classes
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<React.ElementRef<typeof ScrollArea>>()
      render(
        <ScrollArea ref={ref}>
          <div>Content</div>
        </ScrollArea>
      )

      expect(ref.current).toBeDefined()
      expect(ref.current).toHaveAttribute('data-testid', 'scroll-area-root')
    })

    test('should pass additional props to root', () => {
      render(
        <ScrollArea data-custom="test" role="region" aria-label="Scrollable region">
          <div>Content</div>
        </ScrollArea>
      )

      const root = screen.getByTestId('scroll-area-root')
      expect(root).toHaveAttribute('data-custom', 'test')
      expect(root).toHaveAttribute('role', 'region')
      expect(root).toHaveAttribute('aria-label', 'Scrollable region')
    })

    test('should render with different content types', () => {
      render(
        <ScrollArea>
          <ul>
            <li>Item 1</li>
            <li>Item 2</li>
            <li>Item 3</li>
          </ul>
        </ScrollArea>
      )

      expect(screen.getByRole('list')).toBeInTheDocument()
      expect(screen.getAllByRole('listitem')).toHaveLength(3)
    })

    test('should handle empty content', () => {
      render(<ScrollArea />)

      const root = screen.getByTestId('scroll-area-root')
      const viewport = screen.getByTestId('scroll-area-viewport')

      expect(root).toBeInTheDocument()
      expect(viewport).toBeInTheDocument()
    })

    test('should handle string content', () => {
      render(
        <ScrollArea>
          Simple text content
        </ScrollArea>
      )

      expect(screen.getByText('Simple text content')).toBeInTheDocument()
    })

    test('should handle complex nested content', () => {
      render(
        <ScrollArea>
          <div className="space-y-4">
            <section>
              <h2>Section 1</h2>
              <p>Content for section 1</p>
            </section>
            <section>
              <h2>Section 2</h2>
              <p>Content for section 2</p>
            </section>
          </div>
        </ScrollArea>
      )

      expect(screen.getByText('Section 1')).toBeInTheDocument()
      expect(screen.getByText('Section 2')).toBeInTheDocument()
      expect(screen.getByText('Content for section 1')).toBeInTheDocument()
      expect(screen.getByText('Content for section 2')).toBeInTheDocument()
    })
  })

  describe('ScrollBar', () => {
    test('should render vertical scrollbar by default', () => {
      render(<ScrollBar />)

      const scrollbar = screen.getByTestId('scroll-area-scrollbar')
      const thumb = screen.getByTestId('scroll-area-thumb')

      expect(scrollbar).toBeInTheDocument()
      expect(scrollbar).toHaveClass(
        'flex',
        'touch-none',
        'select-none',
        'transition-colors',
        'h-full',
        'w-2.5',
        'border-l',
        'border-l-transparent',
        'p-[1px]'
      )
      expect(scrollbar).toHaveAttribute('orientation', 'vertical')

      expect(thumb).toBeInTheDocument()
      expect(thumb).toHaveClass(
        'relative',
        'flex-1',
        'rounded-full',
        'bg-border'
      )
    })

    test('should render horizontal scrollbar', () => {
      render(<ScrollBar orientation="horizontal" />)

      const scrollbar = screen.getByTestId('scroll-area-scrollbar')
      expect(scrollbar).toHaveClass(
        'flex',
        'touch-none',
        'select-none',
        'transition-colors',
        'h-2.5',
        'flex-col',
        'border-t',
        'border-t-transparent',
        'p-[1px]'
      )
      expect(scrollbar).toHaveAttribute('orientation', 'horizontal')
    })

    test('should apply custom className to scrollbar', () => {
      render(<ScrollBar className="custom-scrollbar" />)

      const scrollbar = screen.getByTestId('scroll-area-scrollbar')
      expect(scrollbar).toHaveClass('custom-scrollbar')
      expect(scrollbar).toHaveClass('flex', 'touch-none') // Should keep base classes
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<React.ElementRef<typeof ScrollBar>>()
      render(<ScrollBar ref={ref} />)

      expect(ref.current).toBeDefined()
      expect(ref.current).toHaveAttribute('data-testid', 'scroll-area-scrollbar')
    })

    test('should handle different orientations', () => {
      const orientations = ['vertical', 'horizontal'] as const

      orientations.forEach((orientation) => {
        const { unmount } = render(<ScrollBar orientation={orientation} />)

        const scrollbar = screen.getByTestId('scroll-area-scrollbar')
        expect(scrollbar).toHaveAttribute('orientation', orientation)

        if (orientation === 'vertical') {
          expect(scrollbar).toHaveClass('h-full', 'w-2.5', 'border-l')
        } else {
          expect(scrollbar).toHaveClass('h-2.5', 'flex-col', 'border-t')
        }

        unmount()
      })
    })

    test('should pass additional props to scrollbar', () => {
      render(
        <ScrollBar
          data-custom="scrollbar"
          aria-label="Custom scrollbar"
          style={{ opacity: 0.8 }}
        />
      )

      const scrollbar = screen.getByTestId('scroll-area-scrollbar')
      expect(scrollbar).toHaveAttribute('data-custom', 'scrollbar')
      expect(scrollbar).toHaveAttribute('aria-label', 'Custom scrollbar')
      expect(scrollbar).toHaveStyle('opacity: 0.8')
    })
  })

  describe('ScrollArea with ScrollBar', () => {
    test('should render scroll area with custom scrollbars', () => {
      render(
        <ScrollArea className="h-[200px] w-[350px] rounded-md border">
          <div className="p-4">
            {Array.from({ length: 50 }).map((_, i) => (
              <div key={i} className="text-sm">
                Item {i + 1}: This is some scrollable content
              </div>
            ))}
          </div>
          <ScrollBar orientation="vertical" />
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      )

      expect(screen.getByTestId('scroll-area-root')).toBeInTheDocument()
      expect(screen.getByTestId('scroll-area-viewport')).toBeInTheDocument()

      const scrollbars = screen.getAllByTestId('scroll-area-scrollbar')
      expect(scrollbars).toHaveLength(2)

      // Check vertical scrollbar
      const verticalScrollbar = scrollbars.find(s => s.getAttribute('orientation') === 'vertical')
      expect(verticalScrollbar).toBeDefined()
      expect(verticalScrollbar).toHaveClass('h-full', 'w-2.5')

      // Check horizontal scrollbar
      const horizontalScrollbar = scrollbars.find(s => s.getAttribute('orientation') === 'horizontal')
      expect(horizontalScrollbar).toBeDefined()
      expect(horizontalScrollbar).toHaveClass('h-2.5', 'flex-col')

      // Verify content is present
      expect(screen.getByText('Item 1: This is some scrollable content')).toBeInTheDocument()
      expect(screen.getByText('Item 50: This is some scrollable content')).toBeInTheDocument()
    })

    test('should render scroll area without explicit scrollbars', () => {
      render(
        <ScrollArea>
          <div>
            {Array.from({ length: 10 }).map((_, i) => (
              <p key={i}>Paragraph {i + 1}</p>
            ))}
          </div>
        </ScrollArea>
      )

      expect(screen.getByTestId('scroll-area-root')).toBeInTheDocument()
      expect(screen.getByTestId('scroll-area-viewport')).toBeInTheDocument()
      expect(screen.queryByTestId('scroll-area-scrollbar')).not.toBeInTheDocument()
    })

    test('should handle scroll area with fixed dimensions', () => {
      render(
        <ScrollArea className="h-32 w-48">
          <div className="w-64">
            Wide content that should scroll horizontally
          </div>
        </ScrollArea>
      )

      const root = screen.getByTestId('scroll-area-root')
      expect(root).toHaveClass('h-32', 'w-48')
    })

    test('should support nested content with scroll area', () => {
      render(
        <ScrollArea>
          <div className="space-y-2">
            <details>
              <summary>Expandable Section</summary>
              <div>Hidden content here</div>
            </details>
            <div>
              <button>Interactive Button</button>
            </div>
            <form>
              <input type="text" placeholder="Form input" />
            </form>
          </div>
        </ScrollArea>
      )

      expect(screen.getByText('Expandable Section')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Interactive Button' })).toBeInTheDocument()
      expect(screen.getByPlaceholderText('Form input')).toBeInTheDocument()
    })

    test('should work with different content layouts', () => {
      render(
        <ScrollArea>
          <div className="grid grid-cols-2 gap-4">
            <div>Column 1</div>
            <div>Column 2</div>
          </div>
          <div className="flex space-x-4 mt-4">
            <div>Flex Item 1</div>
            <div>Flex Item 2</div>
          </div>
        </ScrollArea>
      )

      expect(screen.getByText('Column 1')).toBeInTheDocument()
      expect(screen.getByText('Column 2')).toBeInTheDocument()
      expect(screen.getByText('Flex Item 1')).toBeInTheDocument()
      expect(screen.getByText('Flex Item 2')).toBeInTheDocument()
    })
  })

  describe('Accessibility', () => {
    test('should support ARIA attributes', () => {
      render(
        <ScrollArea
          role="region"
          aria-label="Scrollable content area"
          aria-describedby="scroll-description"
        >
          <div id="scroll-description">This area contains scrollable content</div>
          <div>More content...</div>
        </ScrollArea>
      )

      const root = screen.getByTestId('scroll-area-root')
      expect(root).toHaveAttribute('role', 'region')
      expect(root).toHaveAttribute('aria-label', 'Scrollable content area')
      expect(root).toHaveAttribute('aria-describedby', 'scroll-description')
    })

    test('should support keyboard navigation through content', () => {
      render(
        <ScrollArea>
          <div>
            <button>First button</button>
            <button>Second button</button>
            <a href="#test">Link</a>
            <input type="text" />
          </div>
        </ScrollArea>
      )

      // All interactive elements should be focusable
      expect(screen.getByRole('button', { name: 'First button' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Second button' })).toBeInTheDocument()
      expect(screen.getByRole('link')).toBeInTheDocument()
      expect(screen.getByRole('textbox')).toBeInTheDocument()
    })

    test('should handle focus management within scroll area', () => {
      render(
        <ScrollArea tabIndex={0} role="region" aria-label="Focusable scroll area">
          <div>Focusable scroll content</div>
        </ScrollArea>
      )

      const root = screen.getByTestId('scroll-area-root')
      expect(root).toHaveAttribute('tabIndex', '0')
      expect(root).toHaveAttribute('role', 'region')
    })
  })

  describe('Edge Cases', () => {
    test('should handle very long content', () => {
      const longText = 'A'.repeat(10000)

      render(
        <ScrollArea>
          <div>{longText}</div>
        </ScrollArea>
      )

      expect(screen.getByText(longText)).toBeInTheDocument()
    })

    test('should handle content updates', () => {
      const { rerender } = render(
        <ScrollArea>
          <div>Initial content</div>
        </ScrollArea>
      )

      expect(screen.getByText('Initial content')).toBeInTheDocument()

      rerender(
        <ScrollArea>
          <div>Updated content</div>
        </ScrollArea>
      )

      expect(screen.getByText('Updated content')).toBeInTheDocument()
      expect(screen.queryByText('Initial content')).not.toBeInTheDocument()
    })

    test('should handle multiple scroll areas on same page', () => {
      render(
        <div>
          <ScrollArea>
            <div>First scroll area content</div>
          </ScrollArea>
          <ScrollArea>
            <div>Second scroll area content</div>
          </ScrollArea>
        </div>
      )

      const roots = screen.getAllByTestId('scroll-area-root')
      expect(roots).toHaveLength(2)

      expect(screen.getByText('First scroll area content')).toBeInTheDocument()
      expect(screen.getByText('Second scroll area content')).toBeInTheDocument()
    })
  })
})