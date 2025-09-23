import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { Textarea } from '@/components/ui/textarea'

describe('Textarea', () => {
  test('should render textarea with default styles', () => {
    render(<Textarea />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toBeInTheDocument()
    expect(textarea).toHaveClass(
      'flex',
      'min-h-[80px]',
      'w-full',
      'rounded-md',
      'border',
      'border-input',
      'bg-background',
      'px-3',
      'py-2',
      'text-sm',
      'ring-offset-background'
    )
  })

  test('should apply custom className', () => {
    render(<Textarea className="custom-textarea" />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveClass('custom-textarea')
  })

  test('should handle value prop', () => {
    render(<Textarea value="Test content" readOnly />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveValue('Test content')
  })

  test('should handle placeholder', () => {
    render(<Textarea placeholder="Enter your message..." />)

    const textarea = screen.getByPlaceholderText('Enter your message...')
    expect(textarea).toBeInTheDocument()
  })

  test('should handle disabled state', () => {
    render(<Textarea disabled />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toBeDisabled()
    expect(textarea).toHaveClass('disabled:cursor-not-allowed', 'disabled:opacity-50')
  })

  test('should handle user input', async () => {
    const user = userEvent.setup()
    const handleChange = jest.fn()

    render(<Textarea onChange={handleChange} />)

    const textarea = screen.getByRole('textbox')
    await user.type(textarea, 'Hello world')

    expect(handleChange).toHaveBeenCalled()
    expect(textarea).toHaveValue('Hello world')
  })

  test('should handle focus and blur events', async () => {
    const user = userEvent.setup()
    const handleFocus = jest.fn()
    const handleBlur = jest.fn()

    render(<Textarea onFocus={handleFocus} onBlur={handleBlur} />)

    const textarea = screen.getByRole('textbox')

    await user.click(textarea)
    expect(handleFocus).toHaveBeenCalled()

    await user.tab()
    expect(handleBlur).toHaveBeenCalled()
  })

  test('should handle rows prop', () => {
    render(<Textarea rows={5} />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveAttribute('rows', '5')
  })

  test('should handle resize prop', () => {
    render(<Textarea style={{ resize: 'none' }} />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveStyle('resize: none')
  })

  test('should handle required attribute', () => {
    render(<Textarea required />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toBeRequired()
  })

  test('should handle maxLength prop', () => {
    render(<Textarea maxLength={100} />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveAttribute('maxLength', '100')
  })

  test('should handle readOnly prop', () => {
    render(<Textarea readOnly value="Read only content" />)

    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveAttribute('readonly')
    expect(textarea).toHaveValue('Read only content')
  })

  test('should handle form integration', () => {
    render(
      <form data-testid="test-form">
        <Textarea name="message" />
      </form>
    )

    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveAttribute('name', 'message')
  })

  test('should handle focus states correctly', async () => {
    const user = userEvent.setup()
    render(<Textarea />)

    const textarea = screen.getByRole('textbox')

    await user.click(textarea)
    expect(textarea).toHaveFocus()
    expect(textarea).toHaveClass('focus-visible:outline-none', 'focus-visible:ring-2', 'focus-visible:ring-ring')
  })

  test('should handle ref forwarding', () => {
    const ref = React.createRef<HTMLTextAreaElement>()
    render(<Textarea ref={ref} />)

    expect(ref.current).toBeInstanceOf(HTMLTextAreaElement)
  })

  test('should handle all standard textarea attributes', () => {
    render(
      <Textarea
        id="test-textarea"
        name="test-name"
        form="test-form"
        autoComplete="off"
        autoFocus
        spellCheck={false}
        wrap="soft"
      />
    )

    const textarea = screen.getByRole('textbox')
    expect(textarea).toHaveAttribute('id', 'test-textarea')
    expect(textarea).toHaveAttribute('name', 'test-name')
    expect(textarea).toHaveAttribute('form', 'test-form')
    expect(textarea).toHaveAttribute('autoComplete', 'off')
    expect(textarea).toHaveAttribute('spellCheck', 'false')
    expect(textarea).toHaveAttribute('wrap', 'soft')
    expect(textarea).toHaveFocus()
  })

  test('should handle textarea resize with different values', () => {
    const { rerender } = render(<Textarea style={{ resize: 'vertical' }} />)

    let textarea = screen.getByRole('textbox')
    expect(textarea).toHaveStyle('resize: vertical')

    rerender(<Textarea style={{ resize: 'horizontal' }} />)
    textarea = screen.getByRole('textbox')
    expect(textarea).toHaveStyle('resize: horizontal')

    rerender(<Textarea style={{ resize: 'both' }} />)
    textarea = screen.getByRole('textbox')
    expect(textarea).toHaveStyle('resize: both')
  })

  test('should handle long text content', async () => {
    const user = userEvent.setup()
    const longText = 'A'.repeat(1000)

    render(<Textarea />)

    const textarea = screen.getByRole('textbox')
    await user.type(textarea, longText)

    expect(textarea).toHaveValue(longText)
  })

  test('should handle special characters and newlines', async () => {
    const user = userEvent.setup()
    const specialText = 'Line 1\nLine 2\nSpecial chars: @#$%^&*()'

    render(<Textarea />)

    const textarea = screen.getByRole('textbox')
    await user.type(textarea, specialText)

    expect(textarea).toHaveValue(specialText)
  })
})