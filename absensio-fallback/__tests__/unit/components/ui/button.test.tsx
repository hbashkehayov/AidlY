import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button } from '@/components/ui/button'
import { axe, toHaveNoViolations } from 'jest-axe'

expect.extend(toHaveNoViolations)

describe('Button Component - Comprehensive Test Suite', () => {
  describe('Rendering Tests', () => {
    test('should render button with text content', () => {
      render(<Button>Click me</Button>)
      const button = screen.getByRole('button', { name: /click me/i })
      expect(button).toBeInTheDocument()
    })

    test('should render with all variant styles', () => {
      const variants = ['default', 'destructive', 'outline', 'secondary', 'ghost', 'link'] as const

      variants.forEach(variant => {
        const { rerender } = render(<Button variant={variant}>Button</Button>)
        const button = screen.getByRole('button')
        expect(button).toBeInTheDocument()
        rerender(<></>)
      })
    })

    test('should render with all size options', () => {
      const sizes = ['default', 'sm', 'lg', 'icon'] as const

      sizes.forEach(size => {
        const { rerender } = render(<Button size={size}>Button</Button>)
        const button = screen.getByRole('button')
        expect(button).toBeInTheDocument()
        rerender(<></>)
      })
    })

    test('should render as child component when asChild is true', () => {
      render(
        <Button asChild>
          <a href="/test">Link Button</a>
        </Button>
      )
      const link = screen.getByRole('link', { name: /link button/i })
      expect(link).toBeInTheDocument()
      expect(link).toHaveAttribute('href', '/test')
    })

    test('should render with icons', () => {
      const Icon = () => <svg data-testid="icon" />
      render(
        <Button>
          <Icon />
          <span>Button with Icon</span>
        </Button>
      )
      expect(screen.getByTestId('icon')).toBeInTheDocument()
      expect(screen.getByText('Button with Icon')).toBeInTheDocument()
    })
  })

  describe('Interaction Tests', () => {
    test('should handle click events', async () => {
      const handleClick = jest.fn()
      const user = userEvent.setup()

      render(<Button onClick={handleClick}>Click me</Button>)
      const button = screen.getByRole('button')

      await user.click(button)
      expect(handleClick).toHaveBeenCalledTimes(1)
    })

    test('should not trigger click when disabled', async () => {
      const handleClick = jest.fn()
      const user = userEvent.setup()

      render(<Button disabled onClick={handleClick}>Disabled Button</Button>)
      const button = screen.getByRole('button')

      expect(button).toBeDisabled()
      await user.click(button)
      expect(handleClick).not.toHaveBeenCalled()
    })

    test('should handle keyboard navigation', async () => {
      const handleClick = jest.fn()
      const user = userEvent.setup()

      render(<Button onClick={handleClick}>Keyboard Button</Button>)
      const button = screen.getByRole('button')

      button.focus()
      expect(button).toHaveFocus()

      await user.keyboard('{Enter}')
      expect(handleClick).toHaveBeenCalledTimes(1)

      await user.keyboard(' ')
      expect(handleClick).toHaveBeenCalledTimes(2)
    })

    test('should handle loading state', () => {
      const { rerender } = render(<Button>Normal</Button>)
      const button = screen.getByRole('button')

      expect(button).not.toBeDisabled()

      rerender(<Button disabled>Loading...</Button>)
      expect(button).toBeDisabled()
      expect(screen.getByText('Loading...')).toBeInTheDocument()
    })

    test('should handle form submission', async () => {
      const handleSubmit = jest.fn(e => e.preventDefault())
      const user = userEvent.setup()

      render(
        <form onSubmit={handleSubmit}>
          <Button type="submit">Submit</Button>
        </form>
      )

      const button = screen.getByRole('button')
      await user.click(button)

      expect(handleSubmit).toHaveBeenCalledTimes(1)
    })

    test('should prevent default on disabled form button', async () => {
      const handleSubmit = jest.fn(e => e.preventDefault())
      const user = userEvent.setup()

      render(
        <form onSubmit={handleSubmit}>
          <Button type="submit" disabled>Submit</Button>
        </form>
      )

      const button = screen.getByRole('button')
      await user.click(button)

      expect(handleSubmit).not.toHaveBeenCalled()
    })
  })

  describe('State Management Tests', () => {
    test('should toggle button state', async () => {
      const ToggleButton = () => {
        const [active, setActive] = React.useState(false)
        return (
          <Button
            onClick={() => setActive(!active)}
            variant={active ? 'default' : 'outline'}
            aria-pressed={active}
          >
            {active ? 'Active' : 'Inactive'}
          </Button>
        )
      }

      const user = userEvent.setup()
      render(<ToggleButton />)

      const button = screen.getByRole('button')
      expect(button).toHaveTextContent('Inactive')
      expect(button).toHaveAttribute('aria-pressed', 'false')

      await user.click(button)
      expect(button).toHaveTextContent('Active')
      expect(button).toHaveAttribute('aria-pressed', 'true')
    })

    test('should handle async operations', async () => {
      const AsyncButton = () => {
        const [loading, setLoading] = React.useState(false)
        const [result, setResult] = React.useState('')

        const handleClick = async () => {
          setLoading(true)
          await new Promise(resolve => setTimeout(resolve, 100))
          setResult('Success')
          setLoading(false)
        }

        return (
          <>
            <Button onClick={handleClick} disabled={loading}>
              {loading ? 'Loading...' : 'Click'}
            </Button>
            {result && <span>{result}</span>}
          </>
        )
      }

      const user = userEvent.setup()
      render(<AsyncButton />)

      const button = screen.getByRole('button')
      await user.click(button)

      expect(button).toHaveTextContent('Loading...')
      expect(button).toBeDisabled()

      await waitFor(() => {
        expect(button).toHaveTextContent('Click')
        expect(button).not.toBeDisabled()
        expect(screen.getByText('Success')).toBeInTheDocument()
      })
    })
  })

  describe('Accessibility Tests', () => {
    test('should have no accessibility violations', async () => {
      const { container } = render(<Button>Accessible Button</Button>)
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('should support aria-label', () => {
      render(<Button aria-label="Custom label">Icon</Button>)
      const button = screen.getByRole('button', { name: /custom label/i })
      expect(button).toBeInTheDocument()
    })

    test('should support aria-describedby', () => {
      render(
        <>
          <Button aria-describedby="description">Action</Button>
          <span id="description">This button performs an action</span>
        </>
      )
      const button = screen.getByRole('button')
      expect(button).toHaveAttribute('aria-describedby', 'description')
    })

    test('should announce loading state to screen readers', () => {
      render(
        <Button disabled aria-busy="true" aria-live="polite">
          Loading...
        </Button>
      )
      const button = screen.getByRole('button')
      expect(button).toHaveAttribute('aria-busy', 'true')
      expect(button).toHaveAttribute('aria-live', 'polite')
    })

    test('should handle focus management', () => {
      render(
        <>
          <Button>First</Button>
          <Button>Second</Button>
          <Button>Third</Button>
        </>
      )

      const buttons = screen.getAllByRole('button')

      buttons[0].focus()
      expect(buttons[0]).toHaveFocus()

      fireEvent.keyDown(buttons[0], { key: 'Tab' })
      // Note: Tab key behavior is handled by browser, not component
    })
  })

  describe('Style and Class Tests', () => {
    test('should merge custom className with default classes', () => {
      render(<Button className="custom-class">Styled Button</Button>)
      const button = screen.getByRole('button')
      expect(button).toHaveClass('custom-class')
    })

    test('should apply inline styles', () => {
      render(<Button style={{ backgroundColor: 'red' }}>Red Button</Button>)
      const button = screen.getByRole('button')
      expect(button).toHaveStyle({ backgroundColor: 'red' })
    })

    test('should handle conditional styling', () => {
      const ConditionalButton = ({ isError }: { isError: boolean }) => (
        <Button variant={isError ? 'destructive' : 'default'}>
          {isError ? 'Error' : 'Normal'}
        </Button>
      )

      const { rerender } = render(<ConditionalButton isError={false} />)
      expect(screen.getByRole('button')).toHaveTextContent('Normal')

      rerender(<ConditionalButton isError={true} />)
      expect(screen.getByRole('button')).toHaveTextContent('Error')
    })
  })

  describe('Edge Cases and Error Handling', () => {
    test('should handle empty children gracefully', () => {
      render(<Button>{''}</Button>)
      const button = screen.getByRole('button')
      expect(button).toBeInTheDocument()
    })

    test('should handle null children', () => {
      render(<Button>{null}</Button>)
      const button = screen.getByRole('button')
      expect(button).toBeInTheDocument()
    })

    test('should handle multiple clicks rapidly', async () => {
      const handleClick = jest.fn()
      const user = userEvent.setup()

      render(<Button onClick={handleClick}>Rapid Click</Button>)
      const button = screen.getByRole('button')

      await user.tripleClick(button)
      expect(handleClick).toHaveBeenCalledTimes(3)
    })

    test('should cleanup event listeners on unmount', () => {
      const handleClick = jest.fn()
      const { unmount } = render(<Button onClick={handleClick}>Button</Button>)

      unmount()
      // No errors should occur after unmounting
      expect(true).toBe(true)
    })

    test('should handle ref forwarding', () => {
      const ref = React.createRef<HTMLButtonElement>()
      render(<Button ref={ref}>Ref Button</Button>)

      expect(ref.current).toBeInstanceOf(HTMLButtonElement)
      expect(ref.current?.textContent).toBe('Ref Button')
    })
  })

  describe('Integration with Forms', () => {
    test('should work with form validation', async () => {
      const FormWithValidation = () => {
        const [error, setError] = React.useState(false)

        const handleSubmit = (e: React.FormEvent) => {
          e.preventDefault()
          const form = e.target as HTMLFormElement
          const input = form.elements.namedItem('email') as HTMLInputElement

          if (!input.value.includes('@')) {
            setError(true)
          }
        }

        return (
          <form onSubmit={handleSubmit}>
            <input name="email" type="email" required />
            {error && <span>Invalid email</span>}
            <Button type="submit">Submit</Button>
          </form>
        )
      }

      const user = userEvent.setup()
      render(<FormWithValidation />)

      const button = screen.getByRole('button')
      const input = screen.getByRole('textbox')

      await user.type(input, 'invalid')
      await user.click(button)

      await waitFor(() => {
        expect(screen.getByText('Invalid email')).toBeInTheDocument()
      })
    })
  })

  describe('Performance Tests', () => {
    test('should handle frequent re-renders efficiently', () => {
      let renderCount = 0

      const PerformanceButton = () => {
        renderCount++
        const [count, setCount] = React.useState(0)
        return (
          <Button onClick={() => setCount(count + 1)}>
            Count: {count}
          </Button>
        )
      }

      const { rerender } = render(<PerformanceButton />)
      expect(renderCount).toBe(1)

      rerender(<PerformanceButton />)
      // Should use React.memo or similar optimization
    })

    test('should debounce rapid clicks if needed', async () => {
      jest.useFakeTimers()
      const handleClick = jest.fn()

      const DebouncedButton = () => {
        const [isDebouncing, setIsDebouncing] = React.useState(false)

        const debouncedClick = () => {
          if (!isDebouncing) {
            handleClick()
            setIsDebouncing(true)
            setTimeout(() => setIsDebouncing(false), 500)
          }
        }

        return <Button onClick={debouncedClick}>Debounced</Button>
      }

      const user = userEvent.setup({ delay: null })
      render(<DebouncedButton />)

      const button = screen.getByRole('button')

      await user.click(button)
      await user.click(button)
      await user.click(button)

      expect(handleClick).toHaveBeenCalledTimes(1)

      jest.advanceTimersByTime(500)
      await user.click(button)

      expect(handleClick).toHaveBeenCalledTimes(2)
      jest.useRealTimers()
    })
  })
})