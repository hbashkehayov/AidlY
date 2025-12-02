'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/lib/auth';

type FontColorMode = 'dark' | 'light';

interface WallpaperContextType {
  wallpaper: string | null;
  setWallpaper: (url: string | null) => void;
  isGlassMode: boolean;
  removeWallpaper: () => void;
  fontColor: FontColorMode;
  setFontColor: (color: FontColorMode) => void;
}

const WallpaperContext = createContext<WallpaperContextType | undefined>(undefined);

export function WallpaperProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [wallpaper, setWallpaperState] = useState<string | null>(null);
  const [fontColor, setFontColorState] = useState<FontColorMode>('dark');

  // Load wallpaper and font color from localStorage on mount (user-specific), clean up on unmount
  useEffect(() => {
    if (!user?.id) return;

    const savedWallpaper = localStorage.getItem(`aidly_wallpaper_${user.id}`);
    if (savedWallpaper) {
      setWallpaperState(savedWallpaper);
      document.documentElement.setAttribute('data-glass-mode', 'true');
    } else {
      setWallpaperState(null);
      document.documentElement.removeAttribute('data-glass-mode');
    }

    const savedFontColor = localStorage.getItem(`aidly_font_color_${user.id}`) as FontColorMode;
    if (savedFontColor && (savedFontColor === 'dark' || savedFontColor === 'light')) {
      setFontColorState(savedFontColor);
      document.documentElement.setAttribute('data-font-color', savedFontColor);
    } else {
      setFontColorState('dark');
      document.documentElement.setAttribute('data-font-color', 'dark');
    }

    // Cleanup: remove attributes when leaving authenticated routes
    return () => {
      document.documentElement.removeAttribute('data-glass-mode');
      document.documentElement.removeAttribute('data-font-color');
    };
  }, [user?.id]);

  const setWallpaper = useCallback((url: string | null) => {
    if (!user?.id) return;

    setWallpaperState(url);
    if (url) {
      localStorage.setItem(`aidly_wallpaper_${user.id}`, url);
      document.documentElement.setAttribute('data-glass-mode', 'true');
    } else {
      localStorage.removeItem(`aidly_wallpaper_${user.id}`);
      document.documentElement.removeAttribute('data-glass-mode');
    }
  }, [user?.id]);

  const removeWallpaper = useCallback(() => {
    setWallpaper(null);
  }, [setWallpaper]);

  const setFontColor = useCallback((color: FontColorMode) => {
    if (!user?.id) return;

    setFontColorState(color);
    localStorage.setItem(`aidly_font_color_${user.id}`, color);
    document.documentElement.setAttribute('data-font-color', color);
  }, [user?.id]);

  const isGlassMode = wallpaper !== null;

  return (
    <WallpaperContext.Provider value={{ wallpaper, setWallpaper, isGlassMode, removeWallpaper, fontColor, setFontColor }}>
      {/* Wallpaper background layer - fixed, full viewport */}
      {wallpaper && (
        <div
          className="fixed top-0 left-0 right-0 bottom-0 w-full h-full bg-cover bg-center bg-no-repeat bg-fixed"
          style={{
            backgroundImage: `url(${wallpaper})`,
            zIndex: -1,
            minHeight: '100vh',
            minWidth: '100vw',
          }}
        />
      )}
      {children}
    </WallpaperContext.Provider>
  );
}

export function useWallpaper() {
  const context = useContext(WallpaperContext);
  if (context === undefined) {
    throw new Error('useWallpaper must be used within a WallpaperProvider');
  }
  return context;
}
