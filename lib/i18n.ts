import type { AnnouncementPhase } from './announcements';
import type { Lang, ServiceStatus } from './types';

export const LANGS: Lang[] = ['ja', 'en'];
export const STORAGE_KEY_LANG = 'status-page:lang';
export const STORAGE_KEY_THEME = 'status-page:theme';

const dict = {
  ja: {
    siteTitle: 'サービス稼働状況',
    siteDescription:
      'はん（highemerly）が運営するサービス（個人が営む電気通信事業を含みます）の稼働状況一覧です。',
    contact: 'お問い合わせ',
    contactNote: '本ページおよびサービスについてのお問い合わせは、{name}までお願いします。',
    contactName: 'はん（highemerly）',
    anchorLabel: 'このサービスへのリンク',
    allOperational: 'すべてのサービスが正常に稼働しています',
    someDegraded: '一部のサービスで問題が発生しています',
    majorOutage: 'サービスに障害が発生しています',
    statusUnknown: '稼働状況を取得できていません',
    affectedServices: '問題のあるサービス',
    asOf: '{time} 時点',
    loading: '読み込み中',
    loadError: '稼働状況を取得できませんでした',
    retry: '再読み込み',
    range: '表示期間',
    hours: '{n}時間',
    uptime: '稼働率',
    responseTime: '応答時間',
    noData: 'データなし',
    openSite: 'サイトを開く',
    announcements: 'お知らせ',
    archive: '過去のお知らせ',
    lastUpdated: '最終更新: {time}',
    postedAt: '更新日時: {time}',
    backToTop: 'トップページに戻る',
    earlierUpdates: 'これまでの更新（{count}件）',
    archiveEmpty: 'お知らせはまだありません。',
    announcementPeriod: '{start} 〜 {end}',
    announcementPhase: {
      scheduled: '予定',
      ongoing: '実施中',
      monitoring: 'モニタリング中',
      ended: '終了',
    } as Record<AnnouncementPhase, string>,
    // 障害は「実施」ではないので言い分ける
    incidentPhase: {
      scheduled: '予定',
      ongoing: '対応中',
      monitoring: 'モニタリング中',
      ended: '復旧',
    } as Record<AnnouncementPhase, string>,
    olderFirst: '古い',
    newerLast: '新しい',
    theme: 'テーマ',
    themeLight: 'ライト',
    themeDark: 'ダーク',
    themeSystem: 'システム設定',
    language: '言語',
    status: {
      up: '正常',
      degraded: '一部で問題',
      down: '停止',
      unknown: '不明',
    } as Record<ServiceStatus, string>,
    bucketTooltip: '{start} 〜 {end}',
    autoReload: 'データは5分ごとに更新されます（表示の更新は再読み込みが必要です）。',
    version: 'バージョン',
    releaseNotes: 'リリースノート',
    releaseNotesFallback: '{tag} のリリースノート（{version} 単独のノートは未作成）',
    currentStatus: 'サマリー',
    servicesHeading: '各サービスのステータス',
    legend: '凡例',
    showDetails: '内訳を見る',
    hideDetails: '内訳を閉じる',
    legendBar: 'バー1本が{minutes}分を表します。',
    dependencies: '依存するクラウドサービス',
    dependenciesNote:
      'これらのサービスは、以下のクラウドサービスに支えられています。各社の稼働状況は、下のリンクから確認できます。',
    dependenciesInfra: '運用系',
    dependenciesMonitoring: '監視系',
  },
  en: {
    siteTitle: 'Service Status',
    siteDescription:
      'Operational status of services run by Han (highemerly), including telecommunications services operated as an individual.',
    contact: 'Contact',
    contactNote: 'For anything about this page or these services, please contact {name}.',
    contactName: 'Han (highemerly)',
    anchorLabel: 'Link to this service',
    allOperational: 'All services are operational',
    someDegraded: 'Some services are experiencing issues',
    majorOutage: 'Services are down',
    statusUnknown: 'Status is unavailable',
    affectedServices: 'Affected services',
    asOf: 'As of {time}',
    loading: 'Loading',
    loadError: 'Could not load service status',
    retry: 'Reload',
    range: 'Time range',
    hours: '{n}h',
    uptime: 'Uptime',
    responseTime: 'Response',
    noData: 'No data',
    openSite: 'Open site',
    announcements: 'Announcements',
    archive: 'Past announcements',
    lastUpdated: 'Last updated: {time}',
    postedAt: 'Updated: {time}',
    backToTop: 'Back to top page',
    earlierUpdates: 'Earlier updates ({count})',
    archiveEmpty: 'No announcements yet.',
    announcementPeriod: '{start} – {end}',
    announcementPhase: {
      scheduled: 'Scheduled',
      ongoing: 'In progress',
      monitoring: 'Monitoring',
      ended: 'Completed',
    } as Record<AnnouncementPhase, string>,
    incidentPhase: {
      scheduled: 'Scheduled',
      ongoing: 'Ongoing',
      monitoring: 'Monitoring',
      ended: 'Resolved',
    } as Record<AnnouncementPhase, string>,
    olderFirst: 'Older',
    newerLast: 'Newer',
    theme: 'Theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    language: 'Language',
    status: {
      up: 'Operational',
      degraded: 'Partial issues',
      down: 'Down',
      unknown: 'Unknown',
    } as Record<ServiceStatus, string>,
    bucketTooltip: '{start} – {end}',
    autoReload: 'Data is updated every 5 minutes — reload the page to see the latest',
    version: 'Version',
    releaseNotes: 'Release notes',
    releaseNotesFallback: 'Release notes for {tag} ({version} has none of its own)',
    currentStatus: 'Summary',
    servicesHeading: 'Status of each service',
    legend: 'Legend',
    showDetails: 'Show breakdown',
    hideDetails: 'Hide breakdown',
    legendBar: 'Each bar covers {minutes} minutes. ',
    dependencies: 'Dependencies',
    dependenciesNote:
      'These services are supported by the cloud providers below. You can check each provider’s own status from these links.',
    dependenciesInfra: 'Running',
    dependenciesMonitoring: 'Monitoring',
  },
} as const;

export type Dict = (typeof dict)['ja'];

export function getDict(lang: Lang): Dict {
  return dict[lang] as Dict;
}

/** '{n}時間' のような単純な差し込み */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
}

/**
 * 時刻の表示。withDate なら日付も付け、今年でなければ年も付ける
 * （過去のお知らせでは年をまたぐため）
 */
export function formatTime(date: Date, lang: Lang, withDate = false): string {
  const otherYear = date.getFullYear() !== new Date().getFullYear();
  return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-GB', {
    ...(withDate ? { month: 'short', day: 'numeric' } : {}),
    ...(withDate && otherYear ? { year: 'numeric' } : {}),
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * お知らせの日時。12 時間表記にし、日本時間で見ているときは JST を付ける
 * （障害の連絡は別の時間帯の人にも貼られるので、どこの時刻かを明示する）
 */
export function formatAnnouncementTime(date: Date, lang: Lang): string {
  const otherYear = date.getFullYear() !== new Date().getFullYear();
  const day = new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-GB', {
    month: 'short',
    day: 'numeric',
    ...(otherYear ? { year: 'numeric' } : {}),
  }).format(date);
  // 日本語でも本文の書き方に合わせて「9:30 PM」にする（ja-JP だと「午後9:30」になる）
  const time = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${day} ${time}${zone === 'Asia/Tokyo' || zone === 'Japan' ? ' JST' : ''}`;
}

/** 日付だけ（過去のお知らせ一覧の行頭） */
export function formatDate(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-GB', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

/** ブラウザの言語設定から初期値を決める */
export function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'ja';
  return navigator.language.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}
