'use strict';

class NotificationService {
  constructor(notificationRepo, userRepo) {
    this.notifications = notificationRepo;
    this.users = userRepo;
  }
  notify(userId, type, message, link = null) { return this.notifications.add(userId, type, message, link); }
  async notifyAdmins(type, message, link = null) {
    for (const id of await this.users.adminIds()) await this.notify(id, type, message, link);
  }

  async list(userId) {
    const [unread, items] = await Promise.all([this.notifications.unreadCount(userId), this.notifications.listByUser(userId)]);
    return {
      unread,
      items: items.map((n) => ({ id: n.notification_id, type: n.notif_type, message: n.message, link: n.target_link, read: !!n.is_read, createdAt: n.created_at })),
    };
  }
  async markRead(userId, id) { await this.notifications.markRead(userId, id); return { unread: await this.notifications.unreadCount(userId) }; }
  async markAllRead(userId) { await this.notifications.markAllRead(userId); return { unread: 0 }; }
}
module.exports = NotificationService;
