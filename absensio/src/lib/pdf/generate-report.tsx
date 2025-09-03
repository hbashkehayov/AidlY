import React from 'react'
import { Document, Page, Text, View, StyleSheet, PDFDownloadLink, Font, Image } from '@react-pdf/renderer'

// Register fonts if needed
// Font.register({
//   family: 'Roboto',
//   src: 'path/to/font.ttf'
// })

const styles = StyleSheet.create({
  page: {
    flexDirection: 'column',
    backgroundColor: '#ffffff',
    padding: 40,
  },
  header: {
    marginBottom: 20,
    borderBottom: '2px solid #0070f3',
    paddingBottom: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333333',
  },
  subtitle: {
    fontSize: 14,
    color: '#666666',
    marginTop: 5,
  },
  section: {
    margin: 10,
    padding: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#0070f3',
  },
  table: {
    display: 'flex',
    width: 'auto',
    borderStyle: 'solid',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginBottom: 10,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    minHeight: 30,
    alignItems: 'center',
  },
  tableHeader: {
    backgroundColor: '#f5f5f5',
  },
  tableCell: {
    flex: 1,
    padding: 5,
    fontSize: 10,
  },
  tableHeaderCell: {
    flex: 1,
    padding: 5,
    fontSize: 10,
    fontWeight: 'bold',
  },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 40,
    right: 40,
    textAlign: 'center',
    color: '#666666',
    fontSize: 10,
  },
  summary: {
    backgroundColor: '#f0f9ff',
    padding: 15,
    marginBottom: 20,
    borderRadius: 5,
  },
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#666666',
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#333333',
  },
})

interface AttendanceData {
  date: string
  checkIn: string
  checkOut: string
  status: string
  hours: string
}

interface ReportData {
  employeeName: string
  employeeId: string
  department: string
  period: string
  attendanceData: AttendanceData[]
  summary: {
    totalDays: number
    presentDays: number
    absentDays: number
    lateDays: number
    leaveDays: number
    totalHours: string
    averageHours: string
  }
}

export const AttendanceReport: React.FC<{ data: ReportData }> = ({ data }) => (
  <Document>
    <Page size="A4" style={styles.page}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Attendance Report</Text>
        <Text style={styles.subtitle}>Generated on {new Date().toLocaleDateString()}</Text>
      </View>

      {/* Employee Information */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Employee Information</Text>
        <View style={{ marginBottom: 5 }}>
          <Text style={{ fontSize: 12 }}>Name: {data.employeeName}</Text>
        </View>
        <View style={{ marginBottom: 5 }}>
          <Text style={{ fontSize: 12 }}>ID: {data.employeeId}</Text>
        </View>
        <View style={{ marginBottom: 5 }}>
          <Text style={{ fontSize: 12 }}>Department: {data.department}</Text>
        </View>
        <View style={{ marginBottom: 5 }}>
          <Text style={{ fontSize: 12 }}>Period: {data.period}</Text>
        </View>
      </View>

      {/* Summary */}
      <View style={[styles.section, styles.summary]}>
        <Text style={styles.sectionTitle}>Summary</Text>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Total Days:</Text>
          <Text style={styles.summaryValue}>{data.summary.totalDays}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Present Days:</Text>
          <Text style={styles.summaryValue}>{data.summary.presentDays}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Absent Days:</Text>
          <Text style={styles.summaryValue}>{data.summary.absentDays}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Late Days:</Text>
          <Text style={styles.summaryValue}>{data.summary.lateDays}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Leave Days:</Text>
          <Text style={styles.summaryValue}>{data.summary.leaveDays}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Total Hours:</Text>
          <Text style={styles.summaryValue}>{data.summary.totalHours}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Average Hours/Day:</Text>
          <Text style={styles.summaryValue}>{data.summary.averageHours}</Text>
        </View>
      </View>

      {/* Attendance Details */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Attendance Details</Text>
        <View style={styles.table}>
          {/* Table Header */}
          <View style={[styles.tableRow, styles.tableHeader]}>
            <Text style={styles.tableHeaderCell}>Date</Text>
            <Text style={styles.tableHeaderCell}>Check In</Text>
            <Text style={styles.tableHeaderCell}>Check Out</Text>
            <Text style={styles.tableHeaderCell}>Status</Text>
            <Text style={styles.tableHeaderCell}>Hours</Text>
          </View>
          
          {/* Table Rows */}
          {data.attendanceData.map((item, index) => (
            <View key={index} style={styles.tableRow}>
              <Text style={styles.tableCell}>{item.date}</Text>
              <Text style={styles.tableCell}>{item.checkIn}</Text>
              <Text style={styles.tableCell}>{item.checkOut}</Text>
              <Text style={styles.tableCell}>{item.status}</Text>
              <Text style={styles.tableCell}>{item.hours}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Footer */}
      <Text style={styles.footer}>
        © {new Date().getFullYear()} Absensio - Attendance Management System
      </Text>
    </Page>
  </Document>
)

// Component to trigger PDF download
export const DownloadPDFButton: React.FC<{ 
  data: ReportData, 
  fileName?: string,
  buttonText?: string,
  className?: string 
}> = ({ 
  data, 
  fileName = 'attendance-report.pdf',
  buttonText = 'Download PDF',
  className = ''
}) => (
  <PDFDownloadLink 
    document={<AttendanceReport data={data} />} 
    fileName={fileName}
    className={className}
  >
    {({ blob, url, loading, error }) => 
      loading ? 'Generating PDF...' : buttonText
    }
  </PDFDownloadLink>
)

// Utility function to generate PDF blob
export const generatePDFBlob = async (data: ReportData): Promise<Blob> => {
  const { pdf } = await import('@react-pdf/renderer')
  const blob = await pdf(<AttendanceReport data={data} />).toBlob()
  return blob
}