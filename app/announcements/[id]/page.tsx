import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AnnouncementDetail } from '@/components/AnnouncementDetail';
import { loadAnnouncements, loadCategories } from '@/lib/announcements-data';
import { announcementUrl } from '@/lib/announcements';
import type { Localized } from '@/lib/types';

/** 0 件のとき generateStaticParams が空だと output: 'export' のビルドが失敗する。その置き石 */
const PLACEHOLDER = '_none';

export const dynamicParams = false;

export function generateStaticParams() {
  const items = loadAnnouncements();
  return items.length > 0 ? items.map((a) => ({ id: a.id })) : [{ id: PLACEHOLDER }];
}

type Props = { params: Promise<{ id: string }> };

const ja = (value: Localized | undefined) =>
  typeof value === 'string' ? value : (value?.ja ?? value?.en ?? '');

/** 見出しと、最新の投稿の冒頭。URL を貼ったときのカードに出る */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = loadAnnouncements().find((a) => a.id === id);
  if (!item) return {};
  const latest = item.updates?.length ? item.updates[item.updates.length - 1].body : item.body;
  const description = ja(latest).replace(/\s+/g, ' ').slice(0, 140) || undefined;
  const title = `${ja(item.title)} | サービス稼働状況`;
  return {
    title,
    description,
    openGraph: { title, description, type: 'article', url: announcementUrl(id) },
  };
}

export default async function AnnouncementPage({ params }: Props) {
  const { id } = await params;
  const item = loadAnnouncements().find((a) => a.id === id);
  if (!item) notFound();
  return <AnnouncementDetail item={item} categories={loadCategories()} />;
}
