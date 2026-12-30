import { PageBand } from '@/components/shell';
import { Button, Card } from '@/components/ui';
export default function About() {
  return (
    <>
      <PageBand eyebrow="About" title="Built around how candidates actually prepare" text="ExamPrepOnline is a Nigerian online examination preparation and educational platform for JAMB, WAEC, NECO and POST-UTME candidates." />
      <div className="wrap page-body stack">
        <div className="grid">
          <Card title="Our purpose"><p>To help candidates practise deliberately, understand where they are weak, and get help from teachers when they need it.</p></Card>
          <Card title="Our approach"><p>Regular practice under realistic conditions, honest feedback from real results, and a plan for what to study next.</p></Card>
          <Card title="Learning services"><ul><li>Practice questions and past questions</li><li>Computer-based mock examinations</li><li>Progress analytics and study plans</li><li>Challenges, badges and leaderboards</li><li>Lessons with verified teachers</li></ul></Card>
        </div>
        <div className="row"><Button href="/register">Create an account</Button><Button variant="secondary" href="/examinations">Explore examinations</Button></div>
      </div>
    </>
  );
}
