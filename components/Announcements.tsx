'use client';

import { SectionHeading } from './SectionHeading';
import { localized } from '@/lib/status';
import { announcementPhase, type AnnouncementPhase } from '@/lib/announcements';
import { fill, formatTime, type Dict } from '@/lib/i18n';
import type { Announcement, AnnouncementLevel, Category, Lang } from '@/lib/types';

const BORDER: Record<AnnouncementLevel, string> = {
  info: 'border-l-accent',
  maintenance: 'border-l-status-degraded',
  incident: 'border-l-status-down',
};

const BADGE: Record<AnnouncementLevel, string> = {
  info: 'bg-accent/10 text-accent',
  maintenance: 'bg-status-degraded/15 text-status-degraded',
  incident: 'bg-status-down/15 text-status-down',
};

/** 終わったものは色を落とす。障害の復旧だけは「直った」ことを緑で伝える */
function tone(level: AnnouncementLevel, phase: AnnouncementPhase | null) {
  if (phase !== 'ended') return { border: BORDER[level], badge: BADGE[level] };
  if (level === 'incident') {
    return { border: 'border-l-status-up', badge: 'bg-status-up/10 text-status-up' };
  }
  return { border: 'border-l-line', badge: 'bg-surface-raised text-fg-muted' };
}

function period(item: Announcement, lang: Lang, dict: Dict): string {
  const at = (iso?: string) => (iso ? formatTime(new Date(iso), lang, true) : '');
  return fill(dict.announcementPeriod, { start: at(item.startsAt), end: at(item.endsAt) }).trim();
}

export function Announcements({
  items,
  categories,
  now,
  lang,
  dict,
}: {
  /** 表示するものだけを渡す（lib/announcements.ts の visibleAnnouncements） */
  items: Announcement[];
  categories: Category[];
  now: number;
  lang: Lang;
  dict: Dict;
}) {
  if (items.length === 0) return null;

  return (
    <section>
      <SectionHeading className="mb-2">{dict.announcements}</SectionHeading>

      <div className="space-y-2">
        {items.map((item) => {
          const body = localized(item.body, lang);
          const phase = announcementPhase(item, now);
          const { border, badge } = tone(item.level, phase);
          const category = categories.find((c) => c.id === item.categoryId);
          const labels = item.level === 'incident' ? dict.incidentPhase : dict.announcementPhase;
          const meta = [category && localized(category.name, lang), phase && period(item, lang, dict)]
            .filter(Boolean)
            .join(' · ');

          return (
            <article
              key={item.id}
              className={`rounded-lg border border-l-4 border-line bg-surface px-4 py-3 ${border}`}
            >
              {/* 狭い画面では日時を下に落とす。横並びのままだと見出しが不自然に折り返す */}
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                <h3 className="text-sm font-medium">
                  {phase && (
                    <span
                      className={`mr-2 inline-block rounded-full px-2 py-0.5 align-[1px] text-xs font-medium ${badge}`}
                    >
                      {labels[phase]}
                    </span>
                  )}
                  {localized(item.title, lang)}
                </h3>
                <time
                  dateTime={item.publishedAt}
                  className="order-first shrink-0 text-xs tabular-nums text-fg-subtle sm:order-none"
                >
                  {formatTime(new Date(item.publishedAt), lang, true)}
                </time>
              </div>
              {meta && <p className="mt-1 text-xs tabular-nums text-fg-subtle">{meta}</p>}
              {body && (
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-fg-muted">
                  {body}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
