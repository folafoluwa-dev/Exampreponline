/* Draft answers that only describe behaviour documented in the API reference. Have them approved before launch. */
export const FAQS: { section: string; items: [string, string][] }[] = [
  { section: 'Accounts', items: [
    ['How do I create an account?', 'Choose student or teacher registration and fill in your name, email address and a password. A verification link is then sent to your email.'],
    ['I did not receive the verification email.', 'Check your spam folder, then request a new link from the email verification page.'],
    ['I forgot my password.', 'Use “Forgot password” on the sign-in page. If an account exists for your address, you will receive a reset link.'],
  ] },
  { section: 'Examinations and practice', items: [
    ['Which examinations can I prepare for?', 'The platform is built for JAMB, WAEC, NECO and POST-UTME preparation. The subjects and practice sets available depend on what has been published.'],
    ['How is timing handled in computer-based tests?', 'The server keeps the official time for each attempt. Refreshing the page does not reset the clock.'],
    ['When can I see correct answers?', 'Only when the examination settings permit it: immediately in some practice sets, or during review after submission.'],
  ] },
  { section: 'Lessons and teachers', items: [
    ['Who can offer lessons?', 'Teachers must pass verification before their profile and lessons are publicly listed.'],
    ['Is my booking confirmed as soon as I book?', 'Not always. Some bookings need the teacher’s approval, and paid bookings wait for a verified payment. Check the booking status in My lessons.'],
  ] },
  { section: 'Payments and subscriptions', items: [
    ['How is a payment confirmed?', 'The server verifies every payment with the payment provider. Returning from the checkout page is not on its own proof of payment.'],
    ['Where can I see my payments?', 'Signed-in students can see payment history and receipts for successful payments.'],
  ] },
];
