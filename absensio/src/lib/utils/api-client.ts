/**
 * Enhanced API client with caching, deduplication, and retry logic
 */

interface ApiOptions extends RequestInit {
  params?: Record<string, any>
  ttl?: number
  skipCache?: boolean
}

interface CacheEntry {
  data: any
  timestamp: number
  promise?: Promise<any>
}

class APIClient {
  private cache = new Map<string, CacheEntry>()
  private readonly defaultTTL = 30 * 1000 // 30 seconds
  private readonly maxRetries = 2

  private getCacheKey(url: string, params?: Record<string, any>): string {
    return `${url}:${JSON.stringify(params || {})}`
  }

  private isExpired(timestamp: number, ttl: number): boolean {
    return Date.now() - timestamp > ttl
  }

  async get<T = any>(endpoint: string, options: ApiOptions = {}): Promise<T> {
    const { params, ttl = this.defaultTTL, skipCache = false, ...fetchOptions } = options
    const cacheKey = this.getCacheKey(endpoint, params)

    // Check cache first
    if (!skipCache) {
      const cached = this.cache.get(cacheKey)
      if (cached && !this.isExpired(cached.timestamp, ttl)) {
        return cached.data
      }
      
      // If there's an ongoing request, wait for it
      if (cached?.promise) {
        try {
          return await cached.promise
        } catch (error) {
          this.cache.delete(cacheKey)
        }
      }
    }

    // Build URL with query parameters
    let url = endpoint
    if (params) {
      const searchParams = new URLSearchParams()
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          searchParams.append(key, String(value))
        }
      })
      url += `?${searchParams.toString()}`
    }

    // Create request promise
    const requestPromise = this.fetchWithRetry(url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...fetchOptions.headers,
      },
      ...fetchOptions,
    })

    // Cache the promise for deduplication
    if (!skipCache) {
      this.cache.set(cacheKey, {
        data: null,
        timestamp: Date.now(),
        promise: requestPromise
      })
    }

    try {
      const data = await requestPromise
      
      // Update cache with result
      if (!skipCache) {
        this.cache.set(cacheKey, {
          data,
          timestamp: Date.now()
        })
      }
      
      return data
    } catch (error) {
      if (!skipCache) {
        this.cache.delete(cacheKey)
      }
      throw error
    }
  }

  private async fetchWithRetry(url: string, options: RequestInit, retryCount = 0): Promise<any> {
    try {
      const response = await fetch(url, options)
      
      if (!response.ok) {
        const errorText = await response.text()
        let errorMessage = `API Error: ${response.status} ${response.statusText}`
        
        try {
          const errorData = JSON.parse(errorText)
          errorMessage = errorData.message || errorData.error || errorMessage
        } catch {
          // Use default error message
        }
        
        throw new Error(errorMessage)
      }
      
      return response.json()
    } catch (error) {
      if (retryCount < this.maxRetries && this.isRetryableError(error)) {
        const delay = Math.pow(2, retryCount) * 500 // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, delay))
        return this.fetchWithRetry(url, options, retryCount + 1)
      }
      throw error
    }
  }

  private isRetryableError(error: any): boolean {
    const message = error.message?.toLowerCase() || ''
    return message.includes('network') || 
           message.includes('fetch') ||
           message.includes('500') ||
           message.includes('502') ||
           message.includes('503') ||
           message.includes('504')
  }

  invalidateCache(endpoint: string, params?: Record<string, any>) {
    const key = this.getCacheKey(endpoint, params)
    this.cache.delete(key)
  }

  clearCache() {
    this.cache.clear()
  }
}

const apiClient = new APIClient()

/**
 * Make an authenticated GET request to an internal API endpoint with caching
 */
export async function apiGet(endpoint: string, options: ApiOptions = {}) {
  return apiClient.get(endpoint, options)
}

/**
 * Make an authenticated POST request to an internal API endpoint
 */
export async function apiPost(endpoint: string, data?: any, options: ApiOptions = {}) {
  const response = await fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    body: data ? JSON.stringify(data) : undefined,
    ...options,
  })
  
  if (!response.ok) {
    throw new Error(`API Error: ${response.status} ${response.statusText}`)
  }
  
  return response.json()
}

/**
 * Make an authenticated PUT request to an internal API endpoint
 */
export async function apiPut(endpoint: string, data?: any, options: ApiOptions = {}) {
  const response = await fetch(endpoint, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    body: data ? JSON.stringify(data) : undefined,
    ...options,
  })
  
  if (!response.ok) {
    throw new Error(`API Error: ${response.status} ${response.statusText}`)
  }
  
  return response.json()
}

/**
 * Make an authenticated DELETE request to an internal API endpoint
 */
export async function apiDelete(endpoint: string, options: ApiOptions = {}) {
  const response = await fetch(endpoint, {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })
  
  if (!response.ok) {
    throw new Error(`API Error: ${response.status} ${response.statusText}`)
  }
  
  return response.json()
}

/**
 * Make an authenticated request that returns a blob (for file downloads)
 */
export async function apiFetchBlob(endpoint: string, options: ApiOptions = {}) {
  const { params, ...fetchOptions } = options
  
  let url = endpoint
  if (params) {
    const searchParams = new URLSearchParams(params)
    url += `?${searchParams.toString()}`
  }
  
  const response = await fetch(url, {
    credentials: 'include',
    ...fetchOptions,
  })
  
  if (!response.ok) {
    throw new Error(`API Error: ${response.status} ${response.statusText}`)
  }
  
  return response.blob()
}