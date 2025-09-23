'use client'

import { useRouter } from 'next/navigation'
import { LeaveRequestForm } from '@/components/forms/leave-request-form'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

export default function NewRequestPage() {
  const router = useRouter()

  const handleSuccess = () => {
    router.push('/dashboard/requests')
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard/requests">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Requests
          </Link>
        </Button>
      </div>

      <div>
        <h1 className="text-3xl font-bold">Submit New Leave Request</h1>
        <p className="text-muted-foreground">
          Fill out the form below to request time off
        </p>
      </div>

      <div className="max-w-2xl">
        <LeaveRequestForm
          onSuccess={handleSuccess}
          onCancel={() => router.push('/dashboard/requests')}
        />
      </div>
    </div>
  )
}