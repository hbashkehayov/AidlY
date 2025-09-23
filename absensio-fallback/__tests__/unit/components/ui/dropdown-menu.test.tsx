import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuGroup,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuRadioGroup
} from '@/components/ui/dropdown-menu'

// Mock Radix UI
jest.mock('@radix-ui/react-dropdown-menu', () => ({
  Root: ({ children, ...props }: any) => <div data-testid="dropdown-root" {...props}>{children}</div>,
  Trigger: ({ children, ...props }: any) => <button data-testid="dropdown-trigger" {...props}>{children}</button>,
  Content: ({ children, ...props }: any) => <div data-testid="dropdown-content" {...props}>{children}</div>,
  Item: ({ children, ...props }: any) => <div data-testid="dropdown-item" {...props}>{children}</div>,
  CheckboxItem: ({ children, ...props }: any) => <div data-testid="dropdown-checkbox-item" {...props}>{children}</div>,
  RadioItem: ({ children, ...props }: any) => <div data-testid="dropdown-radio-item" {...props}>{children}</div>,
  Label: ({ children, ...props }: any) => <div data-testid="dropdown-label" {...props}>{children}</div>,
  Separator: ({ ...props }: any) => <div data-testid="dropdown-separator" {...props} />,
  Group: ({ children, ...props }: any) => <div data-testid="dropdown-group" {...props}>{children}</div>,
  Portal: ({ children, ...props }: any) => <div data-testid="dropdown-portal" {...props}>{children}</div>,
  Sub: ({ children, ...props }: any) => <div data-testid="dropdown-sub" {...props}>{children}</div>,
  SubContent: ({ children, ...props }: any) => <div data-testid="dropdown-sub-content" {...props}>{children}</div>,
  SubTrigger: ({ children, ...props }: any) => <div data-testid="dropdown-sub-trigger" {...props}>{children}</div>,
  RadioGroup: ({ children, ...props }: any) => <div data-testid="dropdown-radio-group" {...props}>{children}</div>,
  ItemIndicator: ({ children, ...props }: any) => <span data-testid="dropdown-item-indicator" {...props}>{children}</span>
}))

describe('DropdownMenu Components', () => {
  describe('DropdownMenu', () => {
    test('should render dropdown menu with trigger and content', () => {
      render(
        <DropdownMenu>
          <DropdownMenuTrigger>Open Menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Item 1</DropdownMenuItem>
            <DropdownMenuItem>Item 2</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      expect(screen.getByTestId('dropdown-root')).toBeInTheDocument()
      expect(screen.getByTestId('dropdown-trigger')).toBeInTheDocument()
      expect(screen.getByTestId('dropdown-content')).toBeInTheDocument()
      expect(screen.getByText('Open Menu')).toBeInTheDocument()
      expect(screen.getByText('Item 1')).toBeInTheDocument()
      expect(screen.getByText('Item 2')).toBeInTheDocument()
    })

    test('should pass props to dropdown root', () => {
      render(
        <DropdownMenu modal={false} defaultOpen={true}>
          <DropdownMenuTrigger>Trigger</DropdownMenuTrigger>
          <DropdownMenuContent>Content</DropdownMenuContent>
        </DropdownMenu>
      )

      const root = screen.getByTestId('dropdown-root')
      expect(root).toHaveAttribute('modal', 'false')
      expect(root).toHaveAttribute('defaultOpen', 'true')
    })
  })

  describe('DropdownMenuTrigger', () => {
    test('should render trigger with correct attributes', () => {
      render(
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button>Custom Trigger</button>
          </DropdownMenuTrigger>
        </DropdownMenu>
      )

      const trigger = screen.getByTestId('dropdown-trigger')
      expect(trigger).toBeInTheDocument()
      expect(trigger).toHaveAttribute('asChild', 'true')
      expect(screen.getByText('Custom Trigger')).toBeInTheDocument()
    })
  })

  describe('DropdownMenuContent', () => {
    test('should render content with default styles', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuItem>Test Item</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const content = screen.getByTestId('dropdown-content')
      expect(content).toBeInTheDocument()
      expect(content).toHaveClass(
        'z-50',
        'min-w-[8rem]',
        'overflow-hidden',
        'rounded-md',
        'border',
        'bg-popover',
        'p-1',
        'text-popover-foreground',
        'shadow-md'
      )
    })

    test('should apply custom className', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent className="custom-class">
            Content
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const content = screen.getByTestId('dropdown-content')
      expect(content).toHaveClass('custom-class')
    })

    test('should set sideOffset and alignOffset', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent sideOffset={8} alignOffset={10}>
            Content
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const content = screen.getByTestId('dropdown-content')
      expect(content).toHaveAttribute('sideOffset', '8')
      expect(content).toHaveAttribute('alignOffset', '10')
    })
  })

  describe('DropdownMenuItem', () => {
    test('should render menu item with default styles', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuItem>Test Item</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const item = screen.getByTestId('dropdown-item')
      expect(item).toBeInTheDocument()
      expect(item).toHaveClass(
        'relative',
        'flex',
        'cursor-default',
        'select-none',
        'items-center',
        'rounded-sm',
        'px-2',
        'py-1.5',
        'text-sm',
        'outline-none'
      )
    })

    test('should handle disabled state', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuItem disabled>Disabled Item</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const item = screen.getByTestId('dropdown-item')
      expect(item).toHaveAttribute('disabled', 'true')
      expect(item).toHaveClass('pointer-events-none', 'opacity-50')
    })

    test('should handle inset prop', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuItem inset>Inset Item</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const item = screen.getByTestId('dropdown-item')
      expect(item).toHaveClass('pl-8')
    })
  })

  describe('DropdownMenuCheckboxItem', () => {
    test('should render checkbox item with indicator', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuCheckboxItem checked>
              Checkbox Item
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const item = screen.getByTestId('dropdown-checkbox-item')
      expect(item).toBeInTheDocument()
      expect(item).toHaveClass('relative', 'pl-8')
      expect(item).toHaveAttribute('checked', 'true')
    })

    test('should handle disabled checkbox item', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuCheckboxItem disabled>
              Disabled Checkbox
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const item = screen.getByTestId('dropdown-checkbox-item')
      expect(item).toHaveAttribute('disabled', 'true')
      expect(item).toHaveClass('pointer-events-none', 'opacity-50')
    })
  })

  describe('DropdownMenuRadioItem', () => {
    test('should render radio item with value', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuRadioGroup value="option1">
              <DropdownMenuRadioItem value="option1">
                Radio Option 1
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const item = screen.getByTestId('dropdown-radio-item')
      expect(item).toBeInTheDocument()
      expect(item).toHaveClass('relative', 'pl-8')
      expect(item).toHaveAttribute('value', 'option1')
    })
  })

  describe('DropdownMenuLabel', () => {
    test('should render label with default styles', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuLabel>Menu Label</DropdownMenuLabel>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const label = screen.getByTestId('dropdown-label')
      expect(label).toBeInTheDocument()
      expect(label).toHaveClass('px-2', 'py-1.5', 'text-sm', 'font-semibold')
      expect(screen.getByText('Menu Label')).toBeInTheDocument()
    })

    test('should handle inset prop', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuLabel inset>Inset Label</DropdownMenuLabel>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const label = screen.getByTestId('dropdown-label')
      expect(label).toHaveClass('pl-8')
    })
  })

  describe('DropdownMenuSeparator', () => {
    test('should render separator with default styles', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuSeparator />
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const separator = screen.getByTestId('dropdown-separator')
      expect(separator).toBeInTheDocument()
      expect(separator).toHaveClass('-mx-1', 'my-1', 'h-px', 'bg-muted')
    })
  })

  describe('DropdownMenuShortcut', () => {
    test('should render shortcut with default styles', () => {
      render(
        <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
      )

      const shortcut = screen.getByText('⌘K')
      expect(shortcut).toBeInTheDocument()
      expect(shortcut).toHaveClass('ml-auto', 'text-xs', 'tracking-widest', 'opacity-60')
    })

    test('should apply custom className', () => {
      render(
        <DropdownMenuShortcut className="custom-shortcut">
          Ctrl+S
        </DropdownMenuShortcut>
      )

      const shortcut = screen.getByText('Ctrl+S')
      expect(shortcut).toHaveClass('custom-shortcut')
    })
  })

  describe('DropdownMenuGroup', () => {
    test('should render group wrapper', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuGroup>
              <DropdownMenuItem>Grouped Item 1</DropdownMenuItem>
              <DropdownMenuItem>Grouped Item 2</DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      const group = screen.getByTestId('dropdown-group')
      expect(group).toBeInTheDocument()
      expect(screen.getByText('Grouped Item 1')).toBeInTheDocument()
      expect(screen.getByText('Grouped Item 2')).toBeInTheDocument()
    })
  })

  describe('DropdownMenuSub', () => {
    test('should render submenu structure', () => {
      render(
        <DropdownMenu>
          <DropdownMenuContent>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Submenu Trigger</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem>Sub Item</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      expect(screen.getByTestId('dropdown-sub')).toBeInTheDocument()
      expect(screen.getByTestId('dropdown-sub-trigger')).toBeInTheDocument()
      expect(screen.getByTestId('dropdown-sub-content')).toBeInTheDocument()
      expect(screen.getByText('Submenu Trigger')).toBeInTheDocument()
      expect(screen.getByText('Sub Item')).toBeInTheDocument()
    })
  })

  describe('DropdownMenuSubTrigger', () => {
    test('should render subtrigger with chevron icon', () => {
      render(
        <DropdownMenuSubTrigger>Submenu</DropdownMenuSubTrigger>
      )

      const trigger = screen.getByTestId('dropdown-sub-trigger')
      expect(trigger).toBeInTheDocument()
      expect(trigger).toHaveClass('flex', 'cursor-default', 'select-none', 'items-center', 'rounded-sm', 'px-2', 'py-1.5')
      expect(screen.getByText('Submenu')).toBeInTheDocument()
    })

    test('should handle inset prop', () => {
      render(
        <DropdownMenuSubTrigger inset>
          Inset Submenu
        </DropdownMenuSubTrigger>
      )

      const trigger = screen.getByTestId('dropdown-sub-trigger')
      expect(trigger).toHaveClass('pl-8')
    })
  })

  describe('DropdownMenuSubContent', () => {
    test('should render subcontent with default styles', () => {
      render(
        <DropdownMenuSubContent>
          <DropdownMenuItem>Sub Item</DropdownMenuItem>
        </DropdownMenuSubContent>
      )

      const content = screen.getByTestId('dropdown-sub-content')
      expect(content).toBeInTheDocument()
      expect(content).toHaveClass(
        'z-50',
        'min-w-[8rem]',
        'overflow-hidden',
        'rounded-md',
        'border',
        'bg-popover',
        'p-1',
        'text-popover-foreground',
        'shadow-lg'
      )
    })
  })

  describe('Complex Dropdown Menu', () => {
    test('should render complex nested menu structure', () => {
      render(
        <DropdownMenu>
          <DropdownMenuTrigger>Complex Menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem>
                Edit <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem>
                Copy <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem checked>
              Show toolbar
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup value="top">
              <DropdownMenuRadioItem value="top">Top</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="bottom">Bottom</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )

      expect(screen.getByText('Complex Menu')).toBeInTheDocument()
      expect(screen.getByText('Actions')).toBeInTheDocument()
      expect(screen.getByText('Edit')).toBeInTheDocument()
      expect(screen.getByText('⌘E')).toBeInTheDocument()
      expect(screen.getByText('Show toolbar')).toBeInTheDocument()
      expect(screen.getByText('Top')).toBeInTheDocument()
      expect(screen.getByText('Bottom')).toBeInTheDocument()
    })
  })
})