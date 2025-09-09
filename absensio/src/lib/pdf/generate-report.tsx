import React from 'react'
import { Document, Page, Text, View, StyleSheet, PDFDownloadLink, Font, Image } from '@react-pdf/renderer'
import { formatBulgarianDate } from '@/lib/utils/working-days'

// Register fonts for Bulgarian text support
Font.register({
  family: 'DejaVu Sans',
  fonts: [
    {
      src: 'https://fonts.cdnfonts.com/s/32508/DejaVuSans.woff',
    },
    {
      src: 'https://fonts.cdnfonts.com/s/32508/DejaVuSans-Bold.woff',
      fontWeight: 'bold',
    },
  ],
});

const styles = StyleSheet.create({
  page: {
    flexDirection: 'column',
    backgroundColor: '#ffffff',
    padding: 40,
    fontFamily: 'DejaVu Sans',
  },
  header: {
    marginBottom: 20,
    borderBottom: '2px solid #366092',
    paddingBottom: 10,
    alignItems: 'center',
  },
  logo: {
    width: 60,
    height: 60,
    marginBottom: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333333',
    textAlign: 'center',
    fontFamily: 'DejaVu Sans',
  },
  subtitle: {
    fontSize: 14,
    color: '#666666',
    marginTop: 5,
    textAlign: 'center',
    fontFamily: 'DejaVu Sans',
  },
  section: {
    margin: 10,
    padding: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#366092',
    fontFamily: 'DejaVu Sans',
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
    fontFamily: 'DejaVu Sans',
  },
  tableHeaderCell: {
    flex: 1,
    padding: 5,
    fontSize: 10,
    fontWeight: 'bold',
    fontFamily: 'DejaVu Sans',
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

export const AttendanceReport: React.FC<{ data: ReportData }> = ({ data }) => {
  const statusMapping: Record<string, string> = {
    'present': 'Присъстващ',
    'absent': 'Отсъстващ',
    'late': 'Закъснение',
    'leave': 'В отпуск'
  };

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Справка за посещаемост</Text>
          <Text style={styles.subtitle}>Генерирано на {formatBulgarianDate(new Date())}</Text>
        </View>

        {/* Employee Information */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Информация за служител</Text>
          <View style={{ marginBottom: 5 }}>
            <Text style={{ fontSize: 12, fontFamily: 'DejaVu Sans' }}>Име: {data.employeeName}</Text>
          </View>
          <View style={{ marginBottom: 5 }}>
            <Text style={{ fontSize: 12, fontFamily: 'DejaVu Sans' }}>Идентификатор: {data.employeeId}</Text>
          </View>
          <View style={{ marginBottom: 5 }}>
            <Text style={{ fontSize: 12, fontFamily: 'DejaVu Sans' }}>Отдел: {data.department}</Text>
          </View>
          <View style={{ marginBottom: 5 }}>
            <Text style={{ fontSize: 12, fontFamily: 'DejaVu Sans' }}>Период: {data.period}</Text>
          </View>
        </View>

        {/* Summary */}
        <View style={[styles.section, styles.summary]}>
          <Text style={styles.sectionTitle}>Обобщение</Text>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { fontFamily: 'DejaVu Sans' }]}>Общо дни:</Text>
            <Text style={styles.summaryValue}>{data.summary.totalDays}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { fontFamily: 'DejaVu Sans' }]}>Присъстващи дни:</Text>
            <Text style={styles.summaryValue}>{data.summary.presentDays}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { fontFamily: 'DejaVu Sans' }]}>Отсъстващи дни:</Text>
            <Text style={styles.summaryValue}>{data.summary.absentDays}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { fontFamily: 'DejaVu Sans' }]}>Дни със закъснение:</Text>
            <Text style={styles.summaryValue}>{data.summary.lateDays}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { fontFamily: 'DejaVu Sans' }]}>Дни в отпуск:</Text>
            <Text style={styles.summaryValue}>{data.summary.leaveDays}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { fontFamily: 'DejaVu Sans' }]}>Общо часове:</Text>
            <Text style={styles.summaryValue}>{data.summary.totalHours}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { fontFamily: 'DejaVu Sans' }]}>Средно часове/ден:</Text>
            <Text style={styles.summaryValue}>{data.summary.averageHours}</Text>
          </View>
        </View>

        {/* Attendance Details */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Детайли за посещаемост</Text>
          <View style={styles.table}>
            {/* Table Header */}
            <View style={[styles.tableRow, styles.tableHeader]}>
              <Text style={styles.tableHeaderCell}>Дата</Text>
              <Text style={styles.tableHeaderCell}>Влизане</Text>
              <Text style={styles.tableHeaderCell}>Излизане</Text>
              <Text style={styles.tableHeaderCell}>Статус</Text>
              <Text style={styles.tableHeaderCell}>Часове</Text>
            </View>
            
            {/* Table Rows */}
            {data.attendanceData.map((item, index) => (
              <View key={index} style={styles.tableRow}>
                <Text style={styles.tableCell}>{item.date}</Text>
                <Text style={styles.tableCell}>{item.checkIn}</Text>
                <Text style={styles.tableCell}>{item.checkOut}</Text>
                <Text style={styles.tableCell}>{statusMapping[item.status] || item.status}</Text>
                <Text style={styles.tableCell}>{item.hours}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Footer */}
        <Text style={[styles.footer, { fontFamily: 'DejaVu Sans' }]}>
          © {new Date().getFullYear()} Absensio - Система за управление на отсъствията
        </Text>
      </Page>
    </Document>
  );
};

// Component to trigger PDF download
export const DownloadPDFButton: React.FC<{ 
  data: ReportData, 
  fileName?: string,
  buttonText?: string,
  className?: string 
}> = ({ 
  data, 
  fileName = 'spravka-poseshchaemost.pdf',
  buttonText = 'Изтегли PDF',
  className = ''
}) => (
  <PDFDownloadLink 
    document={<AttendanceReport data={data} />} 
    fileName={fileName}
    className={className}
  >
    {({ blob, url, loading, error }) => 
      loading ? 'Генериране на PDF...' : buttonText
    }
  </PDFDownloadLink>
)

// Utility function to generate PDF blob
export const generatePDFBlob = async (data: ReportData): Promise<Blob> => {
  const { pdf } = await import('@react-pdf/renderer')
  const blob = await pdf(<AttendanceReport data={data} />).toBlob()
  return blob
}