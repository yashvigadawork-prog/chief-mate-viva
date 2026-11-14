'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
export function AudioDeleteButton({ id }: { id: string }) {
  const r = useRouter(); const [sure, setSure] = useState(false);
  return sure ? <Button className="mt-2" variant="destructive" onClick={async () => { await fetch(`/api/hl/${id}/audio-delete`, { method: 'POST' }); r.refresh(); }}>Yes, delete all audio for this viva (cannot be undone)</Button>
    : <Button className="mt-2" variant="outline" onClick={() => setSure(true)}>Delete the audio now</Button>;
}
