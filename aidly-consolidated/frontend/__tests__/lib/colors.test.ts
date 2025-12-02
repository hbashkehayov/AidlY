/**
 * @jest-environment jsdom
 */
import {
  priorityColors,
  statusColors,
  getPriorityColor,
  getStatusColor,
  getPriorityLabel,
  getStatusLabel,
  getPriorityChartColor,
  getAllPriorityChartColors,
} from '@/lib/colors';

describe('priorityColors', () => {
  it('has all priority levels', () => {
    expect(priorityColors).toHaveProperty('low');
    expect(priorityColors).toHaveProperty('medium');
    expect(priorityColors).toHaveProperty('high');
    expect(priorityColors).toHaveProperty('urgent');
  });

  it('each priority has required properties', () => {
    const requiredProps = ['bg', 'bgDark', 'text', 'textDark', 'border', 'borderDark', 'dot', 'chart'];
    Object.values(priorityColors).forEach(priority => {
      requiredProps.forEach(prop => {
        expect(priority).toHaveProperty(prop);
      });
    });
  });
});

describe('statusColors', () => {
  it('has all status types', () => {
    expect(statusColors).toHaveProperty('open');
    expect(statusColors).toHaveProperty('pending');
    expect(statusColors).toHaveProperty('resolved');
    expect(statusColors).toHaveProperty('closed');
    expect(statusColors).toHaveProperty('new');
    expect(statusColors).toHaveProperty('cancelled');
    expect(statusColors).toHaveProperty('on_hold');
  });

  it('each status has required properties', () => {
    const requiredProps = ['bg', 'bgDark', 'text', 'textDark', 'border', 'borderDark', 'dot', 'chart'];
    Object.values(statusColors).forEach(status => {
      requiredProps.forEach(prop => {
        expect(status).toHaveProperty(prop);
      });
    });
  });
});

describe('getPriorityColor', () => {
  it('returns correct color for low priority', () => {
    const color = getPriorityColor('low');
    expect(color).toEqual(priorityColors.low);
  });

  it('returns correct color for medium priority', () => {
    const color = getPriorityColor('medium');
    expect(color).toEqual(priorityColors.medium);
  });

  it('returns correct color for high priority', () => {
    const color = getPriorityColor('high');
    expect(color).toEqual(priorityColors.high);
  });

  it('returns correct color for urgent priority', () => {
    const color = getPriorityColor('urgent');
    expect(color).toEqual(priorityColors.urgent);
  });

  it('is case insensitive', () => {
    expect(getPriorityColor('LOW')).toEqual(priorityColors.low);
    expect(getPriorityColor('High')).toEqual(priorityColors.high);
    expect(getPriorityColor('URGENT')).toEqual(priorityColors.urgent);
  });

  it('returns medium for unknown priority', () => {
    expect(getPriorityColor('unknown')).toEqual(priorityColors.medium);
    expect(getPriorityColor('')).toEqual(priorityColors.medium);
  });
});

describe('getStatusColor', () => {
  it('returns correct color for open status', () => {
    expect(getStatusColor('open')).toEqual(statusColors.open);
  });

  it('returns correct color for pending status', () => {
    expect(getStatusColor('pending')).toEqual(statusColors.pending);
  });

  it('returns correct color for resolved status', () => {
    expect(getStatusColor('resolved')).toEqual(statusColors.resolved);
  });

  it('returns correct color for closed status', () => {
    expect(getStatusColor('closed')).toEqual(statusColors.closed);
  });

  it('returns correct color for on_hold status', () => {
    expect(getStatusColor('on_hold')).toEqual(statusColors.on_hold);
  });

  it('is case insensitive', () => {
    expect(getStatusColor('OPEN')).toEqual(statusColors.open);
    expect(getStatusColor('Pending')).toEqual(statusColors.pending);
  });

  it('returns open for unknown status', () => {
    expect(getStatusColor('unknown')).toEqual(statusColors.open);
  });
});

describe('getPriorityLabel', () => {
  it('capitalizes first letter', () => {
    expect(getPriorityLabel('low')).toBe('Low');
    expect(getPriorityLabel('medium')).toBe('Medium');
    expect(getPriorityLabel('high')).toBe('High');
    expect(getPriorityLabel('urgent')).toBe('Urgent');
  });

  it('handles already capitalized input', () => {
    expect(getPriorityLabel('Low')).toBe('Low');
    expect(getPriorityLabel('HIGH')).toBe('HIGH');
  });

  it('handles empty string', () => {
    expect(getPriorityLabel('')).toBe('');
  });
});

describe('getStatusLabel', () => {
  it('converts to title case', () => {
    expect(getStatusLabel('open')).toBe('Open');
    expect(getStatusLabel('pending')).toBe('Pending');
    expect(getStatusLabel('resolved')).toBe('Resolved');
  });

  it('converts snake_case to Title Case', () => {
    expect(getStatusLabel('on_hold')).toBe('On Hold');
    expect(getStatusLabel('in_progress')).toBe('In Progress');
  });

  it('handles empty string', () => {
    expect(getStatusLabel('')).toBe('');
  });

  it('handles single word', () => {
    expect(getStatusLabel('new')).toBe('New');
  });
});

describe('getPriorityChartColor', () => {
  it('returns chart color for low priority', () => {
    expect(getPriorityChartColor('low')).toBe(priorityColors.low.chart);
  });

  it('returns chart color for medium priority', () => {
    expect(getPriorityChartColor('medium')).toBe(priorityColors.medium.chart);
  });

  it('returns chart color for high priority', () => {
    expect(getPriorityChartColor('high')).toBe(priorityColors.high.chart);
  });

  it('returns chart color for urgent priority', () => {
    expect(getPriorityChartColor('urgent')).toBe(priorityColors.urgent.chart);
  });

  it('is case insensitive', () => {
    expect(getPriorityChartColor('LOW')).toBe(priorityColors.low.chart);
  });

  it('returns medium chart color for unknown priority', () => {
    expect(getPriorityChartColor('unknown')).toBe(priorityColors.medium.chart);
  });
});

describe('getAllPriorityChartColors', () => {
  it('returns array of all priority chart colors', () => {
    const colors = getAllPriorityChartColors();
    expect(colors).toHaveLength(4);
    expect(colors).toContain(priorityColors.low.chart);
    expect(colors).toContain(priorityColors.medium.chart);
    expect(colors).toContain(priorityColors.high.chart);
    expect(colors).toContain(priorityColors.urgent.chart);
  });

  it('returns colors in correct order (low to urgent)', () => {
    const colors = getAllPriorityChartColors();
    expect(colors[0]).toBe(priorityColors.low.chart);
    expect(colors[1]).toBe(priorityColors.medium.chart);
    expect(colors[2]).toBe(priorityColors.high.chart);
    expect(colors[3]).toBe(priorityColors.urgent.chart);
  });
});
