'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function TestConnection() {
  const [connected, setConnected] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  
  useEffect(() => {
    const supabase = createClient()
    
    // Test connection with more detailed error info
    supabase.from('teams').select('count').then(({ data, error }) => {
      console.log('Supabase response:', { data, error })
      if (error) {
        setError(error.message)
        setConnected(false)
      } else {
        setConnected(true)
      }
    })
  }, [])
  
  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">Supabase Connection Test</h1>
      
      <div className="mb-4">
        <p><strong>Project URL:</strong> {process.env.NEXT_PUBLIC_SUPABASE_URL}</p>
        <p><strong>Anon Key:</strong> {process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.substring(0, 20)}...</p>
      </div>
      
      {connected === null && <p className="text-blue-500">Testing connection...</p>}
      {connected === true && <p className="text-green-500 font-semibold">✅ Connected successfully!</p>}
      {connected === false && (
        <div>
          <p className="text-red-500 font-semibold">❌ Connection failed</p>
          {error && (
            <div className="mt-2 p-2 bg-red-100 border border-red-300 rounded">
              <p className="text-sm text-red-700"><strong>Error:</strong> {error}</p>
            </div>
          )}
        </div>
      )}
      
      <div className="mt-8 p-4 bg-gray-100 rounded">
        <h2 className="font-semibold mb-2">Troubleshooting Steps:</h2>
        <ol className="list-decimal list-inside text-sm space-y-1">
          <li>Check if the migration ran successfully in Supabase SQL Editor</li>
          <li>Verify the teams table exists in your database</li>
          <li>Check Row Level Security settings</li>
          <li>Restart the dev server after env changes</li>
        </ol>
      </div>
    </div>
  )
}