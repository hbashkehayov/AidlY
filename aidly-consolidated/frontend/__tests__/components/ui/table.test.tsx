import { render, screen } from '../../test-utils';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

describe('Table Components', () => {
  const renderBasicTable = () => {
    return render(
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
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3}>Total: 2 users</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    );
  };

  it('renders table structure correctly', () => {
    renderBasicTable();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('renders table caption', () => {
    renderBasicTable();
    expect(screen.getByText('A list of users')).toBeInTheDocument();
  });

  it('renders table headers', () => {
    renderBasicTable();
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Email' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Role' })).toBeInTheDocument();
  });

  it('renders table body rows', () => {
    renderBasicTable();
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('john@example.com')).toBeInTheDocument();
    expect(screen.getByText('Jane Smith')).toBeInTheDocument();
  });

  it('renders table footer', () => {
    renderBasicTable();
    expect(screen.getByText('Total: 2 users')).toBeInTheDocument();
  });

  it('applies custom className to table', () => {
    render(
      <Table className="custom-table" data-testid="table">
        <TableBody>
          <TableRow>
            <TableCell>Cell</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );
    expect(screen.getByTestId('table')).toHaveClass('custom-table');
  });

  it('renders multiple rows correctly', () => {
    render(
      <Table>
        <TableBody>
          {[1, 2, 3, 4, 5].map((num) => (
            <TableRow key={num}>
              <TableCell>Row {num}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );

    expect(screen.getByText('Row 1')).toBeInTheDocument();
    expect(screen.getByText('Row 5')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(5);
  });

  it('supports clickable rows', () => {
    const handleClick = jest.fn();
    render(
      <Table>
        <TableBody>
          <TableRow onClick={handleClick} className="cursor-pointer">
            <TableCell>Clickable Row</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );

    const row = screen.getByRole('row');
    row.click();
    expect(handleClick).toHaveBeenCalled();
  });
});
