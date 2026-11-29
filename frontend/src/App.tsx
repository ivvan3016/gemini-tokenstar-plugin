import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  SkyDataResponse,
  TokenMode,
  UpdateApplyResult,
  UpdateCheckResult,
} from './types/sky';
import { createTransport, type DataTransport } from './services/transport';
import { TopBar, type ActiveTab } from './components/TopBar';
import { UpdateModal } from './components/UpdateModal';
import { SkyTab } from './components/sky/SkyTab';
import { StatsTab } from './components/stats/StatsTab';
import { tr as translateLive, useI18n } from './i18n';

export interface AppProps {
  transportFactory?: () => Promise<DataTransport>;
  pollIntervalMs?: number;
}

const DEFAULT_POLL_INTERVAL_MS = 30_000;
const TOAST_DURATION_MS = 6_000;

function computeSkySignature(data: SkyDataResponse): string {
  const convSig = data.conversations
    .map(
      (c) =>
        `${c.id}|${c.total_tokens}|${c.non_cache_tokens}|${c.ended_at}|${c.last_status}|${c.subagent_calls_count}`,
    )
    .join(';');
  return `${data.conversations.length}::${convSig}`;
}

/** Root TokenStar Observatory application with dual-mode transport, silent 30s poll, and cross-tab linkage. */
export function App({
  transportFactory = () => createTransport(),
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
}: AppProps) {
  const { tr } = useI18n();
  const [data, setData] = useState<SkyDataResponse | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('sky');
  const [tokenMode, setTokenMode] = useState<TokenMode>('total');
  const [privacyMode, setPrivacyMode] = useState(false);
  const [transportMode, setTransportMode] = useState<'mcp' | 'http'>('http');

  const [focusStarId, setFocusStarId] = useState<string | null>(null);
  const [focusStatsStarId, setFocusStatsStarId] = useState<string | null>(null);
  const [highlightDate, setHighlightDate] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const [updateCheckResult, setUpdateCheckResult] = useState<UpdateCheckResult | null>(null);
  const [updateApplyResult, setUpdateApplyResult] = useState<UpdateApplyResult | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const transportRef = useRef<DataTransport | null>(null);
  const dataRef = useRef<SkyDataResponse | null>(null);
  const signatureRef = useRef<string | null>(null);
  const pollInFlightRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const factoryRef = useRef(transportFactory);
  factoryRef.current = transportFactory;

  const ensureTransport = useCallback(async (): Promise<DataTransport> => {
    let transport = transportRef.current;
    if (!transport) {
      transport = await factoryRef.current();
      transportRef.current = transport;
      setTransportMode(transport.mode);
    }
    return transport;
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(null);
  }, []);

  const applySkyResponse = useCallback((next: SkyDataResponse) => {
    dataRef.current = next;
    signatureRef.current = computeSkySignature(next);
    setData(next);
    setLastUpdatedAt(next.generated_at || new Date().toISOString());
    setError(null);
  }, []);

  useEffect(() => {
    let disposed = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const runInitialLoad = async () => {
      try {
        const transport = await factoryRef.current();
        if (disposed) {
          transport.dispose();
          return;
        }
        transportRef.current = transport;
        setTransportMode(transport.mode);

        const initial = await transport.getSkyData();
        if (disposed) return;
        applySkyResponse(initial);
      } catch (err) {
        if (disposed) return;
        const msg =
          err instanceof Error
            ? err.message
            : translateLive('加载本地星图数据失败', 'Failed to load local star map data');
        setError(msg);
      } finally {
        if (!disposed) {
          setLoading(false);
        }
      }
    };

    void runInitialLoad();

    if (pollIntervalMs > 0) {
      pollTimer = setInterval(() => {
        const transport = transportRef.current;
        if (disposed || !transport || pollInFlightRef.current || !dataRef.current) {
          return;
        }
        pollInFlightRef.current = true;
        void transport
          .getSkyData()
          .then((next) => {
            if (disposed) return;
            const prevData = dataRef.current;
            const prevSig = signatureRef.current;
            const nextSig = computeSkySignature(next);

            setLastUpdatedAt(next.generated_at || new Date().toISOString());

            if (prevData && prevSig !== nextSig) {
              const added = next.conversations.length - prevData.conversations.length;
              applySkyResponse(next);
              showToast(
                added > 0
                  ? translateLive(
                      `✦ 发现 ${added} 个新对话，星空已点亮`,
                      `✦ Discovered ${added} new ${added === 1 ? 'conversation' : 'conversations'} — sky illuminated`,
                    )
                  : translateLive(
                      '✦ 对话星图已同步更新，星空已点亮',
                      '✦ Star map synced and updated — sky illuminated',
                    ),
              );
            }
          })
          .catch(() => {
            // Silent poll failures stay non-blocking to preserve the active view.
          })
          .finally(() => {
            pollInFlightRef.current = false;
          });
      }, pollIntervalMs);
    }

    return () => {
      disposed = true;
      if (pollTimer !== null) {
        clearInterval(pollTimer);
      }
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (transportRef.current) {
        transportRef.current.dispose();
        transportRef.current = null;
      }
    };
  }, [applySkyResponse, pollIntervalMs, showToast]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing || loading) return;
    setIsRefreshing(true);
    try {
      const transport = await ensureTransport();
      const next = await transport.refresh();
      applySkyResponse(next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : tr('刷新数据失败', 'Failed to refresh data');
      if (dataRef.current) {
        showToast(tr(`刷新失败：${msg}`, `Refresh failed: ${msg}`));
      } else {
        setError(msg);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, loading, applySkyResponse, ensureTransport, showToast, tr]);

  const handleTogglePrivacy = useCallback(() => {
    setPrivacyMode((prev) => !prev);
  }, []);

  const handleLocateStarInSky = useCallback((starId: string) => {
    setHighlightDate(null);
    setFocusStarId(starId);
    setActiveTab('sky');
  }, []);

  const handleHighlightDateInSky = useCallback((date: string) => {
    setFocusStarId(null);
    setHighlightDate(date);
    setActiveTab('sky');
  }, []);

  const handleJumpToStats = useCallback((starId: string) => {
    setFocusStatsStarId(starId);
    setActiveTab('stats');
  }, []);

  const handleClearFocus = useCallback(() => {
    setFocusStarId(null);
  }, []);

  const handleClearHighlightDate = useCallback(() => {
    setHighlightDate(null);
  }, []);

  const handleClearFocusStatsStar = useCallback(() => {
    setFocusStatsStarId(null);
  }, []);

  const handleSaveExportPng = useCallback(async (pngBase64: string, filename: string) => {
    const transport = transportRef.current;
    if (!transport?.saveExportPng) return null;
    return transport.saveExportPng(pngBase64, filename);
  }, []);

  const handleCheckUpdate = useCallback(async () => {
    if (isCheckingUpdate || isApplyingUpdate) return;
    setIsCheckingUpdate(true);
    setUpdateError(null);
    setUpdateApplyResult(null);
    try {
      const transport = await ensureTransport();
      if (!transport.checkUpdate) {
        setUpdateError(
          tr('当前运行模式不支持在线检查更新。', 'Update checks are not supported in the current mode.'),
        );
        return;
      }
      const res = await transport.checkUpdate();
      setUpdateCheckResult(res);
      if (res.status === 'error' && res.error) {
        setUpdateError(res.error);
      }
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : tr('检查更新失败', 'Failed to check for updates'),
      );
    } finally {
      setIsCheckingUpdate(false);
    }
  }, [isCheckingUpdate, isApplyingUpdate, ensureTransport, tr]);

  const handleOpenUpdateModal = useCallback(() => {
    setUpdateModalOpen(true);
    if (!isApplyingUpdate && !updateApplyResult) {
      void handleCheckUpdate();
    }
  }, [isApplyingUpdate, updateApplyResult, handleCheckUpdate]);

  const handleCloseUpdateModal = useCallback(() => {
    if (!isApplyingUpdate) {
      setUpdateModalOpen(false);
    }
  }, [isApplyingUpdate]);

  const handleApplyUpdate = useCallback(
    async (tag?: string) => {
      if (isApplyingUpdate) return;
      setIsApplyingUpdate(true);
      setUpdateError(null);
      try {
        const transport = await ensureTransport();
        if (!transport.applyUpdate) {
          throw new Error(
            tr(
              '当前运行环境不支持插件内自动更新。',
              'In-plugin auto-update is not supported in the current environment.',
            ),
          );
        }
        const res = await transport.applyUpdate(tag);
        setUpdateApplyResult(res);
      } catch (err) {
        setUpdateError(
          err instanceof Error
            ? err.message
            : tr('下载或安装更新失败', 'Failed to download or install update'),
        );
      } finally {
        setIsApplyingUpdate(false);
      }
    },
    [isApplyingUpdate, ensureTransport, tr],
  );

  const handleOpenExternalUrl = useCallback(async (url: string) => {
    const transport = transportRef.current;
    if (transport?.openExternalUrl) {
      await transport.openExternalUrl(url);
      return;
    }
    if (/^https?:\/\//i.test(url) && typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, []);

  const stars = data?.conversations ?? [];
  const sources = data?.sources ?? [];
  const scanDurationMs = data?.scan_duration_ms ?? 0;

  return (
    <div className="ts-app">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        tokenMode={tokenMode}
        onTokenModeChange={setTokenMode}
        privacyMode={privacyMode}
        onTogglePrivacy={handleTogglePrivacy}
        lastUpdatedAt={lastUpdatedAt}
        sources={sources}
        isLoading={loading}
        isRefreshing={isRefreshing}
        onRefresh={() => void handleRefresh()}
        onOpenUpdate={handleOpenUpdateModal}
        hasUpdateAvailable={Boolean(updateCheckResult?.has_update && !updateApplyResult)}
        isCheckingUpdate={isCheckingUpdate}
      />

      <UpdateModal
        isOpen={updateModalOpen}
        isChecking={isCheckingUpdate}
        isApplying={isApplyingUpdate}
        checkResult={updateCheckResult}
        applyResult={updateApplyResult}
        error={updateError}
        onClose={handleCloseUpdateModal}
        onRecheck={() => void handleCheckUpdate()}
        onApplyUpdate={(tag) => void handleApplyUpdate(tag)}
        onOpenExternalUrl={(url) => void handleOpenExternalUrl(url)}
      />

      {toastMessage && (
        <div className="ts-toast" role="status" aria-live="polite">
          <span>{toastMessage}</span>
          <button
            type="button"
            className="ts-icon-close"
            aria-label={tr('关闭提示', 'Dismiss notification')}
            onClick={dismissToast}
          >
            ×
          </button>
        </div>
      )}

      <main
        className={`ts-main ${activeTab === 'sky' ? 'ts-main--sky' : 'ts-main--stats'}`}
      >
        {loading && !data ? (
          <div className="ts-status-overlay">
            <div className="ts-panel ts-status-card">
              <div className="ts-status-emblem" aria-hidden="true">✦</div>
              <h2>{tr('正在观测本地对话星图…', 'Observing local conversation sky…')}</h2>
              <p>
                {tr(
                  '正在以只读方式扫描并汇聚您的 Gemini 对话记录。',
                  'Scanning and aggregating your Gemini conversation logs in read-only mode.',
                )}
              </p>
            </div>
          </div>
        ) : error && !data ? (
          <div className="ts-status-overlay">
            <div className="ts-panel ts-status-card is-error">
              <h2>{tr('星图加载受阻', 'Unable to load star map')}</h2>
              <p>{error}</p>
              <button
                type="button"
                className="ts-accent-btn"
                onClick={() => void handleRefresh()}
              >
                {tr('重试加载', 'Retry')}
              </button>
            </div>
          </div>
        ) : activeTab === 'sky' ? (
          <SkyTab
            stars={stars}
            tokenMode={tokenMode}
            privacyMode={privacyMode}
            highlightDate={highlightDate}
            focusStarId={focusStarId}
            onClearFocus={handleClearFocus}
            onClearHighlightDate={handleClearHighlightDate}
            onJumpToStats={handleJumpToStats}
            onSaveExportPng={transportMode === 'mcp' ? handleSaveExportPng : undefined}
            onNotify={showToast}
          />
        ) : (
          <StatsTab
            stars={stars}
            sources={sources}
            scanDurationMs={scanDurationMs}
            tokenMode={tokenMode}
            privacyMode={privacyMode}
            focusStatsStarId={focusStatsStarId}
            onClearFocusStatsStar={handleClearFocusStatsStar}
            onLocateStarInSky={handleLocateStarInSky}
            onHighlightDateInSky={handleHighlightDateInSky}
          />
        )}
      </main>
    </div>
  );
}
