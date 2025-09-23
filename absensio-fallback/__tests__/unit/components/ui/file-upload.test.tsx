import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { FileUpload } from '@/components/ui/file-upload'

// Mock react-dropzone
const mockDropzone = {
  getRootProps: jest.fn(() => ({ 'data-testid': 'dropzone-root' })),
  getInputProps: jest.fn(() => ({ 'data-testid': 'dropzone-input' })),
  isDragActive: false,
  isDragAccept: false,
  isDragReject: false,
}

jest.mock('react-dropzone', () => ({
  useDropzone: jest.fn(() => mockDropzone)
}))

// Mock icons
jest.mock('lucide-react', () => ({
  X: () => <span data-testid="x-icon">X</span>,
  Upload: () => <span data-testid="upload-icon">Upload</span>,
  FileText: () => <span data-testid="file-text-icon">FileText</span>,
  Image: () => <span data-testid="image-icon">Image</span>,
  FileSpreadsheet: () => <span data-testid="file-spreadsheet-icon">FileSpreadsheet</span>,
  AlertCircle: () => <span data-testid="alert-circle-icon">AlertCircle</span>,
}))

describe('FileUpload', () => {
  const mockOnFileChange = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('should render file upload dropzone', () => {
    render(<FileUpload onFileChange={mockOnFileChange} />)

    expect(screen.getByTestId('dropzone-root')).toBeInTheDocument()
    expect(screen.getByTestId('dropzone-input')).toBeInTheDocument()
    expect(screen.getByTestId('upload-icon')).toBeInTheDocument()
    expect(screen.getByText(/Drop files here or click to upload/)).toBeInTheDocument()
  })

  test('should display accepted file types', () => {
    render(<FileUpload onFileChange={mockOnFileChange} />)

    expect(screen.getByText(/Supported formats:/)).toBeInTheDocument()
    expect(screen.getByText('PNG')).toBeInTheDocument()
    expect(screen.getByText('JPG')).toBeInTheDocument()
    expect(screen.getByText('PDF')).toBeInTheDocument()
    expect(screen.getByText('CSV')).toBeInTheDocument()
  })

  test('should display file size limit', () => {
    render(<FileUpload onFileChange={mockOnFileChange} maxFileSize={10 * 1024 * 1024} />)

    expect(screen.getByText(/Maximum file size: 10MB/)).toBeInTheDocument()
  })

  test('should display max files limit', () => {
    render(<FileUpload onFileChange={mockOnFileChange} maxFiles={5} />)

    expect(screen.getByText(/Up to 5 files/)).toBeInTheDocument()
  })

  test('should handle custom accepted file types', () => {
    render(
      <FileUpload
        onFileChange={mockOnFileChange}
        acceptedFileTypes={['image/png', 'application/pdf']}
      />
    )

    expect(screen.getByText('PNG')).toBeInTheDocument()
    expect(screen.getByText('PDF')).toBeInTheDocument()
    expect(screen.queryByText('JPG')).not.toBeInTheDocument()
    expect(screen.queryByText('CSV')).not.toBeInTheDocument()
  })

  test('should apply custom className', () => {
    render(
      <FileUpload
        onFileChange={mockOnFileChange}
        className="custom-class"
      />
    )

    const container = screen.getByTestId('dropzone-root').parentElement
    expect(container).toHaveClass('custom-class')
  })

  test('should handle disabled state', () => {
    render(<FileUpload onFileChange={mockOnFileChange} disabled />)

    const dropzone = screen.getByTestId('dropzone-root')
    expect(dropzone).toHaveClass('cursor-not-allowed', 'opacity-50')
    expect(screen.getByText(/Upload disabled/)).toBeInTheDocument()
  })

  test('should show existing files', () => {
    render(
      <FileUpload
        onFileChange={mockOnFileChange}
        existingFiles={['document1.pdf', 'image1.png']}
      />
    )

    expect(screen.getByText('document1.pdf')).toBeInTheDocument()
    expect(screen.getByText('image1.png')).toBeInTheDocument()
    expect(screen.getByText(/2 existing files/)).toBeInTheDocument()
  })

  test('should handle file drop with accepted files', async () => {
    const { useDropzone } = require('react-dropzone')

    const mockFile = new File(['test content'], 'test.pdf', { type: 'application/pdf' })

    useDropzone.mockImplementation(({ onDrop }) => {
      // Simulate file drop
      setTimeout(() => {
        onDrop([mockFile], [])
      }, 100)

      return mockDropzone
    })

    render(<FileUpload onFileChange={mockOnFileChange} />)

    await waitFor(() => {
      expect(mockOnFileChange).toHaveBeenCalledWith([mockFile])
    })
  })

  test('should handle file rejection due to size', async () => {
    const { useDropzone } = require('react-dropzone')

    const rejectedFile = {
      file: new File(['large content'], 'large.pdf', { type: 'application/pdf' }),
      errors: [{ code: 'file-too-large', message: 'File too large' }]
    }

    useDropzone.mockImplementation(({ onDrop }) => {
      setTimeout(() => {
        onDrop([], [rejectedFile])
      }, 100)

      return mockDropzone
    })

    render(<FileUpload onFileChange={mockOnFileChange} maxFileSize={1024} />)

    await waitFor(() => {
      expect(screen.getByText(/File size must be less than 0MB/)).toBeInTheDocument()
    })
  })

  test('should handle file rejection due to type', async () => {
    const { useDropzone } = require('react-dropzone')

    const rejectedFile = {
      file: new File(['content'], 'test.txt', { type: 'text/plain' }),
      errors: [{ code: 'file-invalid-type', message: 'Invalid file type' }]
    }

    useDropzone.mockImplementation(({ onDrop }) => {
      setTimeout(() => {
        onDrop([], [rejectedFile])
      }, 100)

      return mockDropzone
    })

    render(<FileUpload onFileChange={mockOnFileChange} />)

    await waitFor(() => {
      expect(screen.getByText(/Please upload only supported file types/)).toBeInTheDocument()
    })
  })

  test('should handle too many files', async () => {
    const { useDropzone } = require('react-dropzone')

    const rejectedFile = {
      file: new File(['content'], 'test.pdf', { type: 'application/pdf' }),
      errors: [{ code: 'too-many-files', message: 'Too many files' }]
    }

    useDropzone.mockImplementation(({ onDrop }) => {
      setTimeout(() => {
        onDrop([], [rejectedFile])
      }, 100)

      return mockDropzone
    })

    render(<FileUpload onFileChange={mockOnFileChange} maxFiles={2} />)

    await waitFor(() => {
      expect(screen.getByText(/You can only upload up to 2 files/)).toBeInTheDocument()
    })
  })

  test('should remove files', async () => {
    const user = userEvent.setup()
    const { useDropzone } = require('react-dropzone')

    const mockFile = new File(['content'], 'test.pdf', { type: 'application/pdf' })

    // Mock initial file drop
    useDropzone.mockImplementation(({ onDrop }) => {
      setTimeout(() => {
        onDrop([mockFile], [])
      }, 100)

      return mockDropzone
    })

    render(<FileUpload onFileChange={mockOnFileChange} />)

    // Wait for file to be added
    await waitFor(() => {
      expect(screen.getByText('test.pdf')).toBeInTheDocument()
    })

    // Click remove button
    const removeButton = screen.getByTestId('x-icon').parentElement
    if (removeButton) {
      await user.click(removeButton)
    }

    await waitFor(() => {
      expect(mockOnFileChange).toHaveBeenCalledWith([])
    })
  })

  test('should show correct file icon for different types', async () => {
    const { useDropzone } = require('react-dropzone')

    const pdfFile = new File(['content'], 'test.pdf', { type: 'application/pdf' })

    useDropzone.mockImplementation(({ onDrop }) => {
      setTimeout(() => {
        onDrop([pdfFile], [])
      }, 100)

      return mockDropzone
    })

    render(<FileUpload onFileChange={mockOnFileChange} />)

    await waitFor(() => {
      expect(screen.getByTestId('file-text-icon')).toBeInTheDocument()
    })
  })

  test('should handle drag states', () => {
    const { useDropzone } = require('react-dropzone')

    useDropzone.mockReturnValue({
      ...mockDropzone,
      isDragActive: true,
      isDragAccept: true
    })

    render(<FileUpload onFileChange={mockOnFileChange} />)

    const dropzone = screen.getByTestId('dropzone-root')
    expect(dropzone).toHaveClass('border-green-500', 'bg-green-50')
  })

  test('should handle drag reject state', () => {
    const { useDropzone } = require('react-dropzone')

    useDropzone.mockReturnValue({
      ...mockDropzone,
      isDragActive: true,
      isDragReject: true
    })

    render(<FileUpload onFileChange={mockOnFileChange} />)

    const dropzone = screen.getByTestId('dropzone-root')
    expect(dropzone).toHaveClass('border-red-500', 'bg-red-50')
  })

  test('should clear error when new files are dropped', async () => {
    const { useDropzone } = require('react-dropzone')

    // First, trigger an error
    const rejectedFile = {
      file: new File(['large content'], 'large.pdf'),
      errors: [{ code: 'file-too-large' }]
    }

    useDropzone.mockImplementation(({ onDrop }) => {
      // First call - rejection
      setTimeout(() => onDrop([], [rejectedFile]), 100)

      return mockDropzone
    })

    const { rerender } = render(<FileUpload onFileChange={mockOnFileChange} />)

    await waitFor(() => {
      expect(screen.getByText(/File size must be less than/)).toBeInTheDocument()
    })

    // Then drop a valid file
    const validFile = new File(['content'], 'valid.pdf', { type: 'application/pdf' })

    useDropzone.mockImplementation(({ onDrop }) => {
      setTimeout(() => onDrop([validFile], []), 100)
      return mockDropzone
    })

    rerender(<FileUpload onFileChange={mockOnFileChange} />)

    await waitFor(() => {
      expect(screen.queryByText(/File size must be less than/)).not.toBeInTheDocument()
    })
  })

  test('should display file size for uploaded files', async () => {
    const { useDropzone } = require('react-dropzone')

    const file = new File(['test content'], 'test.pdf', { type: 'application/pdf' })
    Object.defineProperty(file, 'size', { value: 1024 })

    useDropzone.mockImplementation(({ onDrop }) => {
      setTimeout(() => onDrop([file], []), 100)
      return mockDropzone
    })

    render(<FileUpload onFileChange={mockOnFileChange} />)

    await waitFor(() => {
      expect(screen.getByText(/1\.0 KB/)).toBeInTheDocument()
    })
  })
})