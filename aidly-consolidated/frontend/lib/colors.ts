/**
 * Centralized color configuration for AidlY
 *
 * Priority colors: Progressive "heat" scale
 * - Low → Green (calm, safe, not pressing)
 * - Medium → Yellow (caution, needs attention)
 * - High → Orange (warning, should be handled soon)
 * - Urgent → Red (critical, top of the pile)
 *
 * Status colors: Workflow-oriented (cooler colors)
 * - Open → Blue (active, in progress, "we're on it")
 * - Pending → Yellow/Amber (waiting, customer action needed)
 * - Resolved → Green (done, looks good, positive closure)
 * - Closed → Gray (inactive, archived, conversation over)
 */

export const priorityColors = {
  low: {
    bg: 'bg-emerald-50/80',
    bgDark: 'dark:bg-emerald-900/20',
    text: 'text-emerald-700',
    textDark: 'dark:text-emerald-300',
    border: 'border-emerald-200/60',
    borderDark: 'dark:border-emerald-700/40',
    dot: 'bg-emerald-400',
    // For charts - green
    chart: '#22c55e',
    chartOpacity: 'rgba(34, 197, 94, 0.7)',
  },
  medium: {
    bg: 'bg-amber-50/80',
    bgDark: 'dark:bg-amber-900/20',
    text: 'text-amber-700',
    textDark: 'dark:text-amber-300',
    border: 'border-amber-200/60',
    borderDark: 'dark:border-amber-700/40',
    dot: 'bg-amber-400',
    // For charts - yellow
    chart: '#eab308',
    chartOpacity: 'rgba(234, 179, 8, 0.7)',
  },
  high: {
    bg: 'bg-orange-50/80',
    bgDark: 'dark:bg-orange-900/20',
    text: 'text-orange-700',
    textDark: 'dark:text-orange-300',
    border: 'border-orange-200/60',
    borderDark: 'dark:border-orange-700/40',
    dot: 'bg-orange-400',
    // For charts - orange
    chart: '#f97316',
    chartOpacity: 'rgba(249, 115, 22, 0.7)',
  },
  urgent: {
    bg: 'bg-rose-50/80',
    bgDark: 'dark:bg-rose-900/20',
    text: 'text-rose-700',
    textDark: 'dark:text-rose-300',
    border: 'border-rose-200/60',
    borderDark: 'dark:border-rose-700/40',
    dot: 'bg-rose-400',
    // For charts - red
    chart: '#ef4444',
    chartOpacity: 'rgba(239, 68, 68, 0.7)',
  },
} as const;

export const statusColors = {
  open: {
    bg: 'bg-sky-50/80',
    bgDark: 'dark:bg-sky-900/20',
    text: 'text-sky-700',
    textDark: 'dark:text-sky-300',
    border: 'border-sky-200/60',
    borderDark: 'dark:border-sky-700/40',
    dot: 'bg-sky-400',
    // For charts - pastel sky blue
    chart: '#BAE6FD',
    chartOpacity: 'rgba(186, 230, 253, 0.7)',
  },
  pending: {
    bg: 'bg-amber-50/80',
    bgDark: 'dark:bg-amber-900/20',
    text: 'text-amber-700',
    textDark: 'dark:text-amber-300',
    border: 'border-amber-200/60',
    borderDark: 'dark:border-amber-700/40',
    dot: 'bg-amber-400',
    // For charts - pastel cream
    chart: '#FDE68A',
    chartOpacity: 'rgba(253, 230, 138, 0.7)',
  },
  resolved: {
    bg: 'bg-teal-50/80',
    bgDark: 'dark:bg-teal-900/20',
    text: 'text-teal-700',
    textDark: 'dark:text-teal-300',
    border: 'border-teal-200/60',
    borderDark: 'dark:border-teal-700/40',
    dot: 'bg-teal-400',
    // For charts - pastel mint
    chart: '#99F6E4',
    chartOpacity: 'rgba(153, 246, 228, 0.7)',
  },
  closed: {
    bg: 'bg-slate-50/80',
    bgDark: 'dark:bg-slate-800/20',
    text: 'text-slate-600',
    textDark: 'dark:text-slate-400',
    border: 'border-slate-200/60',
    borderDark: 'dark:border-slate-600/40',
    dot: 'bg-slate-400',
    // For charts - pastel gray
    chart: '#CBD5E1',
    chartOpacity: 'rgba(203, 213, 225, 0.7)',
  },
  new: {
    bg: 'bg-violet-50/80',
    bgDark: 'dark:bg-violet-900/20',
    text: 'text-violet-700',
    textDark: 'dark:text-violet-300',
    border: 'border-violet-200/60',
    borderDark: 'dark:border-violet-700/40',
    dot: 'bg-violet-400',
    // For charts - pastel lavender
    chart: '#DDD6FE',
    chartOpacity: 'rgba(221, 214, 254, 0.7)',
  },
  cancelled: {
    bg: 'bg-pink-50/80',
    bgDark: 'dark:bg-pink-900/20',
    text: 'text-pink-700',
    textDark: 'dark:text-pink-300',
    border: 'border-pink-200/60',
    borderDark: 'dark:border-pink-700/40',
    dot: 'bg-pink-400',
    // For charts - pastel pink
    chart: '#FBCFE8',
    chartOpacity: 'rgba(251, 207, 232, 0.7)',
  },
  on_hold: {
    bg: 'bg-indigo-50/80',
    bgDark: 'dark:bg-indigo-900/20',
    text: 'text-indigo-700',
    textDark: 'dark:text-indigo-300',
    border: 'border-indigo-200/60',
    borderDark: 'dark:border-indigo-700/40',
    dot: 'bg-indigo-400',
    // For charts - pastel periwinkle
    chart: '#C7D2FE',
    chartOpacity: 'rgba(199, 210, 254, 0.7)',
  },
} as const;

export type Priority = keyof typeof priorityColors;
export type Status = keyof typeof statusColors;

/**
 * Get priority color configuration
 */
export function getPriorityColor(priority: string | undefined | null) {
  if (!priority) return priorityColors.medium;
  const key = priority.toLowerCase() as Priority;
  return priorityColors[key] || priorityColors.medium;
}

/**
 * Get status color configuration
 */
export function getStatusColor(status: string | undefined | null) {
  if (!status) return statusColors.open;
  const key = status.toLowerCase() as Status;
  return statusColors[key] || statusColors.open;
}

/**
 * Get priority label
 */
export function getPriorityLabel(priority: string | undefined | null): string {
  if (!priority) return 'Medium';
  return priority.charAt(0).toUpperCase() + priority.slice(1);
}

/**
 * Get status label
 */
export function getStatusLabel(status: string | undefined | null): string {
  if (!status) return 'Open';
  // Convert snake_case to Title Case
  return status
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Get chart color for priority
 */
export function getPriorityChartColor(priority: string | undefined | null): string {
  if (!priority) return priorityColors.medium.chart;
  const key = priority.toLowerCase() as Priority;
  return priorityColors[key]?.chart || priorityColors.medium.chart;
}

/**
 * Get priority colors for charts (returns array of all priority colors)
 */
export function getAllPriorityChartColors(): string[] {
  return [
    priorityColors.low.chart,
    priorityColors.medium.chart,
    priorityColors.high.chart,
    priorityColors.urgent.chart,
  ];
}
