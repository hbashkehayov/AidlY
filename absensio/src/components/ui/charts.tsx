'use client'

import React from 'react'
import { cn } from '@/lib/utils'

// Line Chart Component
interface LineChartProps {
  data: Array<{
    month: string
    approved: number
    rejected: number
    pending: number
  }>
  className?: string
}

export function LineChart({ data, className }: LineChartProps) {
  console.log('LineChart data:', data)
  
  if (!data || data.length === 0) {
    return (
      <div className={cn("flex items-center justify-center h-64 text-gray-500", className)}>
        No data available
      </div>
    )
  }

  // Handle case where all values are 0
  const allValues = data.flatMap(d => [d.approved, d.rejected, d.pending])
  const maxValue = Math.max(...allValues, 1) // Ensure minimum of 1 to avoid division by 0
  const padding = 40
  const width = 800
  const height = 300

  const xStep = (width - 2 * padding) / (data.length - 1)
  const yScale = (height - 2 * padding) / maxValue

  const createPath = (values: number[]) => {
    return values
      .map((value, index) => {
        const x = padding + index * xStep
        const y = height - padding - (value * yScale)
        return `${index === 0 ? 'M' : 'L'} ${x} ${y}`
      })
      .join(' ')
  }

  return (
    <div className={cn("w-full", className)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-64">
        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
          <line
            key={ratio}
            x1={padding}
            y1={height - padding - (maxValue * ratio * yScale)}
            x2={width - padding}
            y2={height - padding - (maxValue * ratio * yScale)}
            stroke="#e5e7eb"
            strokeDasharray="2,2"
          />
        ))}

        {/* Lines */}
        <path
          d={createPath(data.map(d => d.approved))}
          fill="none"
          stroke="#10b981"
          strokeWidth="3"
          className="drop-shadow-sm"
        />
        <path
          d={createPath(data.map(d => d.rejected))}
          fill="none"
          stroke="#ef4444"
          strokeWidth="3"
          className="drop-shadow-sm"
        />
        <path
          d={createPath(data.map(d => d.pending))}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="3"
          className="drop-shadow-sm"
        />

        {/* Data points */}
        {data.map((item, index) => {
          const x = padding + index * xStep
          return (
            <g key={index}>
              <circle cx={x} cy={height - padding - (item.approved * yScale)} r="4" fill="#10b981" />
              <circle cx={x} cy={height - padding - (item.rejected * yScale)} r="4" fill="#ef4444" />
              <circle cx={x} cy={height - padding - (item.pending * yScale)} r="4" fill="#f59e0b" />
            </g>
          )
        })}

        {/* X-axis labels */}
        {data.map((item, index) => {
          const x = padding + index * xStep
          return (
            <text
              key={index}
              x={x}
              y={height - 10}
              textAnchor="middle"
              fontSize="12"
              fill="#6b7280"
            >
              {item.month}
            </text>
          )
        })}

        {/* Y-axis labels */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
          <text
            key={ratio}
            x={padding - 10}
            y={height - padding - (maxValue * ratio * yScale) + 4}
            textAnchor="end"
            fontSize="12"
            fill="#6b7280"
          >
            {Math.round(maxValue * ratio)}
          </text>
        ))}
      </svg>
      
      {/* Legend */}
      <div className="flex justify-center gap-6 mt-4">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-green-500"></div>
          <span className="text-sm text-gray-600">Approved</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-red-500"></div>
          <span className="text-sm text-gray-600">Rejected</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
          <span className="text-sm text-gray-600">Pending</span>
        </div>
      </div>
    </div>
  )
}

// Pie Chart Component
interface PieChartProps {
  data: Array<{
    type: string
    count: number
    color: string
  }>
  className?: string
}

export function PieChart({ data, className }: PieChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className={cn("flex items-center justify-center h-64 text-gray-500", className)}>
        No data available
      </div>
    )
  }

  const total = data.reduce((sum, item) => sum + item.count, 0)
  const size = 200
  const center = size / 2
  const radius = 80

  let cumulativeAngle = 0

  const slices = data.map((item) => {
    const angle = (item.count / total) * 360
    const startAngle = cumulativeAngle
    const endAngle = cumulativeAngle + angle
    
    cumulativeAngle += angle

    const largeArcFlag = angle > 180 ? 1 : 0
    
    const x1 = center + radius * Math.cos((startAngle * Math.PI) / 180)
    const y1 = center + radius * Math.sin((startAngle * Math.PI) / 180)
    const x2 = center + radius * Math.cos((endAngle * Math.PI) / 180)
    const y2 = center + radius * Math.sin((endAngle * Math.PI) / 180)

    const pathData = [
      `M ${center} ${center}`,
      `L ${x1} ${y1}`,
      `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}`,
      'Z'
    ].join(' ')

    return {
      ...item,
      pathData,
      percentage: ((item.count / total) * 100).toFixed(1),
      midAngle: (startAngle + endAngle) / 2
    }
  })

  return (
    <div className={cn("w-full", className)}>
      <div className="flex items-center justify-center">
        <svg width={size} height={size} className="drop-shadow-sm">
          {slices.map((slice, index) => (
            <path
              key={index}
              d={slice.pathData}
              fill={slice.color}
              stroke="white"
              strokeWidth="2"
              className="hover:opacity-80 transition-opacity"
            />
          ))}
          
          {/* Labels */}
          {slices.map((slice, index) => {
            const labelRadius = radius + 20
            const labelX = center + labelRadius * Math.cos((slice.midAngle * Math.PI) / 180)
            const labelY = center + labelRadius * Math.sin((slice.midAngle * Math.PI) / 180)
            
            return (
              <text
                key={`label-${index}`}
                x={labelX}
                y={labelY}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="12"
                fill="#374151"
                className="font-medium"
              >
                {slice.percentage}%
              </text>
            )
          })}
        </svg>
      </div>
      
      {/* Legend */}
      <div className="flex flex-wrap justify-center gap-4 mt-4">
        {data.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <div 
              className="w-3 h-3 rounded-full" 
              style={{ backgroundColor: item.color }}
            />
            <span className="text-sm text-gray-600">
              {item.type} ({item.count})
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

// Bar Chart Component
interface BarChartProps {
  data: Array<{
    name: string
    value: number
    color?: string
  }>
  className?: string
  vertical?: boolean
}

export function BarChart({ data, className, vertical = true }: BarChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className={cn("flex items-center justify-center h-64 text-gray-500", className)}>
        No data available
      </div>
    )
  }

  const maxValue = Math.max(...data.map(d => d.value))
  const padding = 60
  const width = 600
  const height = 300

  if (vertical) {
    const barWidth = (width - 2 * padding) / data.length - 10
    const yScale = (height - 2 * padding) / maxValue

    return (
      <div className={cn("w-full", className)}>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-64">
          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
            <line
              key={ratio}
              x1={padding}
              y1={height - padding - (maxValue * ratio * yScale)}
              x2={width - padding}
              y2={height - padding - (maxValue * ratio * yScale)}
              stroke="#e5e7eb"
              strokeDasharray="2,2"
            />
          ))}

          {/* Bars */}
          {data.map((item, index) => {
            const x = padding + index * ((width - 2 * padding) / data.length) + 5
            const barHeight = item.value * yScale
            const y = height - padding - barHeight

            return (
              <g key={index}>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  fill={item.color || '#3b82f6'}
                  className="hover:opacity-80 transition-opacity drop-shadow-sm"
                  rx="4"
                />
                <text
                  x={x + barWidth / 2}
                  y={y - 5}
                  textAnchor="middle"
                  fontSize="12"
                  fill="#374151"
                  className="font-medium"
                >
                  {item.value}
                </text>
              </g>
            )
          })}

          {/* X-axis labels */}
          {data.map((item, index) => {
            const x = padding + index * ((width - 2 * padding) / data.length) + ((width - 2 * padding) / data.length) / 2
            return (
              <text
                key={index}
                x={x}
                y={height - 10}
                textAnchor="middle"
                fontSize="12"
                fill="#6b7280"
              >
                {item.name}
              </text>
            )
          })}

          {/* Y-axis labels */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
            <text
              key={ratio}
              x={padding - 10}
              y={height - padding - (maxValue * ratio * yScale) + 4}
              textAnchor="end"
              fontSize="12"
              fill="#6b7280"
            >
              {Math.round(maxValue * ratio)}
            </text>
          ))}
        </svg>
      </div>
    )
  }

  // Horizontal bars (for team utilization)
  const barHeight = (height - 2 * padding) / data.length - 10
  const xScale = (width - 2 * padding - 120) / maxValue

  return (
    <div className={cn("w-full", className)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-64">
        {/* Bars */}
        {data.map((item, index) => {
          const y = padding + index * ((height - 2 * padding) / data.length) + 5
          const barWidth = item.value * xScale
          const x = padding + 120

          return (
            <g key={index}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                fill={item.color || '#3b82f6'}
                className="hover:opacity-80 transition-opacity drop-shadow-sm"
                rx="4"
              />
              <text
                x={padding + 110}
                y={y + barHeight / 2 + 4}
                textAnchor="end"
                fontSize="12"
                fill="#374151"
                className="font-medium"
              >
                {item.name}
              </text>
              <text
                x={x + barWidth + 5}
                y={y + barHeight / 2 + 4}
                fontSize="12"
                fill="#374151"
                className="font-medium"
              >
                {item.value}%
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}