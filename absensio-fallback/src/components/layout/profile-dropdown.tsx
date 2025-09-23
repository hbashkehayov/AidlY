'use client'

import Link from 'next/link'
import { User, Settings, LogOut, UserCircle } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { signOut } from '@/lib/auth'
import { type User as UserType } from '@/lib/types'

interface ProfileDropdownProps {
  user: UserType
}

export function ProfileDropdown({ user }: ProfileDropdownProps) {
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  const handleSignOut = async () => {
    await signOut()
    window.location.href = '/auth'
  }

  const roleColors = {
    admin: 'bg-red-500 hover:bg-red-600',
    accountant: 'bg-blue-500 hover:bg-blue-600',
    team_lead: 'bg-purple-500 hover:bg-purple-600',
    team_leader: 'bg-purple-500 hover:bg-purple-600',
    employee: 'bg-green-500 hover:bg-green-600'
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="relative h-10 w-10 rounded-full">
          <Avatar className="h-10 w-10">
            <AvatarImage
              src={user.avatar_url}
              alt={user.full_name}
            />
            <AvatarFallback>
              {getInitials(user.full_name)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80" align="end" forceMount>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-3">
            <div className="flex items-center space-x-3">
              <Avatar className="h-12 w-12">
                <AvatarImage src={user.avatar_url} alt={user.full_name} />
                <AvatarFallback className="text-lg">
                  {getInitials(user.full_name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium leading-none">{user.full_name}</p>
                <p className="text-xs leading-none text-muted-foreground mt-1">
                  {user.email}
                </p>
                <div className="mt-2">
                  <Badge
                    className={`text-white text-xs ${roleColors[user.role as keyof typeof roleColors] || 'bg-gray-500'}`}
                  >
                    {user.role.replace('_', ' ').toUpperCase()}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="flex justify-between text-xs text-muted-foreground bg-muted/50 rounded-lg p-2">
              <div className="text-center">
                <div className="font-semibold text-sm text-foreground">
                  {user.annual_leave_days - user.used_leave_days}
                </div>
                <div>Days Left</div>
              </div>
              <div className="text-center">
                <div className="font-semibold text-sm text-foreground">
                  {user.used_leave_days}
                </div>
                <div>Days Used</div>
              </div>
              <div className="text-center">
                <div className="font-semibold text-sm text-foreground">
                  {user.annual_leave_days}
                </div>
                <div>Total Days</div>
              </div>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/profile/${user.id}`} className="flex items-center">
            <UserCircle className="mr-2 h-4 w-4" />
            <span>View Profile</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings" className="flex items-center">
            <Settings className="mr-2 h-4 w-4" />
            <span>Settings</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleSignOut} className="text-red-600">
          <LogOut className="mr-2 h-4 w-4" />
          <span>Log out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}