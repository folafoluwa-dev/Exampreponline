'use client';
import { PageBand } from '@/components/shell';
import { LeaderboardView } from '@/components/catalog';
import { Button, Card, Loading } from '@/components/ui';
import { useAuth } from '@/lib/auth';
export default function Leaderboard() {
  const { user, loading } = useAuth();
  return (
    <>
      <PageBand eyebrow="Leaderboard" title="Learner rankings" text="Points come from completed examinations and challenges. Learners can opt out of rankings." />
      <div className="wrap page-body">
        {loading ? <Loading /> : user ? <LeaderboardView /> : (
          <Card><div className="state"><h3>Sign in to view rankings</h3><p>Rankings are visible to signed-in members. Create an account, complete a test or challenge, and you can take part.</p><div className="row center"><Button href="/login?next=/leaderboard">Sign in</Button><Button variant="secondary" href="/register">Register</Button></div></div></Card>
        )}
      </div>
    </>
  );
}
