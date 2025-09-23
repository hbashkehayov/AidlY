import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import {
  NavigationMenu,
  NavigationMenuList,
  NavigationMenuItem,
  NavigationMenuContent,
  NavigationMenuTrigger,
  NavigationMenuLink,
  NavigationMenuIndicator,
  NavigationMenuViewport,
  navigationMenuTriggerStyle
} from '@/components/ui/navigation-menu'

// Mock Radix UI Navigation Menu
jest.mock('@radix-ui/react-navigation-menu', () => ({
  Root: ({ children, ...props }: any) => <nav data-testid="nav-root" {...props}>{children}</nav>,
  List: ({ children, ...props }: any) => <ul data-testid="nav-list" {...props}>{children}</ul>,
  Item: ({ children, ...props }: any) => <li data-testid="nav-item" {...props}>{children}</li>,
  Content: ({ children, ...props }: any) => <div data-testid="nav-content" {...props}>{children}</div>,
  Trigger: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <button ref={ref} data-testid="nav-trigger" {...props}>{children}</button>
  )),
  Link: React.forwardRef(({ children, ...props }: any, ref: any) => (
    <a ref={ref} data-testid="nav-link" {...props}>{children}</a>
  )),
  Indicator: ({ ...props }: any) => <div data-testid="nav-indicator" {...props} />,
  Viewport: ({ ...props }: any) => <div data-testid="nav-viewport" {...props} />
}))

// Mock lucide-react
jest.mock('lucide-react', () => ({
  ChevronDown: () => <span data-testid="chevron-down">ChevronDown</span>
}))

describe('NavigationMenu Components', () => {
  describe('NavigationMenu', () => {
    test('should render navigation menu with default classes', () => {
      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuTrigger>Menu Item</NavigationMenuTrigger>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const nav = screen.getByTestId('nav-root')
      expect(nav).toBeInTheDocument()
      expect(nav).toHaveClass('relative', 'z-10', 'flex', 'max-w-max', 'flex-1', 'items-center', 'justify-center')
    })

    test('should apply custom className', () => {
      render(
        <NavigationMenu className="custom-nav">
          <NavigationMenuList>
            <NavigationMenuItem>Test</NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const nav = screen.getByTestId('nav-root')
      expect(nav).toHaveClass('custom-nav')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<React.ElementRef<typeof NavigationMenu>>()
      render(
        <NavigationMenu ref={ref}>
          <NavigationMenuList>
            <NavigationMenuItem>Test</NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      expect(ref.current).toBeDefined()
      expect(ref.current).toHaveAttribute('data-testid', 'nav-root')
    })
  })

  describe('NavigationMenuList', () => {
    test('should render list with default classes', () => {
      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem>Item 1</NavigationMenuItem>
            <NavigationMenuItem>Item 2</NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const list = screen.getByTestId('nav-list')
      expect(list).toBeInTheDocument()
      expect(list).toHaveClass(
        'group',
        'flex',
        'flex-1',
        'list-none',
        'items-center',
        'justify-center',
        'space-x-1'
      )
    })

    test('should apply custom className to list', () => {
      render(
        <NavigationMenu>
          <NavigationMenuList className="custom-list">
            <NavigationMenuItem>Item</NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const list = screen.getByTestId('nav-list')
      expect(list).toHaveClass('custom-list')
    })
  })

  describe('NavigationMenuItem', () => {
    test('should render menu item', () => {
      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuTrigger>Menu Item</NavigationMenuTrigger>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const item = screen.getByTestId('nav-item')
      expect(item).toBeInTheDocument()
      expect(screen.getByText('Menu Item')).toBeInTheDocument()
    })

    test('should pass props to item', () => {
      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem data-custom="test">
              Test Item
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const item = screen.getByTestId('nav-item')
      expect(item).toHaveAttribute('data-custom', 'test')
    })
  })

  describe('NavigationMenuTrigger', () => {
    test('should render trigger with default styles', () => {
      render(
        <NavigationMenuTrigger>
          Products
        </NavigationMenuTrigger>
      )

      const trigger = screen.getByTestId('nav-trigger')
      expect(trigger).toBeInTheDocument()
      expect(trigger).toHaveClass(
        'group',
        'inline-flex',
        'h-10',
        'w-max',
        'items-center',
        'justify-center',
        'rounded-md',
        'bg-background',
        'px-4',
        'py-2',
        'text-sm',
        'font-medium'
      )
      expect(screen.getByText('Products')).toBeInTheDocument()
    })

    test('should include chevron icon', () => {
      render(
        <NavigationMenuTrigger>
          Products
        </NavigationMenuTrigger>
      )

      expect(screen.getByTestId('chevron-down')).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      render(
        <NavigationMenuTrigger className="custom-trigger">
          Services
        </NavigationMenuTrigger>
      )

      const trigger = screen.getByTestId('nav-trigger')
      expect(trigger).toHaveClass('custom-trigger')
    })

    test('should handle disabled state', () => {
      render(
        <NavigationMenuTrigger disabled>
          Disabled Menu
        </NavigationMenuTrigger>
      )

      const trigger = screen.getByTestId('nav-trigger')
      expect(trigger).toBeDisabled()
      expect(trigger).toHaveClass('disabled:pointer-events-none', 'disabled:opacity-50')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<HTMLButtonElement>()
      render(
        <NavigationMenuTrigger ref={ref}>
          Test
        </NavigationMenuTrigger>
      )

      expect(ref.current).toBeDefined()
      expect(ref.current?.tagName).toBe('BUTTON')
    })
  })

  describe('NavigationMenuContent', () => {
    test('should render content with default styles', () => {
      render(
        <NavigationMenuContent>
          <div>Content here</div>
        </NavigationMenuContent>
      )

      const content = screen.getByTestId('nav-content')
      expect(content).toBeInTheDocument()
      expect(content).toHaveClass(
        'left-0',
        'top-0',
        'w-full',
        'data-[motion^=from-]:animate-in',
        'data-[motion^=to-]:animate-out',
        'data-[motion^=from-]:fade-in',
        'data-[motion^=to-]:fade-out'
      )
      expect(screen.getByText('Content here')).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      render(
        <NavigationMenuContent className="custom-content">
          Content
        </NavigationMenuContent>
      )

      const content = screen.getByTestId('nav-content')
      expect(content).toHaveClass('custom-content')
    })
  })

  describe('NavigationMenuLink', () => {
    test('should render link with default styles', () => {
      render(
        <NavigationMenuLink href="/test">
          Test Link
        </NavigationMenuLink>
      )

      const link = screen.getByTestId('nav-link')
      expect(link).toBeInTheDocument()
      expect(link).toHaveClass(
        'block',
        'select-none',
        'space-y-1',
        'rounded-md',
        'p-3',
        'leading-none',
        'no-underline',
        'outline-none'
      )
      expect(link).toHaveAttribute('href', '/test')
      expect(screen.getByText('Test Link')).toBeInTheDocument()
    })

    test('should handle active state', () => {
      render(
        <NavigationMenuLink active>
          Active Link
        </NavigationMenuLink>
      )

      const link = screen.getByTestId('nav-link')
      expect(link).toHaveAttribute('active', 'true')
    })

    test('should apply custom className', () => {
      render(
        <NavigationMenuLink className="custom-link">
          Custom Link
        </NavigationMenuLink>
      )

      const link = screen.getByTestId('nav-link')
      expect(link).toHaveClass('custom-link')
    })

    test('should forward ref correctly', () => {
      const ref = React.createRef<HTMLAnchorElement>()
      render(
        <NavigationMenuLink ref={ref}>
          Test
        </NavigationMenuLink>
      )

      expect(ref.current).toBeDefined()
      expect(ref.current?.tagName).toBe('A')
    })
  })

  describe('NavigationMenuIndicator', () => {
    test('should render indicator with default styles', () => {
      render(<NavigationMenuIndicator />)

      const indicator = screen.getByTestId('nav-indicator')
      expect(indicator).toBeInTheDocument()
      expect(indicator).toHaveClass(
        'top-full',
        'z-[1]',
        'flex',
        'h-1.5',
        'items-end',
        'justify-center',
        'overflow-hidden'
      )
    })

    test('should apply custom className', () => {
      render(<NavigationMenuIndicator className="custom-indicator" />)

      const indicator = screen.getByTestId('nav-indicator')
      expect(indicator).toHaveClass('custom-indicator')
    })
  })

  describe('NavigationMenuViewport', () => {
    test('should render viewport with default styles', () => {
      render(<NavigationMenuViewport />)

      const viewport = screen.getByTestId('nav-viewport')
      expect(viewport).toBeInTheDocument()
      expect(viewport).toHaveClass(
        'origin-top-center',
        'relative',
        'mt-1.5',
        'h-[var(--radix-navigation-menu-viewport-height)]',
        'w-full',
        'overflow-hidden',
        'rounded-md',
        'border',
        'bg-popover',
        'text-popover-foreground',
        'shadow-lg'
      )
    })

    test('should apply custom className', () => {
      render(<NavigationMenuViewport className="custom-viewport" />)

      const viewport = screen.getByTestId('nav-viewport')
      expect(viewport).toHaveClass('custom-viewport')
    })
  })

  describe('navigationMenuTriggerStyle', () => {
    test('should return trigger style classes', () => {
      const styles = navigationMenuTriggerStyle()
      expect(typeof styles).toBe('string')
      expect(styles).toContain('group')
      expect(styles).toContain('inline-flex')
      expect(styles).toContain('h-10')
    })

    test('should merge custom classes with trigger styles', () => {
      const customClasses = 'custom-class another-class'
      const styles = navigationMenuTriggerStyle({ className: customClasses })
      expect(styles).toContain('custom-class')
      expect(styles).toContain('another-class')
      expect(styles).toContain('group')
    })

    test('should handle undefined className', () => {
      const styles = navigationMenuTriggerStyle({ className: undefined })
      expect(typeof styles).toBe('string')
      expect(styles).toContain('group')
    })
  })

  describe('Complex Navigation Structure', () => {
    test('should render complete navigation menu', () => {
      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuTrigger>Products</NavigationMenuTrigger>
              <NavigationMenuContent>
                <div className="grid gap-3 p-6 md:w-[400px] lg:w-[500px]">
                  <NavigationMenuLink href="/product1">
                    Product 1
                  </NavigationMenuLink>
                  <NavigationMenuLink href="/product2">
                    Product 2
                  </NavigationMenuLink>
                </div>
              </NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuLink href="/about">
                About
              </NavigationMenuLink>
            </NavigationMenuItem>
          </NavigationMenuList>
          <NavigationMenuIndicator />
          <NavigationMenuViewport />
        </NavigationMenu>
      )

      expect(screen.getByTestId('nav-root')).toBeInTheDocument()
      expect(screen.getByTestId('nav-list')).toBeInTheDocument()
      expect(screen.getAllByTestId('nav-item')).toHaveLength(2)
      expect(screen.getByTestId('nav-trigger')).toBeInTheDocument()
      expect(screen.getByTestId('nav-content')).toBeInTheDocument()
      expect(screen.getAllByTestId('nav-link')).toHaveLength(3)
      expect(screen.getByTestId('nav-indicator')).toBeInTheDocument()
      expect(screen.getByTestId('nav-viewport')).toBeInTheDocument()

      expect(screen.getByText('Products')).toBeInTheDocument()
      expect(screen.getByText('About')).toBeInTheDocument()
      expect(screen.getByText('Product 1')).toBeInTheDocument()
      expect(screen.getByText('Product 2')).toBeInTheDocument()
    })

    test('should handle user interactions', async () => {
      const user = userEvent.setup()
      const handleClick = jest.fn()

      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuTrigger onClick={handleClick}>
                Products
              </NavigationMenuTrigger>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const trigger = screen.getByTestId('nav-trigger')
      await user.click(trigger)

      expect(handleClick).toHaveBeenCalled()
    })

    test('should handle keyboard navigation', async () => {
      const user = userEvent.setup()

      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuTrigger>Products</NavigationMenuTrigger>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuLink href="/about">About</NavigationMenuLink>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const trigger = screen.getByTestId('nav-trigger')
      trigger.focus()

      expect(trigger).toHaveFocus()

      await user.keyboard('{Tab}')

      const link = screen.getByTestId('nav-link')
      expect(link).toHaveFocus()
    })

    test('should support custom props on all components', () => {
      render(
        <NavigationMenu data-nav="custom">
          <NavigationMenuList data-list="custom">
            <NavigationMenuItem data-item="custom">
              <NavigationMenuTrigger data-trigger="custom">
                Products
              </NavigationMenuTrigger>
              <NavigationMenuContent data-content="custom">
                <NavigationMenuLink data-link="custom" href="/test">
                  Link
                </NavigationMenuLink>
              </NavigationMenuContent>
            </NavigationMenuItem>
          </NavigationMenuList>
          <NavigationMenuIndicator data-indicator="custom" />
          <NavigationMenuViewport data-viewport="custom" />
        </NavigationMenu>
      )

      expect(screen.getByTestId('nav-root')).toHaveAttribute('data-nav', 'custom')
      expect(screen.getByTestId('nav-list')).toHaveAttribute('data-list', 'custom')
      expect(screen.getByTestId('nav-item')).toHaveAttribute('data-item', 'custom')
      expect(screen.getByTestId('nav-trigger')).toHaveAttribute('data-trigger', 'custom')
      expect(screen.getByTestId('nav-content')).toHaveAttribute('data-content', 'custom')
      expect(screen.getByTestId('nav-link')).toHaveAttribute('data-link', 'custom')
      expect(screen.getByTestId('nav-indicator')).toHaveAttribute('data-indicator', 'custom')
      expect(screen.getByTestId('nav-viewport')).toHaveAttribute('data-viewport', 'custom')
    })
  })

  describe('Accessibility', () => {
    test('should have proper ARIA attributes', () => {
      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuTrigger aria-expanded="false">
                Products
              </NavigationMenuTrigger>
              <NavigationMenuContent>
                Content
              </NavigationMenuContent>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const trigger = screen.getByTestId('nav-trigger')
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
    })

    test('should support keyboard navigation patterns', async () => {
      const user = userEvent.setup()

      render(
        <NavigationMenu>
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuTrigger>Products</NavigationMenuTrigger>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      )

      const trigger = screen.getByTestId('nav-trigger')

      await user.keyboard('{Tab}')
      expect(trigger).toHaveFocus()

      await user.keyboard('{Enter}')
      // This would typically open the menu content
    })
  })
})