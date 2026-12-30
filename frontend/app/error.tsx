'use client';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="center-page"><div className="state state-error" role="alert"><h1>Something went wrong</h1><p>This page hit an unexpected problem.</p><button className="btn btn-primary" onClick={reset}>Try again</button></div></div>;
}
