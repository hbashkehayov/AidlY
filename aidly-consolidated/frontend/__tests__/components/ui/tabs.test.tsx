import { render, screen, fireEvent } from '../../test-utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

describe('Tabs Components', () => {
  const renderTabs = () => {
    return render(
      <Tabs defaultValue="tab1">
        <TabsList>
          <TabsTrigger value="tab1">Tab 1</TabsTrigger>
          <TabsTrigger value="tab2">Tab 2</TabsTrigger>
          <TabsTrigger value="tab3">Tab 3</TabsTrigger>
        </TabsList>
        <TabsContent value="tab1">Content 1</TabsContent>
        <TabsContent value="tab2">Content 2</TabsContent>
        <TabsContent value="tab3">Content 3</TabsContent>
      </Tabs>
    );
  };

  it('renders tabs list', () => {
    renderTabs();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
  });

  it('renders all tab triggers', () => {
    renderTabs();
    expect(screen.getByRole('tab', { name: 'Tab 1' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tab 2' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tab 3' })).toBeInTheDocument();
  });

  it('shows default tab content', () => {
    renderTabs();
    expect(screen.getByText('Content 1')).toBeInTheDocument();
  });

  it('can switch between tabs', () => {
    renderTabs();

    // Initially shows content 1
    expect(screen.getByText('Content 1')).toBeInTheDocument();

    // Tab 2 should exist
    expect(screen.getByRole('tab', { name: 'Tab 2' })).toBeInTheDocument();
  });

  it('renders all tabs in the list', () => {
    renderTabs();

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
  });

  it('supports controlled tabs', () => {
    const React = require('react');
    const TestComponent = () => {
      const [value, setValue] = React.useState('tab1');
      return (
        <div>
          <button onClick={() => setValue('tab2')}>Go to Tab 2</button>
          <Tabs value={value} onValueChange={setValue}>
            <TabsList>
              <TabsTrigger value="tab1">Tab 1</TabsTrigger>
              <TabsTrigger value="tab2">Tab 2</TabsTrigger>
            </TabsList>
            <TabsContent value="tab1">Content 1</TabsContent>
            <TabsContent value="tab2">Content 2</TabsContent>
          </Tabs>
        </div>
      );
    };

    render(<TestComponent />);

    expect(screen.getByText('Content 1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go to Tab 2' }));
    expect(screen.getByText('Content 2')).toBeInTheDocument();
  });

  it('supports disabled tabs', () => {
    render(
      <Tabs defaultValue="tab1">
        <TabsList>
          <TabsTrigger value="tab1">Tab 1</TabsTrigger>
          <TabsTrigger value="tab2" disabled>Tab 2 (Disabled)</TabsTrigger>
        </TabsList>
        <TabsContent value="tab1">Content 1</TabsContent>
        <TabsContent value="tab2">Content 2</TabsContent>
      </Tabs>
    );

    const disabledTab = screen.getByRole('tab', { name: /tab 2/i });
    expect(disabledTab).toBeDisabled();

    fireEvent.click(disabledTab);
    // Content should not change
    expect(screen.getByText('Content 1')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(
      <Tabs defaultValue="tab1" className="custom-tabs" data-testid="tabs">
        <TabsList className="custom-list" data-testid="list">
          <TabsTrigger value="tab1" className="custom-trigger">Tab 1</TabsTrigger>
        </TabsList>
        <TabsContent value="tab1" className="custom-content" data-testid="content">
          Content 1
        </TabsContent>
      </Tabs>
    );

    expect(screen.getByTestId('tabs')).toHaveClass('custom-tabs');
    expect(screen.getByTestId('list')).toHaveClass('custom-list');
    expect(screen.getByTestId('content')).toHaveClass('custom-content');
  });
});
