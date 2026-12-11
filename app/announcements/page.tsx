import type { Metadata } from 'next';
import { AnnouncementArchive } from '@/components/AnnouncementArchive';
import { loadAnnouncements, loadCategories } from '@/lib/announcements-data';

export const metadata: Metadata = {
  title: '過去のお知らせ / Past announcements',
};

export default function ArchivePage() {
  return <AnnouncementArchive items={loadAnnouncements()} categories={loadCategories()} />;
}
