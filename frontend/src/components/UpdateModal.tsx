import { useEffect } from 'react';
import type { UpdateApplyResult, UpdateCheckResult } from '../types/sky';
import { useI18n, type Locale } from '../i18n';

export interface UpdateModalProps {
  isOpen: boolean;
  isChecking: boolean;
  isApplying: boolean;
  checkResult: UpdateCheckResult | null;
  applyResult: UpdateApplyResult | null;
  error: string | null;
  onClose: () => void;
  onRecheck: () => void;
  onApplyUpdate: (tag?: string) => void;
  onOpenExternalUrl: (url: string) => void;
}

function formatPublishedDate(iso: string | null, locale: Locale): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function getApplyResultCopy(
  result: UpdateApplyResult,
  locale: Locale,
): { headline: string; subhint: string | null } {
  if (locale === 'zh') {
    return {
      headline: result.message,
      subhint: result.restart_required
        ? `更新文件已写入插件目录。${result.sync_deferred ? '检测到后端进程正在运行，' : ''}关闭并重新打开 Antigravity 时将自动加载最新版本并同步后端依赖。`
        : null,
    };
  }

  if (result.status === 'updated' && result.restart_required) {
    return {
      headline: `Updated to v${result.updated_version} (restart required)`,
      subhint: `Update files have been written to the plugin directory. ${
        result.sync_deferred ? 'An active backend process was detected; close' : 'Close'
      } and reopen Antigravity to load the latest version and sync backend dependencies.`,
    };
  }

  return {
    headline: `Updated frontend UI to v${result.updated_version}; reopen TokenStar to apply.`,
    subhint: null,
  };
}

/** Dark-glass modal for on-demand GitHub Release version check and in-plugin self-update. */
export function UpdateModal({
  isOpen,
  isChecking,
  isApplying,
  checkResult,
  applyResult,
  error,
  onClose,
  onRecheck,
  onApplyUpdate,
  onOpenExternalUrl,
}: UpdateModalProps) {
  const { locale, tr } = useI18n();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isApplying) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isApplying, onClose]);

  if (!isOpen) return null;

  const publishedDate = formatPublishedDate(checkResult?.published_at ?? null, locale);
  const effectiveError =
    error || (checkResult?.status === 'error' ? checkResult.error : null);
  const currentVersionLabel = applyResult
    ? applyResult.updated_version
    : checkResult?.current_version;
  const applyCopy = applyResult ? getApplyResultCopy(applyResult, locale) : null;

  return (
    <div
      className="ts-update-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isApplying) {
          onClose();
        }
      }}
    >
      <div
        className="ts-panel ts-update-modal"
        role="dialog"
        aria-modal="true"
        aria-label={tr('插件版本与更新', 'Plugin version and updates')}
      >
        <div className="ts-update-header">
          <div className="ts-update-title-group">
            <span className="ts-update-emblem" aria-hidden="true">✦</span>
            <h2 className="ts-update-title">{tr('版本与更新', 'Version & Updates')}</h2>
          </div>
          <button
            type="button"
            className="ts-icon-close"
            aria-label={tr('关闭更新弹窗', 'Close update dialog')}
            disabled={isApplying}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="ts-update-body">
          <div className="ts-update-versions">
            <span className="ts-version-pill">
              {tr('当前版本', 'Current')}{' '}
              <strong className="ts-tabular">
                {currentVersionLabel ? `v${currentVersionLabel}` : tr('读取中…', 'Loading…')}
              </strong>
            </span>
            {checkResult?.latest_version && (
              <span
                className={`ts-version-pill${checkResult.has_update && !applyResult ? ' is-highlight' : ''}`}
              >
                {tr('最新版本', 'Latest')}{' '}
                <strong className="ts-tabular">v{checkResult.latest_version}</strong>
              </span>
            )}
          </div>

          {isChecking && (
            <div className="ts-update-banner is-info">
              <span className="ts-spin" aria-hidden="true">↻</span>
              <span>
                {tr('正在检查 GitHub 最新版本…', 'Checking GitHub for the latest release…')}
              </span>
            </div>
          )}

          {!isChecking && applyResult && applyCopy && (
            <div
              className={`ts-update-banner ${applyResult.restart_required ? 'is-restart' : 'is-ready'}`}
              role="status"
            >
              <strong>{applyCopy.headline}</strong>
              {applyCopy.subhint && (
                <p className="ts-update-subhint">{applyCopy.subhint}</p>
              )}
            </div>
          )}

          {!isChecking && !applyResult && effectiveError && (
            <div className="ts-update-banner is-error" role="alert">
              <span>{effectiveError}</span>
            </div>
          )}

          {!isChecking && !applyResult && checkResult?.status === 'ok' && !checkResult.has_update && (
            <div className="ts-update-banner is-ready">
              <strong>{tr('已是最新版本', 'You are on the latest version')}</strong>
              {publishedDate && (
                <span className="ts-update-meta">
                  {tr(`当前发行版发布日期：${publishedDate}`, `Released on ${publishedDate}`)}
                </span>
              )}
            </div>
          )}

          {!isChecking && !applyResult && checkResult?.status === 'ok' && checkResult.has_update && (
            <div className="ts-update-available">
              <div className="ts-update-banner is-available">
                <strong>
                  {tr(
                    `发现新版本 v${checkResult.latest_version}`,
                    `New version v${checkResult.latest_version} available`,
                  )}
                </strong>
                {publishedDate && (
                  <span className="ts-update-meta">
                    {tr(`发布于 ${publishedDate}`, `Published ${publishedDate}`)}
                  </span>
                )}
              </div>

              {checkResult.release_notes && (
                <div className="ts-update-notes-wrap">
                  <div className="ts-update-notes-label">{tr('更新说明', 'Release Notes')}</div>
                  <pre className="ts-update-notes">{checkResult.release_notes}</pre>
                </div>
              )}

              {!checkResult.can_self_update && (
                <div className="ts-update-banner is-info">
                  <span>
                    {checkResult.has_bundle_asset
                      ? tr(
                          '当前处于开发仓库或独立网页模式，请前往 GitHub Release 下载更新，或在仓库目录执行 ',
                          'Running in development repository or standalone web mode. Download the update from GitHub Release, or run ',
                        )
                      : tr(
                          '该 GitHub Release 未附带离线安装压缩包（tokenstar-plugin.zip），请前往 GitHub Release 手动更新或执行 ',
                          'This GitHub Release does not include an offline bundle (tokenstar-plugin.zip). Update manually from GitHub Release or run ',
                        )}
                    <code className="ts-diag-code">git pull</code>
                    {checkResult.has_bundle_asset
                      ? tr(' 更新。', ' in the repository directory.')
                      : tr('。', '.')}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="ts-update-actions">
          {!applyResult && (
            <button
              type="button"
              className="ts-ghost-btn"
              disabled={isChecking || isApplying}
              onClick={onRecheck}
            >
              {tr('重新检查', 'Check Again')}
            </button>
          )}

          {checkResult?.release_url && (
            <button
              type="button"
              className="ts-ghost-btn"
              disabled={isApplying}
              onClick={() => onOpenExternalUrl(checkResult.release_url)}
            >
              {tr('查看 GitHub Release', 'View GitHub Release')}
            </button>
          )}

          {!applyResult && checkResult?.has_update && checkResult.can_self_update && (
            <button
              type="button"
              className="ts-accent-btn"
              disabled={isChecking || isApplying}
              onClick={() => onApplyUpdate(checkResult.tag_name ?? undefined)}
            >
              {isApplying
                ? tr('正在下载并安装更新…', 'Downloading & installing update…')
                : tr('立即更新', 'Update Now')}
            </button>
          )}

          {applyResult && (
            <button
              type="button"
              className="ts-accent-btn"
              onClick={onClose}
            >
              {tr('完成', 'Done')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
