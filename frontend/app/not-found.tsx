import Link from 'next/link';
export default function NotFound() {
  return <div className="center-page"><div className="state"><h1>Page not found</h1><p>The page you asked for does not exist or has moved.</p><Link className="btn btn-primary" href="/">Back to home</Link></div></div>;
}
