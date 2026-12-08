'use strict';
const BaseRepository = require('./BaseRepository');

class NotificationRepository extends BaseRepository {
  add(userId, type, message, link = null) {
    return this._exec(() => this.db.execute('INSERT INTO Notifications (user_id, notif_type, message, target_link) VALUES (:p_uid, :p_type, :p_msg, :p_link)',
      { p_uid: userId, p_type: type, p_msg: message, p_link: link }));
  }
  listByUser(userId, limit = 30) {
    return this._exec(() => this.db.query('SELECT * FROM Notifications WHERE user_id = :p_uid ORDER BY notification_id DESC', { p_uid: userId }, { maxRows: limit }));
  }
  unreadCount(userId) {
    return this._exec(async () => (await this.db.queryOne('SELECT COUNT(*) AS n FROM Notifications WHERE user_id = :p_uid AND is_read = 0', { p_uid: userId })).n);
  }
  markRead(userId, id) {
    return this._exec(async () => (await this.db.execute('UPDATE Notifications SET is_read = 1 WHERE user_id = :p_uid AND notification_id = :p_id', { p_uid: userId, p_id: id })).changes);
  }
  markAllRead(userId) {
    return this._exec(() => this.db.execute('UPDATE Notifications SET is_read = 1 WHERE user_id = :p_uid', { p_uid: userId }));
  }
}
module.exports = NotificationRepository;
