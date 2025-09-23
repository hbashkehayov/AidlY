import React from 'react'
import { render, screen } from '@testing-library/react'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

describe('Table Components', () => {
  describe('Table', () => {
    test('should render table element', () => {
      render(<Table />)
      const table = screen.getByRole('table')
      expect(table).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      render(<Table className="custom-table" />)
      const table = screen.getByRole('table')
      expect(table).toHaveClass('custom-table')
    })

    test('should forward ref', () => {
      const ref = React.createRef<HTMLTableElement>()
      render(<Table ref={ref} />)
      expect(ref.current).toBeInstanceOf(HTMLTableElement)
    })
  })

  describe('TableHeader', () => {
    test('should render thead element', () => {
      const { container } = render(
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Header</TableHead>
            </TableRow>
          </TableHeader>
        </Table>
      )
      const thead = container.querySelector('thead')
      expect(thead).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      const { container } = render(
        <Table>
          <TableHeader className="custom-header">
            <TableRow>
              <TableHead>Header</TableHead>
            </TableRow>
          </TableHeader>
        </Table>
      )
      const thead = container.querySelector('thead')
      expect(thead).toHaveClass('custom-header')
    })
  })

  describe('TableBody', () => {
    test('should render tbody element', () => {
      const { container } = render(
        <Table>
          <TableBody>
            <TableRow>
              <TableCell>Data</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
      const tbody = container.querySelector('tbody')
      expect(tbody).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      const { container } = render(
        <Table>
          <TableBody className="custom-body">
            <TableRow>
              <TableCell>Data</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
      const tbody = container.querySelector('tbody')
      expect(tbody).toHaveClass('custom-body')
    })
  })

  describe('TableRow', () => {
    test('should render tr element', () => {
      const { container } = render(
        <Table>
          <TableBody>
            <TableRow>
              <TableCell>Data</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
      const row = container.querySelector('tr')
      expect(row).toBeInTheDocument()
    })

    test('should apply custom className', () => {
      const { container } = render(
        <Table>
          <TableBody>
            <TableRow className="custom-row">
              <TableCell>Data</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
      const row = container.querySelector('tr')
      expect(row).toHaveClass('custom-row')
    })
  })

  describe('TableHead', () => {
    test('should render th element', () => {
      render(
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Column Header</TableHead>
            </TableRow>
          </TableHeader>
        </Table>
      )
      const header = screen.getByRole('columnheader')
      expect(header).toBeInTheDocument()
      expect(header.textContent).toBe('Column Header')
    })

    test('should apply custom className', () => {
      render(
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="custom-head">Header</TableHead>
            </TableRow>
          </TableHeader>
        </Table>
      )
      const header = screen.getByRole('columnheader')
      expect(header).toHaveClass('custom-head')
    })
  })

  describe('TableCell', () => {
    test('should render td element', () => {
      render(
        <Table>
          <TableBody>
            <TableRow>
              <TableCell>Cell Content</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
      const cell = screen.getByRole('cell')
      expect(cell).toBeInTheDocument()
      expect(cell.textContent).toBe('Cell Content')
    })

    test('should apply custom className', () => {
      render(
        <Table>
          <TableBody>
            <TableRow>
              <TableCell className="custom-cell">Content</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
      const cell = screen.getByRole('cell')
      expect(cell).toHaveClass('custom-cell')
    })
  })

  describe('TableCaption', () => {
    test('should render caption element', () => {
      const { container } = render(
        <Table>
          <TableCaption>Table Caption</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Header</TableHead>
            </TableRow>
          </TableHeader>
        </Table>
      )
      const caption = container.querySelector('caption')
      expect(caption).toBeInTheDocument()
      expect(caption?.textContent).toBe('Table Caption')
    })

    test('should apply custom className', () => {
      const { container } = render(
        <Table>
          <TableCaption className="custom-caption">Caption</TableCaption>
        </Table>
      )
      const caption = container.querySelector('caption')
      expect(caption).toHaveClass('custom-caption')
    })
  })

  describe('Complete Table', () => {
    test('should render a complete table structure', () => {
      render(
        <Table>
          <TableCaption>A list of users</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>John Doe</TableCell>
              <TableCell>john@example.com</TableCell>
              <TableCell>Admin</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Jane Smith</TableCell>
              <TableCell>jane@example.com</TableCell>
              <TableCell>User</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )

      // Check structure
      expect(screen.getByRole('table')).toBeInTheDocument()
      expect(screen.getByText('A list of users')).toBeInTheDocument()

      // Check headers
      expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Email' })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Role' })).toBeInTheDocument()

      // Check data
      expect(screen.getByRole('cell', { name: 'John Doe' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'john@example.com' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'Admin' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'Jane Smith' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'jane@example.com' })).toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'User' })).toBeInTheDocument()
    })
  })
})