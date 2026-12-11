'use client';

import { SubPage } from './SubPage';
import { SectionHeading } from './SectionHeading';
import { PhaseBadge, announcementTone } from './AnnouncementCard';
import { localized } from '@/lib/status';
import {
  announcementPhase,
  announcementUrl,
  publishedAnnouncements,
} from '@/lib/announcements';
import { formatDate } from '@/lib/i18n';
import type { Announcement, Category } from '@/lib/types';

/** 過去のお知らせの一覧（/announcements.html）。年ごとに、新しい順 */
export function AnnouncementArchive({
  items,
  categories,
}: {
  items: Announcement[];
  categories: Category[];
}) {
  return (
    <SubPage>
      {({ lang, dict, now }) => {
        // ビルド時（now = 0）は全件を HTML に入れておき、ブラウザで予約投稿を外す
        const shown = now ? publishedAnnouncements(items, now) : items;
        const years = [...new Set(shown.map((a) => new Date(a.publishedAt).getFullYear()))];

        return (
          <section>
            <SectionHeading className="mb-2">{dict.archive}</SectionHeading>
            {shown.length === 0 && <p className="text-sm text-fg-muted">{dict.archiveEmpty}</p>}

            <div className="space-y-6">
              {years.map((year) => (
                <div key={year}>
                  <h3 className="mb-1 text-sm font-medium tabular-nums text-fg-muted">{year}</h3>
                  {/* divide-y は子の border-color をまとめて上書きし、左の色帯が消えるので使わない */}
                  <ol className="overflow-hidden rounded-lg border border-line bg-surface">
                    {shown
                      .filter((a) => new Date(a.publishedAt).getFullYear() === year)
                      .map((item) => {
                        const { border } = announcementTone(item.level, announcementPhase(item, now));
                        const category = categories.find((c) => c.id === item.categoryId);
                        return (
                          <li
                            key={item.id}
                            className={`flex flex-col gap-0.5 border-l-4 border-t border-t-line px-4 py-2.5 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-4 ${border}`}
                          >
                            <time
                              dateTime={item.publishedAt}
                              className="w-16 shrink-0 text-xs tabular-nums text-fg-subtle"
                            >
                              {formatDate(new Date(item.publishedAt), lang)}
                            </time>
                            <p className="text-sm">
                              <PhaseBadge item={item} now={now} dict={dict} className="mr-2" />
                              <a href={announcementUrl(item.id)} className="hover:underline">
                                {localized(item.title, lang)}
                              </a>
                              {category && (
                                <span className="ml-2 text-xs text-fg-subtle">
                                  {localized(category.name, lang)}
                                </span>
                              )}
                            </p>
                          </li>
                        );
                      })}
                  </ol>
                </div>
              ))}
            </div>
          </section>
        );
      }}
    </SubPage>
  );
}
