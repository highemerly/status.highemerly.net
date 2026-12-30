'use client';

import { useEffect, useState } from 'react';
import { Header } from './Header';
import { usePreferences } from '@/lib/usePreferences';
import { getDict, type Dict } from '@/lib/i18n';
import type { Lang } from '@/lib/types';

/**
 * トップ以外のページの外枠。言語・テーマの切り替えはトップと共通（localStorage）。
 *
 * 中身はビルド時の HTML に入っているが、段階（予定・対応中・復旧）と時刻の表示は
 * 見ている時点とブラウザのタイムゾーンで決まるので、マウント後に描き直す。
 */
export function SubPage({
  children,
}: {
  children: (ctx: { lang: Lang; dict: Dict; now: number }) => React.ReactNode;
}) {
  const { lang, setLang, theme, setTheme, ready } = usePreferences();
  const dict = getDict(lang);
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), []);

  return (
    <main className="mx-auto max-w-page px-4 py-8 sm:py-12">
      <div className={ready && now ? '' : 'invisible'}>
        <Header
          lang={lang}
          onLangChange={setLang}
          theme={theme}
          onThemeChange={setTheme}
          dict={dict}
          description={false}
        />
        <div className="mt-6">{children({ lang, dict, now })}</div>
        <p className="mt-8 text-sm">
          <a href="/" className="text-accent hover:underline">
            {dict.backToTop}
          </a>
        </p>
      </div>
    </main>
  );
}
