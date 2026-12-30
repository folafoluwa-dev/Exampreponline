'use client';
import { AvatarEditor } from '@/components/avatar';
import { Card, PageHeader } from '@/components/ui';

export default function AccountProfile() {
  return <main className="content"><PageHeader title="Account profile" /><Card title="Profile photo"><AvatarEditor /></Card></main>;
}
