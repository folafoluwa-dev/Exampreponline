export const notificationTemplates = {
  examCompleted: ['Exam completed', 'Your exam has been completed.'],
  resultsAvailable: ['Results available', 'Your exam results are ready to view.'],
  challengeReminder: ['Challenge reminder', 'Your scheduled challenge is approaching.'],
  bookingConfirmed: ['Booking confirmed', 'Your lesson booking has been confirmed.'],
  bookingCancelled: ['Booking cancelled', 'Your lesson booking has been cancelled.'],
  bookingRejected: ['Booking declined', 'Your lesson booking has been declined.'],
  bookingRescheduled: ['Lesson rescheduled', 'Your lesson schedule has changed.'],
  lessonReminder: ['Lesson reminder', 'Your upcoming lesson is approaching.'],
  lessonCompleted: ['Lesson completed', 'Your lesson has been marked complete.'],
  paymentConfirmed: ['Payment confirmed', 'Your payment has been confirmed.'],
  paymentFailed: ['Payment unsuccessful', 'Your payment could not be completed.'],
  subscriptionActivated: ['Subscription activated', 'Your subscription is active.'],
  subscriptionRenewed: ['Subscription renewed', 'Your subscription has been renewed.'],
  subscriptionExpired: ['Subscription expired', 'Your subscription has expired.'],
  refundUpdated: ['Refund update', 'Your refund status has changed.'],
  receipt: ['Payment receipt', 'Your payment receipt is available in your payment history.'],
  accountUpdated: ['Account update', 'Your account details have been updated.'],
  emailVerification: [
  'Verify your email address',
  'Please verify your email address to activate your ExamPrepOnline account.',
],
passwordReset: [
  'Reset your password',
  'Use the link below to reset your ExamPrepOnline password.',
],
} as const;

export type NotificationTemplate = keyof typeof notificationTemplates;
export interface NotificationEmailVariables {
  firstName?: string;
  actionUrl?: string;
  expiresAt?: Date;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]!);
}

export function renderNotificationEmail(
  template: NotificationTemplate,
  variables: NotificationEmailVariables = {},
) {
  const [subject, defaultMessage] = notificationTemplates[template];

  const message = variables.firstName
    ? `Hello ${variables.firstName}, ${defaultMessage}`
    : defaultMessage;

  const actionUrl = variables.actionUrl;
  const expiry = variables.expiresAt
    ? `This link expires on ${variables.expiresAt.toLocaleString()}.`
    : '';

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#17233b">
<table role="presentation" style="width:100%;border-collapse:collapse">
<tr><td style="padding:24px 12px">
<table role="presentation" style="width:100%;max-width:560px;margin:auto;background:#fff;border-collapse:collapse">
<tr><td style="padding:20px 24px;background:#173d78;color:#fff;font-size:22px;font-weight:bold">ExamPrepOnline</td></tr>
<tr><td style="padding:24px">
<h1 style="font-size:24px">${escapeHtml(subject)}</h1>
<p style="font-size:16px;line-height:1.6">${escapeHtml(message)}</p>
${actionUrl ? `<p><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:12px 20px;background:#173d78;color:#fff;text-decoration:none;border-radius:5px">${template === 'emailVerification' ? 'Verify Email' : 'Reset Password'}</a></p>` : ''}
${expiry ? `<p>${escapeHtml(expiry)}</p>` : ''}
</td></tr>
<tr><td style="padding:16px 24px;color:#526078;font-size:13px">The ExamPrepOnline team</td></tr>
</table></td></tr></table>
</body></html>`;

  return {
    subject,
    text: `ExamPrepOnline\n\n${message}\n\n${actionUrl ? `Open this link: ${actionUrl}\n\n` : ''}${expiry}\n\nThe ExamPrepOnline team`,
    html,
  };
}