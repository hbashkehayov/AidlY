'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, Mail, Lock, AlertCircle, User } from 'lucide-react'
import { toast } from 'sonner'

type AuthMode = 'login' | 'register' | 'reset'

export default function AuthPage() {
  const router = useRouter()
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)

  const supabase = createClient()

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email)
  }

  const validateSoftartDomain = (email: string): boolean => {
    return email.toLowerCase().endsWith('@softart.bg')
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!email || !password) {
      toast.error('Please fill in all fields')
      return
    }

    if (!validateEmail(email)) {
      toast.error('Please enter a valid email address')
      return
    }

    setLoading(true)

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          toast.error('Invalid email or password')
        } else if (error.message.includes('Email not confirmed')) {
          toast.error('Please verify your email before logging in')
        } else {
          toast.error('An error occurred during login. Please try again.')
        }
        return
      }

      if (data.user) {
        toast.success('Successfully signed in!')
        // Redirect to dashboard after a short delay to show the toast
        setTimeout(() => {
          router.push('/dashboard')
          router.refresh()
        }, 500)
      }
    } catch (err) {
      toast.error('An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!email || !password || !fullName) {
      toast.error('Please fill in all fields')
      return
    }

    if (!validateEmail(email)) {
      toast.error('Please enter a valid email address')
      return
    }

    // Validate @softart.bg domain
    if (!validateSoftartDomain(email)) {
      toast.error('Only softart.bg accounts are allowed.')
      return
    }

    if (password.length < 6) {
      toast.error('Password must be at least 6 characters')
      return
    }

    setLoading(true)

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
          data: {
            full_name: fullName,
          }
        }
      })

      if (error) {
        if (error.message.includes('User already registered')) {
          toast.error('This email is already registered')
        } else {
          toast.error('An error occurred during registration. Please try again.')
        }
        return
      }

      if (data.user) {
        // The database trigger will automatically create the profile with:
        // - role: 'employee'
        // - annual_leave_days: 20
        // - used_leave_days: 0
        // The trigger will use the full_name from the metadata we passed

        toast.success('Account created! Check your email to verify your account.')
        setEmail('')
        setPassword('')
        setFullName('')
      }
    } catch (err) {
      toast.error('An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!email) {
      toast.error('Please enter your email address')
      return
    }

    if (!validateEmail(email)) {
      toast.error('Please enter a valid email address')
      return
    }

    setLoading(true)

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      })

      if (error) {
        toast.error('An error occurred sending the reset email. Please try again.')
        return
      }

      toast.success('Check your email for the reset link.')
      setEmail('')
    } catch (err) {
      toast.error('An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    if (mode === 'login') {
      handleLogin(e)
    } else if (mode === 'register') {
      handleRegister(e)
    } else {
      handleResetPassword(e)
    }
  }

  const getModeTitle = () => {
    switch (mode) {
      case 'login':
        return 'Welcome back'
      case 'register':
        return 'Create account'
      case 'reset':
        return 'Reset password'
    }
  }

  const getModeDescription = () => {
    switch (mode) {
      case 'login':
        return 'Enter your credentials to access your account'
      case 'register':
        return 'Sign up with your softart.bg email address'
      case 'reset':
        return "Enter your email and we'll send you a reset link"
    }
  }

  const getButtonText = () => {
    if (loading) return ''
    switch (mode) {
      case 'login':
        return 'Sign in'
      case 'register':
        return 'Create account'
      case 'reset':
        return 'Send reset link'
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Left Column - Branding */}
      <div className="hidden lg:flex lg:flex-1 bg-gradient-to-br from-gray-900 to-black items-center justify-center">
        <div className="text-center">
          <h1 className="text-7xl font-bold text-white tracking-tight">
            Absensio
          </h1>
          <p className="mt-4 text-gray-300 text-lg">
            Leave Management System
          </p>
        </div>
      </div>

      {/* Right Column - Auth Form */}
      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 bg-gray-50">
        <div className="w-full max-w-md space-y-8">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">
              {getModeTitle()}
            </h2>
            <p className="mt-2 text-gray-600">
              {getModeDescription()}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Full Name Field - Only shown in register mode */}
            {mode === 'register' && (
              <div className="space-y-2">
                <Label htmlFor="fullName" className="text-gray-700">
                  Full name
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                  <Input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="pl-10 h-11"
                    placeholder="John Doe"
                    autoComplete="name"
                    disabled={loading}
                    required
                  />
                </div>
              </div>
            )}

            {/* Email Field */}
            <div className="space-y-2">
              <Label htmlFor="email" className="text-gray-700">
                Email address
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-11"
                  placeholder="you@softart.bg"
                  autoComplete="email"
                  disabled={loading}
                  required
                />
              </div>
            </div>

            {/* Password Field - Not shown in reset mode */}
            {mode !== 'reset' && (
              <div className="space-y-2">
                <Label htmlFor="password" className="text-gray-700">
                  Password
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 h-11"
                    placeholder="••••••••"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    disabled={loading}
                    required
                  />
                </div>
              </div>
            )}

            {/* Submit Button */}
            <Button
              type="submit"
              className="w-full h-11 bg-black hover:bg-gray-800 text-white font-medium"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                getButtonText()
              )}
            </Button>
          </form>

          {/* Mode Switcher Links */}
          <div className="space-y-3">
            {mode === 'login' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset')
                    setFullName('')
                  }}
                  className="block w-full text-center text-sm text-blue-600 hover:text-blue-500"
                >
                  Forgot your password?
                </button>
                <div className="text-center text-sm text-gray-600">
                  Don't have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register')
                      setFullName('')
                    }}
                    className="font-medium text-blue-600 hover:text-blue-500"
                  >
                    Sign up
                  </button>
                </div>
              </>
            )}

            {mode === 'register' && (
              <div className="text-center text-sm text-gray-600">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setFullName('')
                  }}
                  className="font-medium text-blue-600 hover:text-blue-500"
                >
                  Sign in
                </button>
              </div>
            )}

            {mode === 'reset' && (
              <div className="text-center text-sm text-gray-600">
                Remember your password?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setFullName('')
                  }}
                  className="font-medium text-blue-600 hover:text-blue-500"
                >
                  Sign in
                </button>
              </div>
            )}
          </div>

          {/* Domain restriction notice for register mode */}
          {mode === 'register' && (
            <div className="rounded-lg bg-gray-50 p-4">
              <div className="flex">
                <div className="flex-shrink-0">
                  <AlertCircle className="h-5 w-5 text-gray-600" />
                </div>
                <div className="ml-3">
                  <p className="text-sm text-gray-700">
                    Registration is restricted to <strong>@softart.bg</strong> email addresses only.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}