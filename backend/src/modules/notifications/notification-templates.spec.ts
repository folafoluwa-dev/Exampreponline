import { notificationTemplates, renderNotificationEmail } from './notification-templates';

describe('notification email templates', () => {
  it.each(Object.keys(notificationTemplates) as Array<keyof typeof notificationTemplates>)(
    'renders branded HTML and text for %s',
    (key) => {
      const email = renderNotificationEmail(key);
      expect(email.subject).toBe(notificationTemplates[key][0]);
      expect(email.text).toContain(notificationTemplates[key][1]);
      expect(email.html).toContain('ExamPrepOnline');
      expect(email.html).toContain('viewport');
    },
  );
});
