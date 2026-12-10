import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'myOrders' });
  return { title: t('metaTitle') };
}

export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
