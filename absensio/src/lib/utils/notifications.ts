// Event emitter for notification updates
class NotificationEmitter extends EventTarget {
  refresh() {
    this.dispatchEvent(new Event('refresh'))
  }
}

export const notificationEmitter = new NotificationEmitter()

// Helper function to trigger notification refresh
export function refreshNotifications() {
  notificationEmitter.refresh()
}