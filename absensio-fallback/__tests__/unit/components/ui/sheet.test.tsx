import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription
} from '@/components/ui/sheet'

// Mock Radix UI Dialog
jest.mock('@radix-ui/react-dialog', () => ({
  Root: ({ children, ...props }: any) => <div data-testid="sheet-root" {...props}>{children}</div>,
  Portal: ({ children, ...props }: any) => <div data-testid="sheet-portal" {...props}>{children}</div>,
  Overlay: React.forwardRef(({ ...props }: any, ref: any) => (
    <div ref={ref} data-testid="sheet-overlay" {...props} />
  )),
  Trigger: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <button ref={ref} data-testid="sheet-trigger" {...props}>{children}</button>
  )),
  Close: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <button ref={ref} data-testid="sheet-close" {...props}>{children}</button>
  )),
  Content: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <div ref={ref} data-testid="sheet-content" {...props}>{children}</div>
  )),
  Title: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <h2 ref={ref} data-testid="sheet-title" {...props}>{children}</h2>
  )),
  Description: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <p ref={ref} data-testid="sheet-description" {...props}>{children}</p>
  ))
}))

// Mock lucide-react
jest.mock('lucide-react', () => ({
  X: () => <span data-testid="x-icon">×</span>
}))

describe('Sheet Components', () => {
  describe('Sheet', () => {
    test('should render sheet root', () => {
      render(
        <Sheet>
          <SheetTrigger>Open Sheet</SheetTrigger>
          <SheetContent>Content</SheetContent>
        </Sheet>
      )

      expect(screen.getByTestId('sheet-root')).toBeInTheDocument()
      expect(screen.getByTestId('sheet-trigger')).toBeInTheDocument()
      expect(screen.getByTestId('sheet-content')).toBeInTheDocument()
    })

    test('should pass props to root', () => {
      render(
        <Sheet modal={false} defaultOpen={true}>
          <SheetTrigger>Trigger</SheetTrigger>
        </Sheet>
      )

      const root = screen.getByTestId('sheet-root')
      expect(root).toHaveAttribute('modal', 'false')
      expect(root).toHaveAttribute('defaultOpen', 'true')
    })
  })

  describe('SheetTrigger', () => {
    test('should render trigger button', () => {
      render(
        <Sheet>
          <SheetTrigger>Open Settings</SheetTrigger>
        </Sheet>
      )

      const trigger = screen.getByTestId('sheet-trigger')
      expect(trigger).toBeInTheDocument()
      expect(screen.getByText('Open Settings')).toBeInTheDocument()
    })

    test('should handle custom props', () => {
      render(
        <Sheet>
          <SheetTrigger asChild data-custom="trigger">
            <button>Custom Trigger</button>
          </SheetTrigger>
        </Sheet>
      )

      const trigger = screen.getByTestId('sheet-trigger')
      expect(trigger).toHaveAttribute('asChild', 'true')
      expect(trigger).toHaveAttribute('data-custom', 'trigger')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<HTMLButtonElement>()
      render(
        <Sheet>
          <SheetTrigger ref={ref}>Trigger</SheetTrigger>
        </Sheet>
      )

      expect(ref.current).toBeDefined()
      expect(ref.current?.tagName).toBe('BUTTON')
    })
  })

  describe('SheetClose', () => {
    test('should render close button', () => {
      render(
        <Sheet>
          <SheetContent>
            <SheetClose>Close</SheetClose>
          </SheetContent>
        </Sheet>
      )

      const close = screen.getByTestId('sheet-close')
      expect(close).toBeInTheDocument()
      expect(screen.getByText('Close')).toBeInTheDocument()
    })

    test('should handle asChild prop', () => {
      render(
        <Sheet>
          <SheetContent>
            <SheetClose asChild>
              <button>Custom Close</button>
            </SheetClose>
          </SheetContent>
        </Sheet>
      )

      const close = screen.getByTestId('sheet-close')
      expect(close).toHaveAttribute('asChild', 'true')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<HTMLButtonElement>()
      render(
        <Sheet>
          <SheetContent>
            <SheetClose ref={ref}>Close</SheetClose>
          </SheetContent>
        </Sheet>
      )

      expect(ref.current).toBeDefined()
      expect(ref.current?.tagName).toBe('BUTTON')
    })
  })

  describe('SheetPortal', () => {
    test('should render portal', () => {
      render(
        <SheetPortal>
          <div>Portal Content</div>
        </SheetPortal>
      )

      expect(screen.getByTestId('sheet-portal')).toBeInTheDocument()
      expect(screen.getByText('Portal Content')).toBeInTheDocument()
    })

    test('should handle custom container', () => {
      render(
        <SheetPortal container={document.body}>
          <div>Portal Content</div>
        </SheetPortal>
      )

      const portal = screen.getByTestId('sheet-portal')
      expect(portal).toHaveAttribute('container', '[object HTMLBodyElement]')
    })
  })

  describe('SheetOverlay', () => {
    test('should render overlay with default styles', () => {
      render(<SheetOverlay />)

      const overlay = screen.getByTestId('sheet-overlay')
      expect(overlay).toBeInTheDocument()
      expect(overlay).toHaveClass(
        'fixed',
        'inset-0',
        'z-50',
        'bg-black/80',
        'data-[state=open]:animate-in',
        'data-[state=closed]:animate-out',
        'data-[state=closed]:fade-out-0',
        'data-[state=open]:fade-in-0'
      )
    })

    test('should apply custom className', () => {
      render(<SheetOverlay className="custom-overlay" />)

      const overlay = screen.getByTestId('sheet-overlay')
      expect(overlay).toHaveClass('custom-overlay')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<HTMLDivElement>()
      render(<SheetOverlay ref={ref} />)

      expect(ref.current).toBeDefined()
      expect(ref.current?.tagName).toBe('DIV')
    })
  })

  describe('SheetContent', () => {
    test('should render content with default styles (right side)', () => {
      render(
        <SheetContent>
          <div>Sheet Content</div>
        </SheetContent>
      )

      const content = screen.getByTestId('sheet-content')
      expect(content).toBeInTheDocument()
      expect(content).toHaveClass(
        'fixed',
        'z-50',
        'gap-4',
        'bg-background',
        'p-6',
        'shadow-lg',
        'transition',
        'ease-in-out',
        'data-[state=open]:animate-in',
        'data-[state=closed]:animate-out',
        'data-[state=closed]:duration-300',
        'data-[state=open]:duration-500',
        'inset-y-0',
        'right-0',
        'h-full',
        'w-3/4',
        'border-l',
        'data-[state=closed]:slide-out-to-right',
        'data-[state=open]:slide-in-from-right',
        'sm:max-w-sm'
      )
    })

    test('should render left side variant', () => {
      render(
        <SheetContent side="left">
          Content
        </SheetContent>
      )

      const content = screen.getByTestId('sheet-content')
      expect(content).toHaveClass(
        'inset-y-0',
        'left-0',
        'h-full',
        'w-3/4',
        'border-r',
        'data-[state=closed]:slide-out-to-left',
        'data-[state=open]:slide-in-from-left'
      )
    })

    test('should render top side variant', () => {
      render(
        <SheetContent side="top">
          Content
        </SheetContent>
      )

      const content = screen.getByTestId('sheet-content')
      expect(content).toHaveClass(
        'inset-x-0',
        'top-0',
        'border-b',
        'data-[state=closed]:slide-out-to-top',
        'data-[state=open]:slide-in-from-top'
      )
    })

    test('should render bottom side variant', () => {
      render(
        <SheetContent side="bottom">
          Content
        </SheetContent>
      )

      const content = screen.getByTestId('sheet-content')
      expect(content).toHaveClass(
        'inset-x-0',
        'bottom-0',
        'border-t',
        'data-[state=closed]:slide-out-to-bottom',
        'data-[state=open]:slide-in-from-bottom'
      )
    })

    test('should include close button by default', () => {
      render(
        <SheetContent>
          Content
        </SheetContent>
      )

      const closeButton = screen.getByTestId('sheet-close')
      expect(closeButton).toBeInTheDocument()
      expect(closeButton).toHaveClass(
        'absolute',
        'right-4',
        'top-4',
        'rounded-sm',
        'opacity-70',
        'ring-offset-background',
        'transition-opacity',
        'hover:opacity-100',
        'focus:outline-none',
        'focus:ring-2',
        'focus:ring-ring',
        'focus:ring-offset-2',
        'disabled:pointer-events-none'
      )
      expect(screen.getByTestId('x-icon')).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      render(
        <SheetContent className="custom-content">
          Content
        </SheetContent>
      )

      const content = screen.getByTestId('sheet-content')
      expect(content).toHaveClass('custom-content')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<HTMLDivElement>()
      render(
        <SheetContent ref={ref}>
          Content
        </SheetContent>
      )

      expect(ref.current).toBeDefined()
      expect(ref.current?.tagName).toBe('DIV')
    })
  })

  describe('SheetHeader', () => {
    test('should render header with default styles', () => {
      render(
        <SheetHeader>
          <SheetTitle>Title</SheetTitle>
          <SheetDescription>Description</SheetDescription>
        </SheetHeader>
      )

      const header = screen.getByText('Title').parentElement
      expect(header).toHaveClass(
        'flex',
        'flex-col',
        'space-y-2',
        'text-center',
        'sm:text-left'
      )
    })

    test('should apply custom className', () => {
      render(
        <SheetHeader className="custom-header">
          <SheetTitle>Title</SheetTitle>
        </SheetHeader>
      )

      const header = screen.getByText('Title').parentElement
      expect(header).toHaveClass('custom-header')
    })
  })

  describe('SheetFooter', () => {
    test('should render footer with default styles', () => {
      render(
        <SheetFooter>
          <button>Cancel</button>
          <button>Save</button>
        </SheetFooter>
      )

      const footer = screen.getByText('Cancel').parentElement
      expect(footer).toHaveClass(
        'flex',
        'flex-col-reverse',
        'sm:flex-row',
        'sm:justify-end',
        'sm:space-x-2'
      )
    })

    test('should apply custom className', () => {
      render(
        <SheetFooter className="custom-footer">
          <button>Action</button>
        </SheetFooter>
      )

      const footer = screen.getByText('Action').parentElement
      expect(footer).toHaveClass('custom-footer')
    })
  })

  describe('SheetTitle', () => {
    test('should render title with default styles', () => {
      render(<SheetTitle>Sheet Title</SheetTitle>)

      const title = screen.getByTestId('sheet-title')
      expect(title).toBeInTheDocument()
      expect(title).toHaveClass('text-lg', 'font-semibold', 'text-foreground')
      expect(screen.getByText('Sheet Title')).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      render(<SheetTitle className="custom-title">Title</SheetTitle>)

      const title = screen.getByTestId('sheet-title')
      expect(title).toHaveClass('custom-title')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<HTMLHeadingElement>()
      render(<SheetTitle ref={ref}>Title</SheetTitle>)

      expect(ref.current).toBeDefined()
      expect(ref.current?.tagName).toBe('H2')
    })
  })

  describe('SheetDescription', () => {
    test('should render description with default styles', () => {
      render(<SheetDescription>Sheet description text</SheetDescription>)

      const description = screen.getByTestId('sheet-description')
      expect(description).toBeInTheDocument()
      expect(description).toHaveClass('text-sm', 'text-muted-foreground')
      expect(screen.getByText('Sheet description text')).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      render(<SheetDescription className="custom-description">Description</SheetDescription>)

      const description = screen.getByTestId('sheet-description')
      expect(description).toHaveClass('custom-description')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<HTMLParagraphElement>()
      render(<SheetDescription ref={ref}>Description</SheetDescription>)

      expect(ref.current).toBeDefined()
      expect(ref.current?.tagName).toBe('P')
    })
  })

  describe('Complete Sheet Structure', () => {
    test('should render complete sheet with all components', () => {
      render(
        <Sheet>
          <SheetTrigger>Open Sheet</SheetTrigger>
          <SheetPortal>
            <SheetOverlay />
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Sheet Title</SheetTitle>
                <SheetDescription>This is a sheet description</SheetDescription>
              </SheetHeader>

              <div className="grid gap-4 py-4">
                <p>Sheet content goes here</p>
              </div>

              <SheetFooter>
                <SheetClose asChild>
                  <button>Cancel</button>
                </SheetClose>
                <button>Save changes</button>
              </SheetFooter>
            </SheetContent>
          </SheetPortal>
        </Sheet>
      )

      // Verify all components are rendered
      expect(screen.getByTestId('sheet-root')).toBeInTheDocument()
      expect(screen.getByTestId('sheet-trigger')).toBeInTheDocument()
      expect(screen.getByTestId('sheet-portal')).toBeInTheDocument()
      expect(screen.getByTestId('sheet-overlay')).toBeInTheDocument()
      expect(screen.getByTestId('sheet-content')).toBeInTheDocument()
      expect(screen.getByTestId('sheet-title')).toBeInTheDocument()
      expect(screen.getByTestId('sheet-description')).toBeInTheDocument()
      expect(screen.getAllByTestId('sheet-close')).toHaveLength(2) // One auto-added, one custom

      // Verify content
      expect(screen.getByText('Open Sheet')).toBeInTheDocument()
      expect(screen.getByText('Sheet Title')).toBeInTheDocument()
      expect(screen.getByText('This is a sheet description')).toBeInTheDocument()
      expect(screen.getByText('Sheet content goes here')).toBeInTheDocument()
      expect(screen.getByText('Cancel')).toBeInTheDocument()
      expect(screen.getByText('Save changes')).toBeInTheDocument()
    })

    test('should handle user interactions', async () => {
      const user = userEvent.setup()
      const onOpenChange = jest.fn()

      render(
        <Sheet onOpenChange={onOpenChange}>
          <SheetTrigger>Open</SheetTrigger>
          <SheetContent>
            <SheetClose>Close</SheetClose>
          </SheetContent>
        </Sheet>
      )

      const trigger = screen.getByTestId('sheet-trigger')
      await user.click(trigger)

      expect(onOpenChange).toHaveBeenCalled()
    })

    test('should support different side configurations', () => {
      const sides = ['top', 'right', 'bottom', 'left'] as const

      sides.forEach((side) => {
        const { unmount } = render(
          <SheetContent side={side}>
            Content for {side}
          </SheetContent>
        )

        const content = screen.getByTestId('sheet-content')

        if (side === 'top') {
          expect(content).toHaveClass('inset-x-0', 'top-0')
        } else if (side === 'bottom') {
          expect(content).toHaveClass('inset-x-0', 'bottom-0')
        } else if (side === 'left') {
          expect(content).toHaveClass('inset-y-0', 'left-0')
        } else if (side === 'right') {
          expect(content).toHaveClass('inset-y-0', 'right-0')
        }

        unmount()
      })
    })
  })

  describe('Accessibility', () => {
    test('should have proper ARIA attributes', () => {
      render(
        <Sheet>
          <SheetTrigger aria-describedby="sheet-desc">Open</SheetTrigger>
          <SheetContent>
            <SheetTitle>Accessible Title</SheetTitle>
            <SheetDescription id="sheet-desc">Accessible Description</SheetDescription>
          </SheetContent>
        </Sheet>
      )

      const trigger = screen.getByTestId('sheet-trigger')
      expect(trigger).toHaveAttribute('aria-describedby', 'sheet-desc')

      const description = screen.getByTestId('sheet-description')
      expect(description).toHaveAttribute('id', 'sheet-desc')
    })

    test('should support focus management', async () => {
      const user = userEvent.setup()

      render(
        <Sheet>
          <SheetTrigger>Open Sheet</SheetTrigger>
          <SheetContent>
            <SheetTitle>Title</SheetTitle>
            <input type="text" placeholder="Focus me" />
            <SheetClose>Close</SheetClose>
          </SheetContent>
        </Sheet>
      )

      const trigger = screen.getByTestId('sheet-trigger')
      trigger.focus()
      expect(trigger).toHaveFocus()

      await user.keyboard('{Tab}')
      // Focus should move to next focusable element
    })
  })
})