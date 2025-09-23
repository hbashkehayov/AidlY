import React from 'react'
import { Document, Page, Text, View, StyleSheet, Font, Image } from '@react-pdf/renderer'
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
    borderBottom: '2px solid #366092',
    paddingBottom: 15,
  },
  logoSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logo: {
    width: 50,
    height: 50,
    marginRight: 10,
  },
  companyInfo: {
    flexDirection: 'column',
  },
  companyName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#366092',
    fontFamily: 'DejaVu Sans',
  },
  companySubtitle: {
    fontSize: 10,
    color: '#666666',
    fontFamily: 'DejaVu Sans',
  },
  documentNumber: {
    fontSize: 12,
    color: '#333333',
    fontFamily: 'DejaVu Sans',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333333',
    textAlign: 'center',
    marginBottom: 30,
    fontFamily: 'DejaVu Sans',
  },
  section: {
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    marginBottom: 8,
    alignItems: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: 'bold',
    minWidth: 150,
    fontFamily: 'DejaVu Sans',
  },
  value: {
    fontSize: 12,
    flex: 1,
    fontFamily: 'DejaVu Sans',
  },
  underline: {
    borderBottom: '1px solid #333333',
    paddingBottom: 2,
    minHeight: 15,
  },
  reasonBox: {
    border: '1px solid #333333',
    padding: 10,
    minHeight: 60,
    marginTop: 5,
  },
  signatureSection: {
    marginTop: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  signatureBox: {
    width: '30%',
    borderBottom: '1px solid #333333',
    textAlign: 'center',
    paddingBottom: 5,
    minHeight: 50,
  },
  signatureLabel: {
    fontSize: 10,
    marginTop: 5,
    textAlign: 'center',
    fontFamily: 'DejaVu Sans',
  },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 40,
    right: 40,
    textAlign: 'center',
    color: '#666666',
    fontSize: 8,
    fontFamily: 'DejaVu Sans',
  },
  approvalSection: {
    marginTop: 30,
    border: '1px solid #366092',
    padding: 15,
    backgroundColor: '#f8f9fa',
  },
  approvalTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#366092',
    marginBottom: 10,
    fontFamily: 'DejaVu Sans',
  },
  statusBadge: {
    padding: '5 10',
    borderRadius: 3,
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#ffffff',
    fontFamily: 'DejaVu Sans',
  },
  approved: {
    backgroundColor: '#28a745',
  },
  pending: {
    backgroundColor: '#ffc107',
    color: '#000000',
  },
  rejected: {
    backgroundColor: '#dc3545',
  },
  barcode: {
    position: 'absolute',
    bottom: 80,
    right: 40,
    fontSize: 8,
    color: '#666666',
    fontFamily: 'DejaVu Sans',
  }
});

interface LeaveRequestData {
  id: string;
  employeeName: string;
  employeeId: string;
  department: string;
  position: string;
  leaveType: string;
  startDate: Date;
  endDate: Date;
  workingDays: number;
  totalDays: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  submissionDate: Date;
  approvalDate?: Date;
  approverName?: string;
  remainingDays?: number;
  contactInfo?: string;
  emergencyContact?: string;
}

export const LeaveRequestPDF: React.FC<{ data: LeaveRequestData }> = ({ data }) => {
  const typeMapping: Record<string, string> = {
    'annual': 'Годишен отпуск',
    'sick': 'Болничен отпуск',
    'maternity': 'Майчинство',
    'paternity': 'Бащинство',
    'study': 'Учебен отпуск',
    'unpaid': 'Неплатен отпуск',
    'other': 'Друго'
  };

  const statusMapping: Record<string, string> = {
    'pending': 'В очакване',
    'approved': 'Одобрено',
    'rejected': 'Отхвърлено'
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'approved':
        return [styles.statusBadge, styles.approved];
      case 'rejected':
        return [styles.statusBadge, styles.rejected];
      default:
        return [styles.statusBadge, styles.pending];
    }
  };

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.logoSection}>
            <View style={styles.companyInfo}>
              <Text style={styles.companyName}>ABSENSIO</Text>
              <Text style={styles.companySubtitle}>Система за управление на отсъствията</Text>
            </View>
          </View>
          <View>
            <Text style={styles.documentNumber}>№ {data.id}</Text>
            <Text style={styles.documentNumber}>{formatBulgarianDate(new Date())}</Text>
          </View>
        </View>

        {/* Title */}
        <Text style={styles.title}>ЗАЯВЛЕНИЕ ЗА ОТПУСК</Text>

        {/* Employee Information */}
        <View style={styles.section}>
          <View style={styles.row}>
            <Text style={styles.label}>Име и фамилия:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{data.employeeName}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Служебен номер:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{data.employeeId}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Отдел/Дирекция:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{data.department}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Длъжност:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{data.position || 'Служител'}</Text>
            </View>
          </View>
        </View>

        {/* Leave Details */}
        <View style={styles.section}>
          <View style={styles.row}>
            <Text style={styles.label}>Вид отпуск:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{typeMapping[data.leaveType] || data.leaveType}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Начална дата:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{formatBulgarianDate(data.startDate)}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Крайна дата:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{formatBulgarianDate(data.endDate)}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Работни дни:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{data.workingDays} дни</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Общо календарни дни:</Text>
            <View style={[styles.value, styles.underline]}>
              <Text style={styles.value}>{data.totalDays} дни</Text>
            </View>
          </View>

          {data.remainingDays !== undefined && (
            <View style={styles.row}>
              <Text style={styles.label}>Оставащи дни отпуск:</Text>
              <View style={[styles.value, styles.underline]}>
                <Text style={styles.value}>{data.remainingDays} дни</Text>
              </View>
            </View>
          )}
        </View>

        {/* Contact Information */}
        {(data.contactInfo || data.emergencyContact) && (
          <View style={styles.section}>
            {data.contactInfo && (
              <View style={styles.row}>
                <Text style={styles.label}>Контакт по време на отпуск:</Text>
                <View style={[styles.value, styles.underline]}>
                  <Text style={styles.value}>{data.contactInfo}</Text>
                </View>
              </View>
            )}

            {data.emergencyContact && (
              <View style={styles.row}>
                <Text style={styles.label}>Аварийен контакт:</Text>
                <View style={[styles.value, styles.underline]}>
                  <Text style={styles.value}>{data.emergencyContact}</Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* Reason */}
        <View style={styles.section}>
          <Text style={styles.label}>Основание:</Text>
          <View style={styles.reasonBox}>
            <Text style={styles.value}>{data.reason || 'Годишен платен отпуск'}</Text>
          </View>
        </View>

        {/* Approval Section */}
        <View style={styles.approvalSection}>
          <Text style={styles.approvalTitle}>СТАТУС НА ЗАЯВЛЕНИЕТО</Text>
          
          <View style={styles.row}>
            <Text style={styles.label}>Статус:</Text>
            <View style={getStatusStyle(data.status)}>
              <Text>{statusMapping[data.status]}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Дата на подаване:</Text>
            <Text style={styles.value}>{formatBulgarianDate(data.submissionDate)}</Text>
          </View>

          {data.approvalDate && (
            <View style={styles.row}>
              <Text style={styles.label}>Дата на {data.status === 'approved' ? 'одобрение' : 'отхвърляне'}:</Text>
              <Text style={styles.value}>{formatBulgarianDate(data.approvalDate)}</Text>
            </View>
          )}

          {data.approverName && (
            <View style={styles.row}>
              <Text style={styles.label}>{data.status === 'approved' ? 'Одобрено от' : 'Отхвърлено от'}:</Text>
              <Text style={styles.value}>{data.approverName}</Text>
            </View>
          )}
        </View>

        {/* Signatures */}
        <View style={styles.signatureSection}>
          <View style={styles.signatureBox}>
            <Text style={styles.signatureLabel}>Подпис на заявителя</Text>
            <Text style={styles.signatureLabel}>{data.employeeName}</Text>
          </View>

          <View style={styles.signatureBox}>
            <Text style={styles.signatureLabel}>Подпис на ръководителя</Text>
            <Text style={styles.signatureLabel}>{data.approverName || '________________'}</Text>
          </View>

          <View style={styles.signatureBox}>
            <Text style={styles.signatureLabel}>Печат</Text>
          </View>
        </View>

        {/* Document verification barcode/QR area */}
        <Text style={styles.barcode}>
          Документ ID: {data.id} | Генериран: {new Date().toISOString()}
        </Text>

        {/* Footer */}
        <Text style={styles.footer}>
          Този документ е генериран автоматично от системата Absensio.
          © {new Date().getFullYear()} Absensio - Система за управление на отсъствията
        </Text>
      </Page>
    </Document>
  );
};

// Utility function to generate leave request PDF blob
export const generateLeaveRequestPDFBlob = async (data: LeaveRequestData): Promise<Blob> => {
  const { pdf } = await import('@react-pdf/renderer');
  const blob = await pdf(<LeaveRequestPDF data={data} />).toBlob();
  return blob;
};

export type { LeaveRequestData };