'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertCircle, CheckCircle, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

export default function SickNotesSyncPage() {
  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState<{
    message: string
    synced: number
    errors: number
    errorDetails?: string[]
  } | null>(null)

  const handleSync = async () => {
    try {
      setSyncing(true)
      setSyncResult(null)
      
      const response = await fetch('/api/sick-notes/sync-leave-requests', {
        method: 'POST',
        credentials: 'include'
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to sync sick notes')
      }
      
      const result = await response.json()
      setSyncResult(result)
    } catch (error) {
      console.error('Error syncing sick notes:', error)
      setSyncResult({
        message: `Error: ${(error as Error).message}`,
        synced: 0,
        errors: 1
      })
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Sick Notes Calendar Sync</h1>
        <p className="text-gray-600 mt-2">
          Synchronize existing sick notes to create approved leave requests that appear on the calendar
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <RefreshCw className="h-5 w-5 text-blue-600" />
            Sync Sick Notes to Calendar
          </CardTitle>
          <CardDescription>
            This tool will create approved sick leave requests for all existing sick notes that don't have 
            corresponding leave requests. This ensures that sick notes appear properly on the calendar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5" />
              <div className="space-y-2">
                <p className="text-sm font-medium text-yellow-800">Important Notes:</p>
                <ul className="text-sm text-yellow-700 space-y-1 list-disc list-inside">
                  <li>This operation is safe and will not create duplicate leave requests</li>
                  <li>Only sick notes without existing leave requests will be processed</li>
                  <li>The sync will create approved leave requests of type 'sick'</li>
                  <li>After syncing, sick notes will be visible on the calendar</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="flex gap-4">
            <Button 
              onClick={handleSync} 
              disabled={syncing}
              className="flex items-center gap-2"
            >
              {syncing ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Syncing...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Sync Sick Notes
                </>
              )}
            </Button>
          </div>

          {syncResult && (
            <div className="mt-6">
              <Card className={`${
                syncResult.errors > 0 && syncResult.synced === 0 
                  ? 'border-red-200 bg-red-50' 
                  : syncResult.errors > 0 
                    ? 'border-yellow-200 bg-yellow-50'
                    : 'border-green-200 bg-green-50'
              }`}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    {syncResult.errors > 0 && syncResult.synced === 0 ? (
                      <AlertCircle className="h-5 w-5 text-red-600" />
                    ) : syncResult.errors > 0 ? (
                      <AlertCircle className="h-5 w-5 text-yellow-600" />
                    ) : (
                      <CheckCircle className="h-5 w-5 text-green-600" />
                    )}
                    Sync Results
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className={`font-medium ${
                    syncResult.errors > 0 && syncResult.synced === 0 
                      ? 'text-red-700'
                      : syncResult.errors > 0 
                        ? 'text-yellow-700'
                        : 'text-green-700'
                  }`}>
                    {syncResult.message}
                  </p>
                  
                  <div className="flex gap-4">
                    <Badge variant="outline" className="bg-green-100 text-green-800 border-green-300">
                      {syncResult.synced} Synced
                    </Badge>
                    {syncResult.errors > 0 && (
                      <Badge variant="outline" className="bg-red-100 text-red-800 border-red-300">
                        {syncResult.errors} Errors
                      </Badge>
                    )}
                  </div>

                  {syncResult.errorDetails && syncResult.errorDetails.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-red-700">Error Details:</p>
                      <div className="bg-white rounded border p-3 max-h-40 overflow-y-auto">
                        <ul className="text-sm text-red-600 space-y-1">
                          {syncResult.errorDetails.map((error, index) => (
                            <li key={index} className="font-mono text-xs">{error}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How It Works</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h4 className="font-semibold text-gray-900">Before Sync</h4>
              <ul className="text-sm text-gray-600 space-y-2">
                <li>• Sick notes are uploaded to the system</li>
                <li>• Records are stored in sick_notes table</li>
                <li>• Calendar doesn't show sick absences</li>
                <li>• Only administrators can view sick notes</li>
              </ul>
            </div>
            <div className="space-y-3">
              <h4 className="font-semibold text-gray-900">After Sync</h4>
              <ul className="text-sm text-gray-600 space-y-2">
                <li>• Approved leave requests are created</li>
                <li>• Calendar displays sick leave periods</li>
                <li>• Better visibility for managers</li>
                <li>• Consistent leave tracking</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}