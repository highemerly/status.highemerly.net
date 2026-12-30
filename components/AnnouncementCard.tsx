'use client';

import { Linkify } from './Linkify';
import { localized } from '@/lib/status';
import {
  announcementAnchor,
  announcementPhase,
  announcementUrl,
  lastPostedAt,
  type AnnouncementPhase,
} from '@/lib/announcements';
import { fill, formatAnnouncementTime, type Dict } from '@/lib/i18n';
import type {
  Announcement,
  AnnouncementLevel,
  Category,
  Lang,
  Localized,
} from '@/lib/types';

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

const MONITORING = { border: 'border-l-accent', badge: 'bg-accent/10 text-accent' };
const ENDED_INCIDENT = { border: 'border-l-status-up', badge: 'bg-status-up/10 text-status-up' };
const ENDED_OTHER = { border: 'border-l-line', badge: 'bg-surface-raised text-fg-muted' };

/** 直って様子を見ている間は警告の色を外し、終わったものは色を落とす。障害の復旧だけは「直った」ことを緑で伝える */
export function announcementTone(level: AnnouncementLevel, phase: AnnouncementPhase | null) {
  if (phase === 'monitoring') return MONITORING;
  if (phase !== 'ended') return { border: BORDER[level], badge: BADGE[level] };
  return level === 'incident' ? ENDED_INCIDENT : ENDED_OTHER;
}

/** 段階のバッジ（予定・対応中・復旧など）。期間の無いお知らせには出さない */
export function PhaseBadge({
  item,
  now,
  dict,
  className = '',
}: {
  item: Announcement;
  now: number;
  dict: Dict;
  className?: string;
}) {
  const phase = announcementPhase(item, now);
  if (!phase) return null;
  const labels = item.level === 'incident' ? dict.incidentPhase : dict.announcementPhase;
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 align-[1px] text-xs font-medium ${
        announcementTone(item.level, phase).badge
      } ${className}`}
    >
      {labels[phase]}
    </span>
  );
}

function period(item: Announcement, lang: Lang, dict: Dict): string {
  const at = (iso?: string) => (iso ? formatAnnouncementTime(new Date(iso), lang) : '');
  return fill(dict.announcementPeriod, { start: at(item.startsAt), end: at(item.endsAt) }).trim();
}

function PostTime({
  at,
  label,
  lang,
  children,
}: {
  at: string;
  label: string;
  lang: Lang;
  children?: React.ReactNode;
}) {
  return (
    <p className="mt-0.5 text-xs tabular-nums text-fg-subtle">
      <time dateTime={at}>{fill(label, { time: formatAnnouncementTime(new Date(at), lang) })}</time>
      {children}
    </p>
  );
}

function Body({ text, className }: { text: string; className: string }) {
  return (
    <p className={`mt-1.5 whitespace-pre-line text-sm leading-relaxed ${className}`}>
      <Linkify text={text} />
    </p>
  );
}

interface Post {
  at: string;
  body?: Localized;
  closes?: boolean;
}

/**
 * お知らせ 1 件。トップと個別ページで共通。
 * latestOnly（トップ用）なら最新の投稿だけを出し、見出しと「これまでの更新」から個別ページへ送る。
 * 続報が増えるとトップが縦に伸び、肝心のサービスの状態が下へ押し出されるため。
 */
export function AnnouncementCard({
  item,
  categories,
  now,
  lang,
  dict,
  latestOnly = false,
}: {
  item: Announcement;
  categories: Category[];
  now: number;
  lang: Lang;
  dict: Dict;
  latestOnly?: boolean;
}) {
  const phase = announcementPhase(item, now);
  const { border } = announcementTone(item.level, phase);
  const category = categories.find((c) => c.id === item.categoryId);
  const labels = item.level === 'incident' ? dict.incidentPhase : dict.announcementPhase;
  const meta = [category && localized(category.name, lang), phase && period(item, lang, dict)]
    .filter(Boolean)
    .join(' · ');

  // 続報があれば、最初の投稿も含めて新しい順に並べる
  const posts: Post[] = item.updates?.length
    ? [{ at: item.publishedAt, body: item.body }, ...item.updates].reverse()
    : [];
  const earlier = latestOnly ? Math.max(posts.length - 1, 0) : 0;
  const body = localized(posts.length > 0 ? posts[0].body : item.body, lang);
  const latest = lastPostedAt(item);
  const title = localized(item.title, lang);

  return (
    <article
      id={announcementAnchor(item.id)}
      className={`scroll-mt-6 rounded-lg border border-l-4 border-line bg-surface px-4 py-3 ${border}`}
    >
      <h3 className="text-sm font-medium">
        <PhaseBadge item={item} now={now} dict={dict} className="mr-2" />
        {latestOnly ? (
          <a href={announcementUrl(item.id)} className="hover:underline">
            {title}
          </a>
        ) : (
          title
        )}
      </h3>
      {meta && <p className="mt-1 text-xs tabular-nums text-fg-subtle">{meta}</p>}
      {/* 個別ページで続報があるときは、投稿ごとに日時が出るので省く */}
      {(latestOnly || posts.length === 0) && (
        <PostTime at={latest} label={latestOnly ? dict.lastUpdated : dict.postedAt} lang={lang} />
      )}

      {posts.length > 0 && !latestOnly ? (
        <ol className="mt-3 space-y-5 border-l border-line pl-3">
          {posts.map((post, i) => {
            const text = localized(post.body, lang);
            return (
              <li key={`${post.at}-${i}`}>
                <PostTime at={post.at} label={dict.postedAt} lang={lang}>
                  {post.closes && (
                    <span
                      className={`ml-2 rounded-full px-1.5 py-px font-medium ${
                        item.level === 'incident' ? ENDED_INCIDENT.badge : ENDED_OTHER.badge
                      }`}
                    >
                      {labels.ended}
                    </span>
                  )}
                </PostTime>
                {text && (
                  <Body text={text} className={i === 0 ? 'text-fg-muted' : 'text-fg-subtle'} />
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        body && <Body text={body} className="text-fg-muted" />
      )}
      {earlier > 0 && (
        <p className="mt-2 text-xs">
          <a href={announcementUrl(item.id)} className="text-accent hover:underline">
            {fill(dict.earlierUpdates, { count: String(earlier) })}
          </a>
        </p>
      )}
    </article>
  );
}
