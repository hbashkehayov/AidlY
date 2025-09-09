'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useRouter } from 'next/navigation'

interface EmailTemplate {
  name: string
  description: string
}

export default function EmailTestPage() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const router = useRouter()

  useEffect(() => {
    fetchTemplates()
  }, [])

  const fetchTemplates = async () => {
    try {
      const response = await fetch('/api/test-email')
      if (!response.ok) {
        if (response.status === 403) {
          router.push('/dashboard')
          return
        }
        throw new Error('Failed to fetch templates')
      }
      const data = await response.json()
      setTemplates(data.templates)
    } catch (err) {
      setError('Failed to load email templates')
    }
  }

  const handleSendTestEmail = async () => {
    setIsLoading(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch('/api/test-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template: selectedTemplate,
          recipientEmail: recipientEmail || undefined,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send test email')
      }

      setMessage(data.message)
      // Clear form
      setSelectedTemplate('')
      setRecipientEmail('')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  const triggerScheduledJob = async (jobName: string) => {
    setIsLoading(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch('/api/trigger-scheduled-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ jobName }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to trigger scheduled job')
      }

      setMessage(`Successfully triggered ${jobName}`)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="container mx-auto py-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Email Template Testing</h1>
        <p className="text-gray-600">Test all email templates and scheduled jobs</p>
      </div>

      {/* Test Individual Templates */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Test Email Templates</CardTitle>
          <CardDescription>
            Send test emails to verify template rendering and delivery
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="template">Select Template</Label>
            <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
              <SelectTrigger>
                <SelectValue placeholder="Choose an email template" />
              </SelectTrigger>
              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={template.name} value={template.name}>
                    <div>
                      <div className="font-medium">{template.name}</div>
                      <div className="text-sm text-gray-500">{template.description}</div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Recipient Email (optional)</Label>
            <Input
              id="email"
              type="email"
              placeholder="Leave empty to send to your email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
            />
            <p className="text-sm text-gray-500">
              If not specified, the test email will be sent to your admin email address
            </p>
          </div>

          {message && (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg">
              {message}
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <Button
            onClick={handleSendTestEmail}
            disabled={!selectedTemplate || isLoading}
            className="w-full"
          >
            {isLoading ? 'Sending...' : 'Send Test Email'}
          </Button>
        </CardContent>
      </Card>

      {/* Trigger Scheduled Jobs */}
      <Card>
        <CardHeader>
          <CardTitle>Scheduled Email Jobs</CardTitle>
          <CardDescription>
            Manually trigger scheduled email jobs for testing
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border">
              <CardContent className="p-4">
                <h4 className="font-semibold mb-2">Daily Absence Report</h4>
                <p className="text-sm text-gray-600 mb-3">
                  Sends daily report of absent employees to managers
                </p>
                <p className="text-xs text-gray-500 mb-3">
                  Schedule: Daily at 8:00 AM
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => triggerScheduledJob('daily-absence-report')}
                  disabled={isLoading}
                  className="w-full"
                >
                  Trigger Now
                </Button>
              </CardContent>
            </Card>

            <Card className="border">
              <CardContent className="p-4">
                <h4 className="font-semibold mb-2">Upcoming Leave Reminder</h4>
                <p className="text-sm text-gray-600 mb-3">
                  Notifies team leaders about leaves starting in 3 days
                </p>
                <p className="text-xs text-gray-500 mb-3">
                  Schedule: Daily at 9:00 AM
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => triggerScheduledJob('upcoming-leave-reminder')}
                  disabled={isLoading}
                  className="w-full"
                >
                  Trigger Now
                </Button>
              </CardContent>
            </Card>

            <Card className="border">
              <CardContent className="p-4">
                <h4 className="font-semibold mb-2">Return to Work Reminder</h4>
                <p className="text-sm text-gray-600 mb-3">
                  Reminds employees about returning to work tomorrow
                </p>
                <p className="text-xs text-gray-500 mb-3">
                  Schedule: Daily at 5:00 PM
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => triggerScheduledJob('leave-ending-reminder')}
                  disabled={isLoading}
                  className="w-full"
                >
                  Trigger Now
                </Button>
              </CardContent>
            </Card>

            <Card className="border">
              <CardContent className="p-4">
                <h4 className="font-semibold mb-2">Leave Expiry Reminder</h4>
                <p className="text-sm text-gray-600 mb-3">
                  Warns about expiring annual leave days
                </p>
                <p className="text-xs text-gray-500 mb-3">
                  Schedule: Mondays in December at 10:00 AM
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => triggerScheduledJob('leave-expiring-reminder')}
                  disabled={isLoading}
                  className="w-full"
                >
                  Trigger Now
                </Button>
              </CardContent>
            </Card>

            <Card className="border">
              <CardContent className="p-4">
                <h4 className="font-semibold mb-2">Monthly Report</h4>
                <p className="text-sm text-gray-600 mb-3">
                  Sends monthly attendance report to all employees
                </p>
                <p className="text-xs text-gray-500 mb-3">
                  Schedule: 1st of each month at 9:00 AM
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => triggerScheduledJob('monthly-report')}
                  disabled={isLoading}
                  className="w-full"
                >
                  Trigger Now
                </Button>
              </CardContent>
            </Card>

            <Card className="border">
              <CardContent className="p-4">
                <h4 className="font-semibold mb-2">Attendance Reminder</h4>
                <p className="text-sm text-gray-600 mb-3">
                  Reminds employees to mark their attendance
                </p>
                <p className="text-xs text-gray-500 mb-3">
                  Schedule: Weekdays at 9:00 AM
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => triggerScheduledJob('attendance-reminder')}
                  disabled={isLoading}
                  className="w-full"
                >
                  Trigger Now
                </Button>
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}