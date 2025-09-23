// Node.js polyfills for MSW v1 compatibility
// This file provides comprehensive polyfills for APIs that MSW expects

const { TextEncoder, TextDecoder } = require('util')
const { Readable } = require('stream')

// TextEncoder/Decoder
global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder

// Headers polyfill
if (!global.Headers) {
  global.Headers = class Headers {
    constructor(init) {
      this._headers = new Map()

      if (init) {
        if (init instanceof Headers) {
          init.forEach((value, key) => {
            this.append(key, value)
          })
        } else if (Array.isArray(init)) {
          init.forEach(([key, value]) => {
            this.append(key, value)
          })
        } else if (typeof init === 'object') {
          Object.entries(init).forEach(([key, value]) => {
            this.append(key, value)
          })
        }
      }
    }

    append(name, value) {
      name = String(name).toLowerCase()
      value = String(value)

      if (this._headers.has(name)) {
        const existing = this._headers.get(name)
        this._headers.set(name, `${existing}, ${value}`)
      } else {
        this._headers.set(name, value)
      }
    }

    delete(name) {
      this._headers.delete(String(name).toLowerCase())
    }

    get(name) {
      return this._headers.get(String(name).toLowerCase()) || null
    }

    has(name) {
      return this._headers.has(String(name).toLowerCase())
    }

    set(name, value) {
      this._headers.set(String(name).toLowerCase(), String(value))
    }

    forEach(callback, thisArg) {
      this._headers.forEach((value, key) => {
        callback.call(thisArg, value, key, this)
      })
    }

    [Symbol.iterator]() {
      return this._headers.entries()
    }

    entries() {
      return this._headers.entries()
    }

    keys() {
      return this._headers.keys()
    }

    values() {
      return this._headers.values()
    }
  }
}

// Request polyfill
if (!global.Request) {
  global.Request = class Request {
    constructor(input, init = {}) {
      if (typeof input === 'string') {
        this.url = input
      } else if (input instanceof Request) {
        this.url = input.url
        this.method = input.method
        this.headers = new Headers(input.headers)
        this.body = input.body
      }

      this.method = (init.method || 'GET').toUpperCase()
      this.headers = new Headers(init.headers || {})
      this.body = init.body || null
      this.mode = init.mode || 'cors'
      this.credentials = init.credentials || 'same-origin'
      this.cache = init.cache || 'default'
      this.redirect = init.redirect || 'follow'
      this.referrer = init.referrer || 'about:client'
      this.referrerPolicy = init.referrerPolicy || ''
    }

    clone() {
      return new Request(this.url, {
        method: this.method,
        headers: this.headers,
        body: this.body,
        mode: this.mode,
        credentials: this.credentials,
        cache: this.cache,
        redirect: this.redirect,
        referrer: this.referrer,
        referrerPolicy: this.referrerPolicy
      })
    }

    async text() {
      if (typeof this.body === 'string') {
        return this.body
      }
      return JSON.stringify(this.body)
    }

    async json() {
      const text = await this.text()
      return JSON.parse(text)
    }
  }
}

// Response polyfill
if (!global.Response) {
  global.Response = class Response {
    constructor(body, init = {}) {
      this.body = body
      this.status = init.status !== undefined ? init.status : 200
      this.statusText = init.statusText || ''
      this.headers = new Headers(init.headers || {})
      this.ok = this.status >= 200 && this.status < 300
      this.type = 'basic'
      this.url = ''
    }

    static json(data, init) {
      const body = JSON.stringify(data)
      const response = new Response(body, init)
      response.headers.set('content-type', 'application/json')
      return response
    }

    static error() {
      const response = new Response(null, { status: 0, statusText: '' })
      response.type = 'error'
      return response
    }

    static redirect(url, status = 302) {
      return new Response(null, {
        status,
        headers: { location: url }
      })
    }

    clone() {
      return new Response(this.body, {
        status: this.status,
        statusText: this.statusText,
        headers: this.headers
      })
    }

    async text() {
      if (this.body === null || this.body === undefined) {
        return ''
      }
      if (typeof this.body === 'string') {
        return this.body
      }
      if (this.body instanceof Buffer) {
        return this.body.toString()
      }
      return JSON.stringify(this.body)
    }

    async json() {
      const text = await this.text()
      return text ? JSON.parse(text) : null
    }

    async arrayBuffer() {
      const text = await this.text()
      const buffer = Buffer.from(text)
      return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
    }

    async blob() {
      const text = await this.text()
      return new Blob([text])
    }
  }
}

// ReadableStream polyfill
if (!global.ReadableStream) {
  global.ReadableStream = class ReadableStream {
    constructor(underlyingSource = {}, strategy = {}) {
      this._underlyingSource = underlyingSource
      this._strategy = strategy
      this._reader = null
      this._controller = {
        enqueue: (chunk) => {
          // Implementation for enqueue
        },
        close: () => {
          // Implementation for close
        },
        error: (e) => {
          // Implementation for error
        }
      }

      if (underlyingSource.start) {
        underlyingSource.start(this._controller)
      }
    }

    getReader() {
      if (this._reader) {
        throw new Error('Stream already locked')
      }
      this._reader = {
        read: async () => ({ done: false, value: undefined }),
        releaseLock: () => { this._reader = null }
      }
      return this._reader
    }

    cancel(reason) {
      if (this._underlyingSource.cancel) {
        return this._underlyingSource.cancel(reason)
      }
      return Promise.resolve()
    }
  }
}

// WritableStream polyfill
if (!global.WritableStream) {
  global.WritableStream = class WritableStream {
    constructor(underlyingSink = {}, strategy = {}) {
      this._underlyingSink = underlyingSink
      this._strategy = strategy
      this._writer = null
    }

    getWriter() {
      if (this._writer) {
        throw new Error('Stream already locked')
      }
      this._writer = {
        write: async (chunk) => {
          if (this._underlyingSink.write) {
            return this._underlyingSink.write(chunk)
          }
        },
        close: async () => {
          if (this._underlyingSink.close) {
            return this._underlyingSink.close()
          }
        },
        abort: async (reason) => {
          if (this._underlyingSink.abort) {
            return this._underlyingSink.abort(reason)
          }
        },
        releaseLock: () => {
          this._writer = null
        }
      }
      return this._writer
    }
  }
}

// TransformStream polyfill
if (!global.TransformStream) {
  global.TransformStream = class TransformStream {
    constructor(transformer = {}, writableStrategy = {}, readableStrategy = {}) {
      this._transformer = transformer
      this.readable = new ReadableStream({}, readableStrategy)
      this.writable = new WritableStream({}, writableStrategy)
    }
  }
}

// Blob polyfill (minimal)
if (!global.Blob) {
  global.Blob = class Blob {
    constructor(parts = [], options = {}) {
      this._parts = parts
      this.type = options.type || ''
    }

    get size() {
      return this._parts.reduce((acc, part) => {
        if (typeof part === 'string') {
          return acc + Buffer.byteLength(part)
        }
        return acc + part.length
      }, 0)
    }

    async text() {
      return this._parts.join('')
    }

    async arrayBuffer() {
      const text = await this.text()
      const buffer = Buffer.from(text)
      return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
    }

    slice(start = 0, end = this.size, contentType = '') {
      return new Blob([this._parts.join('').slice(start, end)], { type: contentType })
    }
  }
}

// FormData polyfill
if (!global.FormData) {
  global.FormData = class FormData {
    constructor() {
      this._entries = []
    }

    append(name, value, filename) {
      if (value instanceof Blob && filename) {
        this._entries.push([name, value, filename])
      } else {
        this._entries.push([name, value])
      }
    }

    delete(name) {
      this._entries = this._entries.filter(([key]) => key !== name)
    }

    get(name) {
      const entry = this._entries.find(([key]) => key === name)
      return entry ? entry[1] : null
    }

    getAll(name) {
      return this._entries.filter(([key]) => key === name).map(([, value]) => value)
    }

    has(name) {
      return this._entries.some(([key]) => key === name)
    }

    set(name, value, filename) {
      this.delete(name)
      this.append(name, value, filename)
    }

    forEach(callback, thisArg) {
      this._entries.forEach(([key, value]) => {
        callback.call(thisArg, value, key, this)
      })
    }

    [Symbol.iterator]() {
      return this._entries[Symbol.iterator]()
    }

    entries() {
      return this._entries[Symbol.iterator]()
    }

    keys() {
      return this._entries.map(([key]) => key)[Symbol.iterator]()
    }

    values() {
      return this._entries.map(([, value]) => value)[Symbol.iterator]()
    }
  }
}

// BroadcastChannel polyfill (for MSW WebSocket support)
if (!global.BroadcastChannel) {
  global.BroadcastChannel = class BroadcastChannel {
    constructor(name) {
      this.name = name
      this._listeners = []
    }

    postMessage(message) {
      // In a real implementation, this would send to other channels with the same name
      this._listeners.forEach(listener => {
        listener({ data: message })
      })
    }

    addEventListener(type, listener) {
      if (type === 'message') {
        this._listeners.push(listener)
      }
    }

    removeEventListener(type, listener) {
      if (type === 'message') {
        const index = this._listeners.indexOf(listener)
        if (index > -1) {
          this._listeners.splice(index, 1)
        }
      }
    }

    close() {
      this._listeners = []
    }
  }
}

// fetch polyfill (if needed)
if (!global.fetch) {
  const nodeFetch = require('node-fetch')
  global.fetch = nodeFetch
  global.Response = nodeFetch.Response
  global.Request = nodeFetch.Request
  global.Headers = nodeFetch.Headers
}

module.exports = {
  // Export in case we need to use them directly
  Headers: global.Headers,
  Request: global.Request,
  Response: global.Response,
  ReadableStream: global.ReadableStream,
  WritableStream: global.WritableStream,
  TransformStream: global.TransformStream,
  FormData: global.FormData,
  Blob: global.Blob
}