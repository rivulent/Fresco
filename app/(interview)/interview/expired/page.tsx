import { Suspense } from 'react';

import InterviewExpired from '~/app/(interview)/interview/_components/InterviewExpired';

async function Expired({
  searchParams,
}: {
  searchParams: Promise<{ language?: string | string[] }>;
}) {
  const { language } = await searchParams;
  return (
    <InterviewExpired
      language={typeof language === 'string' ? language : null}
    />
  );
}

export default function InterviewExpiredPage({
  searchParams,
}: {
  searchParams: Promise<{ language?: string | string[] }>;
}) {
  return (
    <Suspense fallback={null}>
      <Expired searchParams={searchParams} />
    </Suspense>
  );
}
