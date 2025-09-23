'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Calendar,
  FileText,
  Home,
  LogOut,
  Menu,
  BarChart3,
  Clock,
  Shield,
  Users,
  FolderOpen,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { type User } from '@/lib/types'
import { cn, getAvatarUrl } from '@/lib/utils'

interface SidebarProps {
  user: User & {
    team?: { id: string; name: string; description?: string }
    avatar_url?: string
  }
}

const getNavigationItems = (role: string) => {
  switch (role) {
    case 'admin':
      return [
        { name: 'Dashboard', href: '/dashboard', icon: Home },
        { name: 'My Requests', href: '/dashboard/requests', icon: FileText },
        { name: 'Leave Management & Reports', href: '/dashboard/reports', icon: BarChart3 },
        { name: 'Company Calendar', href: '/dashboard/calendar', icon: Calendar },
        { name: 'Documents', href: '/dashboard/documents', icon: FolderOpen },
        { name: 'User Management', href: '/dashboard/users', icon: Shield },
        { name: 'Team Management', href: '/dashboard/teams', icon: Users },
      ]
    case 'team_lead':
    case 'team_leader':
      return [
        { name: 'Dashboard', href: '/dashboard', icon: Home },
        { name: 'My Requests', href: '/dashboard/requests', icon: FileText },
        { name: 'Documents', href: '/dashboard/documents', icon: FolderOpen },
        { name: 'Team Approvals', href: '/dashboard/approvals', icon: Clock },
        { name: 'Team Calendar', href: '/dashboard/calendar', icon: Calendar },
      ]
    case 'accountant':
      return [
        { name: 'Dashboard', href: '/dashboard', icon: Home },
        { name: 'My Requests', href: '/dashboard/requests', icon: FileText },
        { name: 'Documents', href: '/dashboard/documents', icon: FolderOpen },
        { name: 'Company Calendar', href: '/dashboard/calendar', icon: Calendar },
        { name: 'Leave Management & Reports', href: '/dashboard/reports', icon: BarChart3 },
      ]
    case 'employee':
    default:
      return [
        { name: 'Dashboard', href: '/dashboard', icon: Home },
        { name: 'My Requests', href: '/dashboard/requests', icon: FileText },
        { name: 'Documents', href: '/dashboard/documents', icon: FolderOpen },
        { name: 'My Calendar', href: '/dashboard/calendar', icon: Calendar },
      ]
  }
}

export function Sidebar({ user }: SidebarProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [showSignOutDialog, setShowSignOutDialog] = useState(false)
  const pathname = usePathname()
  const router = useRouter()

  const navigationItems = getNavigationItems(user.role)

  const handleSignOut = async () => {
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signOut()
      if (error) {
        toast.error(error.message)
        return
      }
      toast.success('Signed out successfully')
      router.push('/auth')
    } catch (error) {
      toast.error('Failed to sign out')
    }
  }

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Logo and User Info */}
      <div className="px-6 py-4">
        <div className="flex items-center gap-2 mb-4">
          <div className="h-8 w-8 bg-primary rounded-lg flex items-center justify-center">
            <Calendar className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="font-semibold text-lg">Absensio</span>
        </div>

        <Link href={`/dashboard/profile/${user.id}`}>
          <div className="flex items-center gap-3 p-3 bg-muted rounded-lg hover:bg-muted/80 transition-colors cursor-pointer">
            <Avatar className="h-10 w-10">
              <AvatarImage src={getAvatarUrl(user.avatar_url, user.email)} />
              <AvatarFallback>
                {user.full_name?.charAt(0).toUpperCase() || 'U'}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm truncate">
                {user.full_name}
              </div>
              <div className="text-xs text-muted-foreground capitalize">
                {user.role.replace('_', ' ')}
              </div>
              {/* Show team information for all profiles */}
              <div className="text-xs text-blue-600 dark:text-blue-400 font-medium truncate mt-1">
                Team: {user.team?.name || 'No Team'}
              </div>
            </div>
          </div>
        </Link>
      </div>

      <Separator className="mx-4" />

      {/* Navigation */}
      <nav className="flex-1 px-4 py-4 space-y-2">
        {navigationItems.map((item) => {
          const Icon = item.icon
          const isActive = pathname === item.href ||
            (item.href !== '/dashboard' && pathname.startsWith(item.href))

          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2 text-sm rounded-md transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
              onClick={() => setIsOpen(false)}
            >
              <Icon className="h-4 w-4" />
              {item.name}
            </Link>
          )
        })}
      </nav>

      <Separator className="mx-4" />

      {/* Sign Out */}
      <div className="p-4">
        <Button
          onClick={() => setShowSignOutDialog(true)}
          variant="ghost"
          className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>
    </div>
  )

  return (
    <>
      {/* Sign Out Confirmation Dialog */}
      <AlertDialog open={showSignOutDialog} onOpenChange={setShowSignOutDialog}>
        <AlertDialogContent className="max-w-md animate-in fade-in-0 zoom-in-95 slide-in-from-left-1/2 slide-in-from-top-[48%] duration-300 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%]">
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to sign out?</AlertDialogTitle>
            <AlertDialogDescription>
              You will be redirected to the login page and will need to sign in again to access your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="mr-2">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleSignOut}
              className="bg-black hover:bg-gray-800 text-white"
            >
              Sign Out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Mobile Sidebar */}
      <div className="lg:hidden">
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="sm" className="fixed top-4 left-4 z-50">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 p-0">
            <SidebarContent />
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop Sidebar */}
      <div className="hidden lg:block w-72 border-r bg-muted/40">
        <SidebarContent />
      </div>
    </>
  )
}