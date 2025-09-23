'use client'

import { useState } from 'react'
import { User, Mail, MapPin, Calendar, Camera, Edit3 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { ProfilePictureUpload } from './profile-picture-upload'
import { format } from 'date-fns'
import { type User as UserType } from '@/lib/types'

interface ProfileHeaderProps {
  profile: {
    id: string
    email: string
    full_name: string
    role: string
    avatar_url?: string
    created_at: string
    team?: {
      id: string
      name: string
      description?: string
    }
  }
  isOwnProfile: boolean
  currentUser: UserType
}

const roleColors = {
  admin: 'bg-red-500 hover:bg-red-600',
  accountant: 'bg-blue-500 hover:bg-blue-600',
  team_lead: 'bg-purple-500 hover:bg-purple-600',
  team_leader: 'bg-purple-500 hover:bg-purple-600',
  employee: 'bg-green-500 hover:bg-green-600'
}

const roleLabels = {
  admin: 'Administrator',
  accountant: 'Accountant',
  team_lead: 'Team Lead',
  team_leader: 'Team Leader',
  employee: 'Employee'
}

export function ProfileHeader({ profile, isOwnProfile, currentUser }: ProfileHeaderProps) {
  const [showPictureUpload, setShowPictureUpload] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url)

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  const handleAvatarUpdate = (newUrl: string) => {
    setAvatarUrl(newUrl)
    setShowPictureUpload(false)
  }

  return (
    <Card className="overflow-hidden bg-black text-white">
      <div className="h-32 bg-black"></div>
      <CardContent className="relative pb-6 bg-black">
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4 -mt-16 mb-6">
          {/* Profile Picture */}
          <div className="relative">
            <Avatar className="w-32 h-32 border-4 border-white shadow-lg">
              <AvatarImage src={avatarUrl} alt={profile.full_name} />
              <AvatarFallback className="text-2xl font-bold bg-gradient-to-br from-blue-400 to-purple-600 text-white">
                {getInitials(profile.full_name)}
              </AvatarFallback>
            </Avatar>

            {isOwnProfile && (
              <Button
                size="sm"
                className="absolute bottom-0 right-0 rounded-full w-10 h-10 p-0 shadow-lg bg-black hover:bg-gray-800 text-white border-2 border-white"
                onClick={() => setShowPictureUpload(true)}
              >
                <Camera className="w-4 h-4" />
              </Button>
            )}
          </div>

          {/* Profile Info */}
          <div className="flex-1 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <h1 className="text-3xl font-bold text-white">
                {profile.full_name}
              </h1>
              <Badge
                className={`w-fit text-white ${roleColors[profile.role as keyof typeof roleColors] || 'bg-gray-500'}`}
              >
                {roleLabels[profile.role as keyof typeof roleLabels] || profile.role}
              </Badge>
            </div>

            <div className="flex flex-wrap gap-4 text-sm text-gray-300">
              <div className="flex items-center gap-1">
                <Mail className="w-4 h-4" />
                <span>{profile.email}</span>
              </div>

              {profile.team && (
                <div className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  <span>{profile.team.name}</span>
                </div>
              )}

              <div className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                <span>Joined {format(new Date(profile.created_at), 'MMMM yyyy')}</span>
              </div>
            </div>

            {profile.team?.description && (
              <p className="text-sm text-gray-300 bg-gray-800/50 rounded-lg p-3 mt-3">
                <strong>Team:</strong> {profile.team.description}
              </p>
            )}
          </div>
        </div>

        {/* Profile Picture Upload Modal */}
        {showPictureUpload && (
          <ProfilePictureUpload
            profileId={profile.id}
            currentAvatarUrl={avatarUrl}
            onUpdate={handleAvatarUpdate}
            onCancel={() => setShowPictureUpload(false)}
          />
        )}
      </CardContent>
    </Card>
  )
}