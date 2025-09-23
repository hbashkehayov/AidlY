import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/components/ui/collapsible'

describe('Collapsible Component', () => {
  describe('Basic Rendering', () => {
    it('should render collapsible components without crashing', () => {
      render(
        <Collapsible>
          <CollapsibleTrigger>Toggle</CollapsibleTrigger>
          <CollapsibleContent>
            <div>Collapsible content</div>
          </CollapsibleContent>
        </Collapsible>
      )

      expect(screen.getByText('Toggle')).toBeInTheDocument()
      expect(screen.getByText('Collapsible content')).toBeInTheDocument()
    })

    it('should render with custom className on root', () => {
      render(
        <Collapsible className="custom-class">
          <CollapsibleTrigger>Toggle</CollapsibleTrigger>
          <CollapsibleContent>Content</CollapsibleContent>
        </Collapsible>
      )

      const collapsible = screen.getByText('Toggle').closest('[data-state]')
      expect(collapsible).toHaveClass('custom-class')
    })

    it('should render multiple collapsibles independently', () => {
      render(
        <div>
          <Collapsible>
            <CollapsibleTrigger>First Toggle</CollapsibleTrigger>
            <CollapsibleContent>First Content</CollapsibleContent>
          </Collapsible>
          <Collapsible>
            <CollapsibleTrigger>Second Toggle</CollapsibleTrigger>
            <CollapsibleContent>Second Content</CollapsibleContent>
          </Collapsible>
        </div>
      )

      expect(screen.getByText('First Toggle')).toBeInTheDocument()
      expect(screen.getByText('Second Toggle')).toBeInTheDocument()
      expect(screen.getByText('First Content')).toBeInTheDocument()
      expect(screen.getByText('Second Content')).toBeInTheDocument()
    })
  })

  describe('Interaction Tests', () => {
    it('should toggle content visibility on trigger click', async () => {
      const user = userEvent.setup()

      render(
        <Collapsible>
          <CollapsibleTrigger>Toggle</CollapsibleTrigger>
          <CollapsibleContent>
            <div>Hidden content</div>
          </CollapsibleContent>
        </Collapsible>
      )

      const trigger = screen.getByText('Toggle')
      const content = screen.getByText('Hidden content')

      // Initially, content should be visible (default state)
      expect(content).toBeInTheDocument()

      // Click to collapse
      await user.click(trigger)

      await waitFor(() => {
        expect(trigger.closest('[data-state]')).toHaveAttribute('data-state', 'closed')
      })
    })

    it('should handle controlled state', async () => {
      const ControlledCollapsible = () => {
        const [open, setOpen] = React.useState(true)

        return (
          <div>
            <button onClick={() => setOpen(!open)}>External Toggle</button>
            <Collapsible open={open} onOpenChange={setOpen}>
              <CollapsibleTrigger>Internal Toggle</CollapsibleTrigger>
              <CollapsibleContent>Controlled Content</CollapsibleContent>
            </Collapsible>
          </div>
        )
      }

      const user = userEvent.setup()
      render(<ControlledCollapsible />)

      const externalToggle = screen.getByText('External Toggle')
      const internalToggle = screen.getByText('Internal Toggle')

      // Initially open
      expect(internalToggle.closest('[data-state]')).toHaveAttribute('data-state', 'open')

      // Close via external toggle
      await user.click(externalToggle)
      await waitFor(() => {
        expect(internalToggle.closest('[data-state]')).toHaveAttribute('data-state', 'closed')
      })

      // Open via internal toggle
      await user.click(internalToggle)
      await waitFor(() => {
        expect(internalToggle.closest('[data-state]')).toHaveAttribute('data-state', 'open')
      })
    })

    it('should handle disabled state', async () => {
      const user = userEvent.setup()

      render(
        <Collapsible>
          <CollapsibleTrigger disabled>Disabled Toggle</CollapsibleTrigger>
          <CollapsibleContent>Content</CollapsibleContent>
        </Collapsible>
      )

      const trigger = screen.getByText('Disabled Toggle')

      // Should be disabled
      expect(trigger).toBeDisabled()

      // Click should not work
      await user.click(trigger)

      // State should remain unchanged
      expect(trigger.closest('[data-state]')).toHaveAttribute('data-state', 'closed')
    })
  })

  describe('Accessibility', () => {
    it('should have proper ARIA attributes', () => {
      render(
        <Collapsible>
          <CollapsibleTrigger>Toggle</CollapsibleTrigger>
          <CollapsibleContent>Content</CollapsibleContent>
        </Collapsible>
      )

      const trigger = screen.getByText('Toggle')
      const content = screen.getByText('Content')

      // Trigger should have aria-expanded
      expect(trigger).toHaveAttribute('aria-expanded')

      // Content should have proper role or be properly connected
      expect(content).toBeInTheDocument()

      // Check if trigger controls content
      const triggerId = trigger.getAttribute('aria-controls')
      if (triggerId) {
        expect(content.closest('[id]')).toHaveAttribute('id', triggerId)
      }
    })

    it('should be keyboard navigable', async () => {
      const user = userEvent.setup()

      render(
        <div>
          <button>Before</button>
          <Collapsible>
            <CollapsibleTrigger>Toggle</CollapsibleTrigger>
            <CollapsibleContent>
              <button>Content Button</button>
            </CollapsibleContent>
          </Collapsible>
          <button>After</button>
        </div>
      )

      const beforeButton = screen.getByText('Before')
      const toggle = screen.getByText('Toggle')
      const contentButton = screen.getByText('Content Button')
      const afterButton = screen.getByText('After')

      // Start from before button
      beforeButton.focus()
      expect(beforeButton).toHaveFocus()

      // Tab to toggle
      await user.tab()
      expect(toggle).toHaveFocus()

      // Tab to content button
      await user.tab()
      expect(contentButton).toHaveFocus()

      // Tab to after button
      await user.tab()
      expect(afterButton).toHaveFocus()
    })

    it('should support Enter and Space keys for toggle', async () => {
      const user = userEvent.setup()

      render(
        <Collapsible>
          <CollapsibleTrigger>Toggle</CollapsibleTrigger>
          <CollapsibleContent>Content</CollapsibleContent>
        </Collapsible>
      )

      const trigger = screen.getByText('Toggle')
      trigger.focus()

      // Test Enter key
      await user.keyboard('{Enter}')
      await waitFor(() => {
        expect(trigger.closest('[data-state]')).toHaveAttribute('data-state', 'open')
      })

      // Test Space key
      await user.keyboard(' ')
      await waitFor(() => {
        expect(trigger.closest('[data-state]')).toHaveAttribute('data-state', 'closed')
      })
    })
  })

  describe('Content Behavior', () => {
    it('should handle complex content structure', () => {
      render(
        <Collapsible>
          <CollapsibleTrigger>
            <div>
              <span>Toggle Icon</span>
              <span>Toggle Text</span>
            </div>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div>
              <h3>Section Title</h3>
              <p>Section content with multiple elements</p>
              <ul>
                <li>Item 1</li>
                <li>Item 2</li>
              </ul>
            </div>
          </CollapsibleContent>
        </Collapsible>
      )

      expect(screen.getByText('Toggle Icon')).toBeInTheDocument()
      expect(screen.getByText('Toggle Text')).toBeInTheDocument()
      expect(screen.getByText('Section Title')).toBeInTheDocument()
      expect(screen.getByText('Section content with multiple elements')).toBeInTheDocument()
      expect(screen.getByText('Item 1')).toBeInTheDocument()
      expect(screen.getByText('Item 2')).toBeInTheDocument()
    })

    it('should handle empty content', () => {
      render(
        <Collapsible>
          <CollapsibleTrigger>Toggle</CollapsibleTrigger>
          <CollapsibleContent />
        </Collapsible>
      )

      expect(screen.getByText('Toggle')).toBeInTheDocument()
      // Content should exist but be empty
      const trigger = screen.getByText('Toggle')
      expect(trigger.closest('[data-state]')).toBeInTheDocument()
    })

    it('should handle dynamic content updates', async () => {
      const DynamicCollapsible = () => {
        const [content, setContent] = React.useState('Initial content')

        return (
          <div>
            <button onClick={() => setContent('Updated content')}>
              Update Content
            </button>
            <Collapsible>
              <CollapsibleTrigger>Toggle</CollapsibleTrigger>
              <CollapsibleContent>
                <div>{content}</div>
              </CollapsibleContent>
            </Collapsible>
          </div>
        )
      }

      const user = userEvent.setup()
      render(<DynamicCollapsible />)

      expect(screen.getByText('Initial content')).toBeInTheDocument()

      await user.click(screen.getByText('Update Content'))

      expect(screen.getByText('Updated content')).toBeInTheDocument()
      expect(screen.queryByText('Initial content')).not.toBeInTheDocument()
    })
  })

  describe('Props and Configuration', () => {
    it('should accept and forward additional props', () => {
      render(
        <Collapsible data-testid="collapsible-root" className="custom-root">
          <CollapsibleTrigger data-testid="collapsible-trigger" className="custom-trigger">
            Toggle
          </CollapsibleTrigger>
          <CollapsibleContent data-testid="collapsible-content" className="custom-content">
            Content
          </CollapsibleContent>
        </Collapsible>
      )

      expect(screen.getByTestId('collapsible-root')).toHaveClass('custom-root')
      expect(screen.getByTestId('collapsible-trigger')).toHaveClass('custom-trigger')
      expect(screen.getByTestId('collapsible-content')).toHaveClass('custom-content')
    })

    it('should handle defaultOpen prop', () => {
      render(
        <Collapsible defaultOpen={false}>
          <CollapsibleTrigger>Toggle</CollapsibleTrigger>
          <CollapsibleContent>Content</CollapsibleContent>
        </Collapsible>
      )

      const trigger = screen.getByText('Toggle')
      expect(trigger.closest('[data-state]')).toHaveAttribute('data-state', 'closed')
    })

    it('should call onOpenChange when state changes', async () => {
      const handleOpenChange = jest.fn()
      const user = userEvent.setup()

      render(
        <Collapsible onOpenChange={handleOpenChange}>
          <CollapsibleTrigger>Toggle</CollapsibleTrigger>
          <CollapsibleContent>Content</CollapsibleContent>
        </Collapsible>
      )

      const trigger = screen.getByText('Toggle')

      await user.click(trigger)

      expect(handleOpenChange).toHaveBeenCalledTimes(1)
      expect(handleOpenChange).toHaveBeenCalledWith(expect.any(Boolean))
    })
  })
})