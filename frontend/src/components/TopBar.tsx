import { useEffect, useRef, useState } from 'react';
import type { SourceScanReport, TokenMode } from '../types/sky';
import { useI18n, type Locale } from '../i18n';

export type ActiveTab = 'sky' | 'stats';

export interface TopBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  tokenMode: TokenMode;
  onTokenModeChange: (mode: TokenMode) => void;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  lastUpdatedAt: string | null;
  sources: SourceScanReport[];
  isLoading?: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  onOpenUpdate?: () => void;
  hasUpdateAvailable?: boolean;
  isCheckingUpdate?: boolean;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatClockTime(iso: string | null): string {
  if (!iso) return '--:--:--';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '--:--:--';
  const date = new Date(ms);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function sourceDisplayName(source: SourceScanReport['source'], locale: Locale): string {
  if (source === 'antigravity') {
    return locale === 'zh' ? 'Antigravity 日志' : 'Antigravity Logs';
  }
  return locale === 'zh' ? 'Gemini CLI 日志' : 'Gemini CLI Logs';
}

/** Global single-row observatory HUD with tab switch, token mode, privacy mode, and sync controls. */
export function TopBar({
  activeTab,
  onTabChange,
  tokenMode,
  onTokenModeChange,
  privacyMode,
  onTogglePrivacy,
  lastUpdatedAt,
  sources,
  isLoading = false,
  isRefreshing,
  onRefresh,
  onOpenUpdate,
  hasUpdateAvailable = false,
  isCheckingUpdate = false,
}: TopBarProps) {
  const { locale, tr } = useI18n();
  const [warningsOpen, setWarningsOpen] = useState(false);
  const warningsWrapRef = useRef<HTMLDivElement | null>(null);

  const sourcesWithWarnings = sources.filter((s) => s.warnings.length > 0);
  const totalWarnings = sourcesWithWarnings.reduce((sum, s) => sum + s.warnings.length, 0);
  const formattedTime = formatClockTime(lastUpdatedAt);

  useEffect(() => {
    if (!warningsOpen) return;
    const handleDocMouseDown = (event: MouseEvent) => {
      if (
        warningsWrapRef.current &&
        !warningsWrapRef.current.contains(event.target as Node)
      ) {
        setWarningsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setWarningsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleDocMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [warningsOpen]);

  useEffect(() => {
    if (totalWarnings === 0 && warningsOpen) {
      setWarningsOpen(false);
    }
  }, [totalWarnings, warningsOpen]);

  return (
    <header className="ts-topbar" role="banner">
      <div className="ts-topbar-left">
        <div
          className="ts-brand"
          title={tr(
            'TokenStar · 对话星空与用量观测台',
            'TokenStar · Conversation Sky & Usage Observatory',
          )}
        >
          <svg
            className="ts-brand-emblem"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9.5" fill="rgba(158, 203, 255, 0.12)" stroke="rgba(158, 203, 255, 0.35)" strokeWidth="1" />
            <path
              d="M12 3.5 L13.4 10.6 L20.5 12 L13.4 13.4 L12 20.5 L10.6 13.4 L3.5 12 L10.6 10.6 Z"
              fill="#ffe3a3"
            />
            <circle cx="12" cy="12" r="2.2" fill="#ffffff" />
          </svg>
          <span className="ts-brand-name">TokenStar</span>
        </div>

        <nav className="ts-tab-switch" role="tablist" aria-label={tr('主视图切换', 'Main view switcher')}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sky'}
            className={`ts-tab-btn${activeTab === 'sky' ? ' is-active' : ''}`}
            onClick={() => onTabChange('sky')}
          >
            {tr('✦ 星空', '✦ Sky')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stats'}
            className={`ts-tab-btn${activeTab === 'stats' ? ' is-active' : ''}`}
            onClick={() => onTabChange('stats')}
          >
            {tr('◈ 统计', '◈ Stats')}
          </button>
        </nav>
      </div>

      <div className="ts-topbar-right">
        <div className="ts-segmented" role="group" aria-label={tr('Token 统计口径', 'Token calculation mode')}>
          <button
            type="button"
            aria-pressed={tokenMode === 'total'}
            className={`ts-seg-btn${tokenMode === 'total' ? ' is-active' : ''}`}
            onClick={() => onTokenModeChange('total')}
            title={tr(
              '含缓存：Input + Cache Read + Output',
              'All tokens: Input + Cache Read + Output',
            )}
          >
            {tr('含缓存', 'With Cache')}
          </button>
          <button
            type="button"
            aria-pressed={tokenMode === 'non_cache'}
            className={`ts-seg-btn${tokenMode === 'non_cache' ? ' is-active' : ''}`}
            onClick={() => onTokenModeChange('non_cache')}
            title={tr('仅新增：Input + Output', 'New tokens: Input + Output')}
          >
            {tr('仅新增', 'New Only')}
          </button>
        </div>

        <button
          type="button"
          aria-pressed={privacyMode}
          className={`ts-hud-pill${privacyMode ? ' is-active' : ''}`}
          onClick={onTogglePrivacy}
          title={tr(
            '隐藏对话标题，统一脱敏为星体编号',
            'Hide conversation titles and mask them as star numbers',
          )}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {privacyMode ? (
              <>
                <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-3.16 4.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </>
            ) : (
              <>
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
          <span>{tr('隐私模式', 'Privacy')}</span>
        </button>

        <div className="ts-sync-group">
          <span className="ts-sync-time" title={tr(`最近更新于 ${formattedTime}`, `Updated ${formattedTime}`)}>
            <span className="ts-sync-label">{tr('最近更新于 ', 'Updated ')}</span>
            <span className="ts-tabular">{formattedTime}</span>
          </span>

          {totalWarnings > 0 && (
            <div className="ts-warnings-wrap" ref={warningsWrapRef}>
              <button
                type="button"
                aria-label={tr('扫描警告', 'Scan warnings')}
                aria-expanded={warningsOpen}
                className={`ts-warn-btn${warningsOpen ? ' is-active' : ''}`}
                onClick={() => setWarningsOpen((v) => !v)}
                title={tr(
                  `存在 ${totalWarnings} 条非阻塞扫描提醒`,
                  `${totalWarnings} non-blocking scan ${totalWarnings === 1 ? 'warning' : 'warnings'}`,
                )}
              >
                <span aria-hidden="true">⚠</span>
                <span className="ts-tabular">{totalWarnings}</span>
              </button>

              {warningsOpen && (
                <div
                  className="ts-warnings-popover"
                  role="dialog"
                  aria-label={tr('数据源扫描警告详情', 'Data source scan warning details')}
                >
                  <div className="ts-warnings-header">
                    <span>
                      {tr(
                        `数据源扫描提醒（${totalWarnings}）`,
                        `Data source scan warnings (${totalWarnings})`,
                      )}
                    </span>
                    <button
                      type="button"
                      className="ts-icon-close"
                      aria-label={tr('关闭警告弹窗', 'Close warnings popover')}
                      onClick={() => setWarningsOpen(false)}
                    >
                      ×
                    </button>
                  </div>
                  <div className="ts-warnings-list">
                    {sourcesWithWarnings.map((src) => (
                      <div key={`${src.source}:${src.directory}`} className="ts-warning-source">
                        <div className="ts-warning-source-title">{sourceDisplayName(src.source, locale)}</div>
                        <div className="ts-warning-source-dir">{src.directory}</div>
                        <ul>
                          {src.warnings.map((w, idx) => (
                            <li key={idx}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className={`ts-hud-pill ts-refresh-btn${isRefreshing ? ' is-refreshing' : ''}`}
            disabled={isRefreshing || isLoading}
            onClick={onRefresh}
            aria-label={tr('刷新数据', 'Refresh data')}
          >
            <svg
              className={isRefreshing ? 'ts-spin' : undefined}
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{isRefreshing ? tr('刷新中', 'Refreshing') : tr('刷新', 'Refresh')}</span>
          </button>

          {onOpenUpdate && (
            <button
              type="button"
              className={`ts-hud-pill ts-update-btn${hasUpdateAvailable ? ' is-update-available' : ''}`}
              onClick={onOpenUpdate}
              aria-label={tr('检查更新', 'Check for updates')}
              title={
                hasUpdateAvailable
                  ? tr('发现新版本，点击查看与更新', 'New version available — click to view and update')
                  : tr('检查插件版本更新', 'Check for plugin updates')
              }
            >
              <svg
                className={isCheckingUpdate ? 'ts-spin' : undefined}
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5" />
                <polyline points="6 11 12 5 18 11" />
                <path d="M5 19h14" />
              </svg>
              <span>{tr('检查更新', 'Updates')}</span>
              {hasUpdateAvailable && <span className="ts-update-dot" aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
