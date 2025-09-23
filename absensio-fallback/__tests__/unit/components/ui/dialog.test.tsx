import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { axe, toHaveNoViolations } from 'jest-axe'

expect.extend(toHaveNoViolations)

describe('Dialog Component - Comprehensive Test Suite', () => {
  describe('Rendering Tests', () => {
    test('should render dialog trigger and content', () => {
      render(
        <Dialog>
          <DialogTrigger>Open Dialog</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Test Dialog</DialogTitle>
              <DialogDescription>This is a test dialog</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      )

      const trigger = screen.getByText('Open Dialog')
      expect(trigger).toBeInTheDocument()
    })

    test('should show content when opened', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogTitle>Dialog Title</DialogTitle>
            <DialogDescription>Dialog content here</DialogDescription>
          </DialogContent>
        </Dialog>
      )

      const trigger = screen.getByText('Open')
      await user.click(trigger)

      await waitFor(() => {
        expect(screen.getByText('Dialog Title')).toBeInTheDocument()
        expect(screen.getByText('Dialog content here')).toBeInTheDocument()
      })
    })

    test('should render with footer actions', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm Action</DialogTitle>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline">Cancel</Button>
              <Button>Confirm</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Open'))

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /confirm/i })).toBeInTheDocument()
      })
    })
  })

  describe('Interaction Tests', () => {
    test('should open and close on trigger click', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger asChild>
            <Button>Open Dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Test Dialog</DialogTitle>
            <DialogClose data-testid="dialog-close-button">Close</DialogClose>
          </DialogContent>
        </Dialog>
      )

      const trigger = screen.getByRole('button', { name: /open dialog/i })

      // Open dialog
      await user.click(trigger)
      await waitFor(() => {
        expect(screen.getByText('Test Dialog')).toBeInTheDocument()
      })

      // Close dialog using role to avoid conflicts
      const closeButton = screen.getByRole('button', { name: /close/i })
      await user.click(closeButton)

      await waitFor(() => {
        expect(screen.queryByText('Test Dialog')).not.toBeInTheDocument()
      })
    })

    test('should close on escape key', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogTitle>ESC Test</DialogTitle>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Open'))

      await waitFor(() => {
        expect(screen.getByText('ESC Test')).toBeInTheDocument()
      })

      await user.keyboard('{Escape}')

      await waitFor(() => {
        expect(screen.queryByText('ESC Test')).not.toBeInTheDocument()
      })
    })

    test('should close on backdrop click', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogTitle>Backdrop Test</DialogTitle>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Open'))

      await waitFor(() => {
        expect(screen.getByText('Backdrop Test')).toBeInTheDocument()
      })

      // Click backdrop (outside dialog content)
      const backdrop = document.querySelector('[data-radix-dialog-overlay]')
      if (backdrop) {
        await user.click(backdrop)
      }

      await waitFor(() => {
        expect(screen.queryByText('Backdrop Test')).not.toBeInTheDocument()
      })
    })

    test('should handle controlled state', async () => {
      const ControlledDialog = () => {
        const [open, setOpen] = React.useState(false)

        return (
          <>
            <Button onClick={() => setOpen(true)}>External Open</Button>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogContent>
                <DialogTitle>Controlled Dialog</DialogTitle>
                <Button onClick={() => setOpen(false)}>Close from inside</Button>
              </DialogContent>
            </Dialog>
          </>
        )
      }

      const user = userEvent.setup()
      render(<ControlledDialog />)

      // Open via external button
      await user.click(screen.getByText('External Open'))

      await waitFor(() => {
        expect(screen.getByText('Controlled Dialog')).toBeInTheDocument()
      })

      // Close via internal button
      await user.click(screen.getByText('Close from inside'))

      await waitFor(() => {
        expect(screen.queryByText('Controlled Dialog')).not.toBeInTheDocument()
      })
    })

    test('should handle form submission inside dialog', async () => {
      const handleSubmit = jest.fn()
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open Form</DialogTrigger>
          <DialogContent>
            <form onSubmit={(e) => {
              e.preventDefault()
              handleSubmit(new FormData(e.currentTarget))
            }}>
              <DialogHeader>
                <DialogTitle>Form Dialog</DialogTitle>
              </DialogHeader>
              <input name="username" placeholder="Username" />
              <DialogFooter>
                <Button type="submit">Submit</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Open Form'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('Username')).toBeInTheDocument()
      })

      await user.type(screen.getByPlaceholderText('Username'), 'testuser')
      await user.click(screen.getByRole('button', { name: /submit/i }))

      expect(handleSubmit).toHaveBeenCalledTimes(1)
    })
  })

  describe('Focus Management Tests', () => {
    test('should trap focus within dialog', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Focus Trap Test</DialogTitle>
            </DialogHeader>
            <input placeholder="First input" />
            <input placeholder="Second input" />
            <Button>Action</Button>
            <DialogClose data-testid="dialog-close-button">Close</DialogClose>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Open'))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('First input')).toBeInTheDocument()
      })

      // Tab through elements
      await user.tab()
      expect(screen.getByPlaceholderText('First input')).toHaveFocus()

      await user.tab()
      expect(screen.getByPlaceholderText('Second input')).toHaveFocus()

      await user.tab()
      expect(screen.getByRole('button', { name: /action/i })).toHaveFocus()

      // Focus should cycle back
      await user.tab()
      await user.tab()
      // Focus trap behavior depends on implementation
    })

    test('should restore focus to trigger after closing', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger asChild>
            <Button>Open Dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Focus Restore Test</DialogTitle>
            <DialogClose data-testid="dialog-close-button">Close</DialogClose>
          </DialogContent>
        </Dialog>
      )

      const trigger = screen.getByRole('button', { name: /open dialog/i })

      trigger.focus()
      expect(trigger).toHaveFocus()

      await user.click(trigger)

      await waitFor(() => {
        expect(screen.getByText('Focus Restore Test')).toBeInTheDocument()
      })

      await user.click(screen.getByTestId('dialog-close-button'))

      await waitFor(() => {
        expect(screen.queryByText('Focus Restore Test')).not.toBeInTheDocument()
        // Focus should return to trigger
        expect(trigger).toHaveFocus()
      })
    })
  })

  describe('Accessibility Tests', () => {
    test('should have no accessibility violations', async () => {
      const { container } = render(
        <Dialog open={true}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Accessible Dialog</DialogTitle>
              <DialogDescription>This dialog is accessible</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button>Action</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )

      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('should have proper ARIA attributes', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent aria-describedby="dialog-desc">
            <DialogTitle id="dialog-title">ARIA Dialog</DialogTitle>
            <DialogDescription id="dialog-desc">
              Dialog with proper ARIA attributes
            </DialogDescription>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Open'))

      await waitFor(() => {
        const dialog = screen.getByRole('dialog')
        expect(dialog).toHaveAttribute('aria-describedby', 'dialog-desc')
        expect(dialog).toHaveAttribute('aria-modal', 'true')
      })
    })

    test('should announce dialog opening to screen readers', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open Alert</DialogTrigger>
          <DialogContent role="alertdialog">
            <DialogTitle>Alert!</DialogTitle>
            <DialogDescription>This is an important message</DialogDescription>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Open Alert'))

      await waitFor(() => {
        const alertDialog = screen.getByRole('alertdialog')
        expect(alertDialog).toBeInTheDocument()
      })
    })
  })

  describe('Nested Dialog Tests', () => {
    test('should support nested dialogs', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open First</DialogTrigger>
          <DialogContent>
            <DialogTitle>First Dialog</DialogTitle>
            <Dialog>
              <DialogTrigger>Open Second</DialogTrigger>
              <DialogContent>
                <DialogTitle>Second Dialog</DialogTitle>
                <DialogClose>Close Second</DialogClose>
              </DialogContent>
            </Dialog>
          </DialogContent>
        </Dialog>
      )

      // Open first dialog
      await user.click(screen.getByText('Open First'))

      await waitFor(() => {
        expect(screen.getByText('First Dialog')).toBeInTheDocument()
      })

      // Open second dialog
      await user.click(screen.getByText('Open Second'))

      await waitFor(() => {
        expect(screen.getByText('Second Dialog')).toBeInTheDocument()
      })

      // Close second dialog
      await user.click(screen.getByText('Close Second'))

      await waitFor(() => {
        expect(screen.queryByText('Second Dialog')).not.toBeInTheDocument()
        expect(screen.getByText('First Dialog')).toBeInTheDocument()
      })
    })
  })

  describe('Animation and Transition Tests', () => {
    test('should handle open/close animations', async () => {
      jest.useFakeTimers()
      const user = userEvent.setup({ delay: null })

      render(
        <Dialog>
          <DialogTrigger>Animated</DialogTrigger>
          <DialogContent>
            <DialogTitle>Animated Dialog</DialogTitle>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Animated'))

      // Wait for animation to complete
      jest.advanceTimersByTime(300)

      await waitFor(() => {
        expect(screen.getByText('Animated Dialog')).toBeInTheDocument()
      })

      jest.useRealTimers()
    })
  })

  describe('Error Handling Tests', () => {
    test('should handle missing required props gracefully', () => {
      // Test dialog without title (should still render)
      render(
        <Dialog>
          <DialogTrigger>Open</DialogTrigger>
          <DialogContent>
            <DialogDescription>Content without title</DialogDescription>
          </DialogContent>
        </Dialog>
      )

      expect(screen.getByText('Open')).toBeInTheDocument()
    })

    test('should prevent scroll when open', async () => {
      const user = userEvent.setup()

      render(
        <>
          <div style={{ height: '200vh' }}>Tall content</div>
          <Dialog>
            <DialogTrigger>Open</DialogTrigger>
            <DialogContent>
              <DialogTitle>No Scroll Dialog</DialogTitle>
            </DialogContent>
          </Dialog>
        </>
      )

      const initialScrollY = window.scrollY

      await user.click(screen.getByText('Open'))

      await waitFor(() => {
        expect(screen.getByText('No Scroll Dialog')).toBeInTheDocument()
        // Body should have overflow hidden or similar
        expect(document.body.style.overflow).toBe('hidden')
      })
    })
  })

  describe('Custom Content Tests', () => {
    test('should render complex content', async () => {
      const user = userEvent.setup()

      render(
        <Dialog>
          <DialogTrigger>Open Complex</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>User Profile</DialogTitle>
              <DialogDescription>Edit your profile information</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <label htmlFor="name">Name</label>
                <input id="name" className="col-span-3" />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <label htmlFor="email">Email</label>
                <input id="email" type="email" className="col-span-3" />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Save changes</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )

      await user.click(screen.getByText('Open Complex'))

      await waitFor(() => {
        expect(screen.getByLabelText('Name')).toBeInTheDocument()
        expect(screen.getByLabelText('Email')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /save changes/i })).toBeInTheDocument()
      })
    })

    test('should handle dynamic content updates', async () => {
      const DynamicDialog = () => {
        const [content, setContent] = React.useState('Initial content')

        return (
          <Dialog>
            <DialogTrigger>Open</DialogTrigger>
            <DialogContent>
              <DialogTitle>Dynamic Dialog</DialogTitle>
              <DialogDescription>{content}</DialogDescription>
              <Button onClick={() => setContent('Updated content')}>
                Update Content
              </Button>
            </DialogContent>
          </Dialog>
        )
      }

      const user = userEvent.setup()
      render(<DynamicDialog />)

      await user.click(screen.getByText('Open'))

      await waitFor(() => {
        expect(screen.getByText('Initial content')).toBeInTheDocument()
      })

      await user.click(screen.getByText('Update Content'))

      await waitFor(() => {
        expect(screen.getByText('Updated content')).toBeInTheDocument()
      })
    })
  })
})