import type { Metadata } from 'next';

// Application and status pages carry tokens and personal details: never indexed, and the address
// (which may still hold a token while the page loads) is never sent on as a referrer.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function ApplyLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-2xl px-4 py-6 pb-16 md:py-10">{children}</div>;
}
