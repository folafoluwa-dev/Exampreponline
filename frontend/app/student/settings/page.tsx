import { AccountSettings } from '@/components/account';
import { Button, Card } from '@/components/ui';
export default function Settings() {
  return (<AccountSettings><Card title="Profile and privacy"><div className="row"><Button variant="secondary" href="/student/profile">Edit profile</Button><Button variant="secondary" href="/student/leaderboard">Leaderboard privacy</Button></div></Card></AccountSettings>);
}
