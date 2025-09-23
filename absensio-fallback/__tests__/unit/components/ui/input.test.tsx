import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Input } from '@/components/ui/input'

describe('Input Component', () => {
  test('should render input element', () => {
    render(<Input placeholder="Enter text" />)
    const input = screen.getByPlaceholderText('Enter text')
    expect(input).toBeInTheDocument()
  })

  test('should accept and display value', async () => {
    const user = userEvent.setup()
    render(<Input placeholder="Enter text" />)

    const input = screen.getByPlaceholderText('Enter text')
    await user.type(input, 'test value')

    expect(input).toHaveValue('test value')
  })

  test('should handle controlled input', () => {
    const handleChange = jest.fn()
    render(<Input value="controlled value" onChange={handleChange} />)

    const input = screen.getByDisplayValue('controlled value')
    expect(input).toHaveValue('controlled value')
  })

  test('should be disabled when disabled prop is true', () => {
    render(<Input disabled placeholder="Disabled input" />)
    const input = screen.getByPlaceholderText('Disabled input')
    expect(input).toBeDisabled()
  })

  test('should have correct type attribute', () => {
    render(<Input type="email" placeholder="Email" />)
    const input = screen.getByPlaceholderText('Email')
    expect(input).toHaveAttribute('type', 'email')
  })

  test('should apply custom className', () => {
    render(<Input className="custom-class" placeholder="Test" />)
    const input = screen.getByPlaceholderText('Test')
    expect(input).toHaveClass('custom-class')
  })

  test('should forward ref', () => {
    const ref = React.createRef<HTMLInputElement>()
    render(<Input ref={ref} placeholder="Test" />)
    expect(ref.current).toBeInstanceOf(HTMLInputElement)
  })

  test('should support different input types', () => {
    const { rerender } = render(<Input type="password" placeholder="Password" />)
    expect(screen.getByPlaceholderText('Password')).toHaveAttribute('type', 'password')

    rerender(<Input type="number" placeholder="Number" />)
    expect(screen.getByPlaceholderText('Number')).toHaveAttribute('type', 'number')

    rerender(<Input type="tel" placeholder="Phone" />)
    expect(screen.getByPlaceholderText('Phone')).toHaveAttribute('type', 'tel')
  })

  test('should handle onChange event', async () => {
    const user = userEvent.setup()
    const handleChange = jest.fn()
    render(<Input onChange={handleChange} placeholder="Test input" />)

    const input = screen.getByPlaceholderText('Test input')
    await user.type(input, 'a')

    expect(handleChange).toHaveBeenCalled()
  })

  test('should handle onFocus and onBlur events', async () => {
    const user = userEvent.setup()
    const handleFocus = jest.fn()
    const handleBlur = jest.fn()

    render(
      <Input
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder="Test input"
      />
    )

    const input = screen.getByPlaceholderText('Test input')

    await user.click(input)
    expect(handleFocus).toHaveBeenCalled()

    await user.tab()
    expect(handleBlur).toHaveBeenCalled()
  })
})