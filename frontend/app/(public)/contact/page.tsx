'use client';
import { PageBand } from '@/components/shell';
import { Card, Unavailable } from '@/components/ui';
import { Form } from '@/components/form';
import { CONTACT } from '@/lib/config';
export default function Contact() {
  return (
    <>
      <PageBand eyebrow="Contact" title="Get in touch" text="Questions about your account, lessons or payments." />
      <div className="wrap page-body grid-main">
        <Card title="Send a message">
          {CONTACT.email ? (
            <>
              <p className="muted">This opens your email app with the message filled in. It is sent only when you press send there.</p>
              <Form fields={[{ name: 'name', label: 'Your name', required: true }, { name: 'subject', label: 'Subject', required: true }, { name: 'message', label: 'Message', type: 'textarea', required: true, minLength: 10 }]} submitLabel="Open in email app"
                onSubmit={async (v: any) => { window.location.href = `mailto:${CONTACT.email}?subject=${encodeURIComponent(v.subject)}&body=${encodeURIComponent(`${v.message}\n\n— ${v.name}`)}`; }} />
            </>
          ) : (
            <Unavailable title="The contact form is not available yet" reason="There is no message endpoint and no approved support address has been configured, so we are not collecting messages here." needs={['POST /contact { name, email, subject, message }', 'or set NEXT_PUBLIC_CONTACT_EMAIL']} />
          )}
        </Card>
        <Card title="Contact details">
          {CONTACT.email || CONTACT.phone || CONTACT.address ? (
            <ul className="list">{CONTACT.email ? <li><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></li> : null}{CONTACT.phone ? <li>{CONTACT.phone}</li> : null}{CONTACT.address ? <li>{CONTACT.address}</li> : null}</ul>
          ) : <p className="muted">Official contact details have not been published yet.</p>}
        </Card>
      </div>
    </>
  );
}
