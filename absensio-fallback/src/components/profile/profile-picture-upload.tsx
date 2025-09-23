'use client'

import { useState, useRef } from 'react'
import { toast } from 'sonner'
import { Upload, X, Loader2, ImageIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { createClient } from '@/lib/supabase/client'

interface ProfilePictureUploadProps {
  profileId: string
  currentAvatarUrl?: string
  onUpdate: (newUrl: string) => void
  onCancel: () => void
}

export function ProfilePictureUpload({
  profileId,
  currentAvatarUrl,
  onUpdate,
  onCancel
}: ProfilePictureUploadProps) {
  const [isUploading, setIsUploading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file')
      return
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be less than 5MB')
      return
    }

    setSelectedFile(file)

    // Create preview
    const reader = new FileReader()
    reader.onload = (e) => {
      setPreviewUrl(e.target?.result as string)
    }
    reader.readAsDataURL(file)
  }

  const handleUpload = async () => {
    if (!selectedFile) return

    setIsUploading(true)

    try {
      const supabase = createClient()

      // Create unique filename
      const fileExt = selectedFile.name.split('.').pop()
      const fileName = `${profileId}-${Date.now()}.${fileExt}`
      const filePath = `avatars/${fileName}`

      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('profile-pictures')
        .upload(filePath, selectedFile, {
          cacheControl: '3600',
          upsert: false
        })

      if (uploadError) {
        throw uploadError
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('profile-pictures')
        .getPublicUrl(filePath)

      const avatarUrl = urlData.publicUrl

      // Update profile in database
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: avatarUrl })
        .eq('id', profileId)

      if (updateError) {
        throw updateError
      }

      // Delete old avatar if it exists
      if (currentAvatarUrl && currentAvatarUrl.includes('profile-pictures')) {
        const oldPath = currentAvatarUrl.split('/profile-pictures/')[1]
        if (oldPath) {
          await supabase.storage
            .from('profile-pictures')
            .remove([oldPath])
        }
      }

      toast.success('Profile picture updated successfully!')
      onUpdate(avatarUrl)
    } catch (error) {
      console.error('Error uploading profile picture:', error)
      toast.error('Failed to upload profile picture. Please try again.')
    } finally {
      setIsUploading(false)
    }
  }

  const handleRemove = async () => {
    if (!currentAvatarUrl) return

    setIsUploading(true)

    try {
      const supabase = createClient()

      // Remove from database
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', profileId)

      if (updateError) {
        throw updateError
      }

      // Remove from storage if it's a stored file
      if (currentAvatarUrl.includes('profile-pictures')) {
        const filePath = currentAvatarUrl.split('/profile-pictures/')[1]
        if (filePath) {
          await supabase.storage
            .from('profile-pictures')
            .remove([filePath])
        }
      }

      toast.success('Profile picture removed successfully!')
      onUpdate('')
    } catch (error) {
      console.error('Error removing profile picture:', error)
      toast.error('Failed to remove profile picture. Please try again.')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <Card className="w-full max-w-md mx-4">
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>Update Profile Picture</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={onCancel}
              disabled={isUploading}
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Current/Preview Image */}
          <div className="flex justify-center">
            <Avatar className="w-32 h-32 border-4 border-border">
              <AvatarImage
                src={previewUrl || currentAvatarUrl}
                alt="Profile picture"
              />
              <AvatarFallback className="text-2xl">
                <ImageIcon className="w-12 h-12" />
              </AvatarFallback>
            </Avatar>
          </div>

          {/* File Input */}
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelect}
              className="hidden"
            />

            <Button
              variant="outline"
              className="w-full"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
            >
              <Upload className="w-4 h-4 mr-2" />
              Choose New Picture
            </Button>

            <div className="text-xs text-muted-foreground text-center">
              Supports JPG, PNG, GIF up to 5MB
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3">
            {selectedFile && (
              <Button
                onClick={handleUpload}
                disabled={isUploading}
                className="flex-1"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  'Upload Picture'
                )}
              </Button>
            )}

            {currentAvatarUrl && (
              <Button
                variant="destructive"
                onClick={handleRemove}
                disabled={isUploading}
                className={selectedFile ? 'flex-1' : 'w-full'}
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Removing...
                  </>
                ) : (
                  'Remove Picture'
                )}
              </Button>
            )}

            {!selectedFile && !currentAvatarUrl && (
              <Button variant="outline" onClick={onCancel} className="w-full">
                Cancel
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}