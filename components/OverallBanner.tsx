'use client';

import { BADGE_TONE, LiveDot } from './StatusBadge';
import { StatusIcon } from './StatusIcon';
import { localized } from '@/lib/status';
import { fill, formatTime, type Dict } from '@/lib/i18n';
import type { Category, Lang, ServiceStatus } from '@/lib/types';

export interface AffectedCategory {
  category: Category;
  status: ServiceStatus;
}

/**
 * 同じアンカーを続けて押すと hashchange が起きず、カードへ移動しない
 * （下へ読み進めてから戻り、もう一度押した場合など）。そのときは自分で起こす。
 * カード側（CategoryCard）は hashchange を受けて開き、スクロールする
 */
function jumpTo(id: string) {
  return () => {
    if (decodeURIComponent(window.location.hash.slice(1)) === id) {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  };
}

const HEADLINE: Record<ServiceStatus, keyof Dict> = {
  up: 'allOperational',
  degraded: 'someDegraded',
  down: 'majorOutage',
  unknown: 'statusUnknown',
};

const TONE: Record<ServiceStatus, string> = {
  up: 'border-status-up/30 bg-status-up/5',
  degraded: 'border-status-degraded/40 bg-status-degraded/10',
  down: 'border-status-down/40 bg-status-down/10',
  unknown: 'border-line bg-surface',
};

export function OverallBanner({
  status,
  affected,
  updatedAt,
  lang,
  dict,
}: {
  status: ServiceStatus;
  /** 問題のあるサービス（config の順）。見出しの「一部のサービス」がどれかを示す */
  affected: AffectedCategory[];
  updatedAt: string;
  lang: Lang;
  dict: Dict;
}) {
  return (
    <div className={`rounded-lg border px-4 py-4 sm:px-5 ${TONE[status]}`}>
      <div className="flex items-center gap-3">
        <LiveDot status={status} size={20} />
        <p className="text-base font-semibold sm:text-lg">
          {dict[HEADLINE[status]] as string}
        </p>
      </div>
      {affected.length > 0 && (
        <ul aria-label={dict.affectedServices} className="mt-2 flex flex-wrap gap-1.5 pl-8">
          {affected.map(({ category, status: s }) => (
            <li key={category.id}>
              <a
                href={`#${category.id}`}
                onClick={jumpTo(category.id)}
                title={dict.status[s]}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium transition-opacity hover:opacity-75 ${BADGE_TONE[s]}`}
              >
                <StatusIcon status={s} size={11} />
                {localized(category.name, lang)}
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 pl-8 text-xs tabular-nums text-fg-muted">
        {fill(dict.asOf, { time: formatTime(new Date(updatedAt), lang, true) })}
      </p>
    </div>
  );
}
