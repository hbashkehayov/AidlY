import React from 'react'
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer'

const styles = StyleSheet.create({
  page: {
    padding: 30,
    fontSize: 10,
    fontFamily: 'Helvetica'
  },
  header: {
    fontSize: 20,
    marginBottom: 10,
    color: '#1E40AF',
    fontWeight: 'bold'
  },
  subheader: {
    fontSize: 14,
    marginBottom: 15,
    marginTop: 20,
    color: '#374151',
    fontWeight: 'bold'
  },
  table: {
    marginTop: 10,
    marginBottom: 20
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#1E40AF',
    padding: 5
  },
  tableHeaderCell: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 9,
    flex: 1,
    textAlign: 'center'
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    padding: 5
  },
  tableCell: {
    flex: 1,
    fontSize: 8,
    textAlign: 'center'
  },
  summary: {
    marginBottom: 20,
    padding: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 5
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5
  },
  summaryLabel: {
    fontWeight: 'bold',
    fontSize: 10
  },
  summaryValue: {
    fontSize: 10
  },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 30,
    right: 30,
    fontSize: 8,
    color: '#6B7280',
    textAlign: 'center'
  }
})

interface ReportsPDFProps {
  data: {
    monthlyTrend: Array<{
      month: string
      approved: number
      rejected: number
      pending: number
    }>
    leaveByType: Array<{
      type: string
      count: number
      color: string
    }>
    allRequests: Array<{
      id: string
      type: string
      start_date: string
      end_date: string
      status: string
      working_days?: number
      profiles?: {
        full_name?: string
        email?: string
      }
    }>
    dateRange: {
      start: string
      end: string
    }
  }
}

export const ReportsPDFDocument = (data: ReportsPDFProps['data']) => {
  const totalRequests = data.allRequests.length
  const approvedCount = data.allRequests.filter(r => r.status === 'approved').length
  const rejectedCount = data.allRequests.filter(r => r.status === 'rejected').length
  const pendingCount = data.allRequests.filter(r => r.status === 'pending').length
  const totalCount = data.leaveByType.reduce((sum, item) => sum + item.count, 0)

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.header}>Leave Management Report</Text>
        <Text style={{ fontSize: 10, color: '#6B7280', marginBottom: 20 }}>
          Period: {new Date(data.dateRange.start).toLocaleDateString()} - {new Date(data.dateRange.end).toLocaleDateString()}
        </Text>

        <View style={styles.summary}>
          <Text style={styles.subheader}>Executive Summary</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Requests:</Text>
            <Text style={styles.summaryValue}>{totalRequests}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Approved:</Text>
            <Text style={[styles.summaryValue, { color: '#10B981' }]}>{approvedCount}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Rejected:</Text>
            <Text style={[styles.summaryValue, { color: '#EF4444' }]}>{rejectedCount}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Pending:</Text>
            <Text style={[styles.summaryValue, { color: '#F59E0B' }]}>{pendingCount}</Text>
          </View>
        </View>

        <Text style={styles.subheader}>Leave Distribution by Type</Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.tableHeaderCell}>Type</Text>
            <Text style={styles.tableHeaderCell}>Count</Text>
            <Text style={styles.tableHeaderCell}>Percentage</Text>
          </View>
          {data.leaveByType.map((item, index) => (
            <View key={index} style={styles.tableRow}>
              <Text style={styles.tableCell}>{item.type.charAt(0).toUpperCase() + item.type.slice(1)}</Text>
              <Text style={styles.tableCell}>{item.count}</Text>
              <Text style={styles.tableCell}>
                {totalCount > 0 ? `${((item.count / totalCount) * 100).toFixed(1)}%` : '0%'}
              </Text>
            </View>
          ))}
        </View>

        <Text style={styles.subheader}>Monthly Trend</Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.tableHeaderCell}>Month</Text>
            <Text style={styles.tableHeaderCell}>Approved</Text>
            <Text style={styles.tableHeaderCell}>Rejected</Text>
            <Text style={styles.tableHeaderCell}>Pending</Text>
          </View>
          {data.monthlyTrend.slice(0, 6).map((item, index) => (
            <View key={index} style={styles.tableRow}>
              <Text style={styles.tableCell}>{item.month}</Text>
              <Text style={[styles.tableCell, { color: '#10B981' }]}>{item.approved}</Text>
              <Text style={[styles.tableCell, { color: '#EF4444' }]}>{item.rejected}</Text>
              <Text style={[styles.tableCell, { color: '#F59E0B' }]}>{item.pending}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.footer}>
          Generated on {new Date().toLocaleDateString()} | Absensio Leave Management System
        </Text>
      </Page>

      <Page size="A4" style={styles.page}>
        <Text style={styles.header}>Detailed Leave Requests</Text>
        
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, { flex: 2 }]}>Employee</Text>
            <Text style={styles.tableHeaderCell}>Type</Text>
            <Text style={[styles.tableHeaderCell, { flex: 2 }]}>Period</Text>
            <Text style={styles.tableHeaderCell}>Days</Text>
            <Text style={styles.tableHeaderCell}>Status</Text>
          </View>
          {data.allRequests.slice(0, 30).map((request, index) => (
            <View key={index} style={styles.tableRow}>
              <Text style={[styles.tableCell, { flex: 2, fontSize: 7 }]}>
                {request.profiles?.full_name || 'N/A'}
              </Text>
              <Text style={[styles.tableCell, { fontSize: 7 }]}>
                {request.type.charAt(0).toUpperCase() + request.type.slice(1)}
              </Text>
              <Text style={[styles.tableCell, { flex: 2, fontSize: 7 }]}>
                {new Date(request.start_date).toLocaleDateString()} - {new Date(request.end_date).toLocaleDateString()}
              </Text>
              <Text style={[styles.tableCell, { fontSize: 7 }]}>
                {request.working_days || 0}
              </Text>
              <Text style={[
                styles.tableCell,
                { 
                  fontSize: 7,
                  color: request.status === 'approved' ? '#10B981' : 
                         request.status === 'rejected' ? '#EF4444' : '#F59E0B',
                  fontWeight: 'bold'
                }
              ]}>
                {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
              </Text>
            </View>
          ))}
        </View>

        {data.allRequests.length > 30 && (
          <Text style={{ fontSize: 8, color: '#6B7280', marginTop: 10 }}>
            ... and {data.allRequests.length - 30} more requests. Export to Excel for complete data.
          </Text>
        )}

        <Text style={styles.footer}>
          Generated on {new Date().toLocaleDateString()} | Absensio Leave Management System
        </Text>
      </Page>
    </Document>
  )
}