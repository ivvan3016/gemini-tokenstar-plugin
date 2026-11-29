import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ConversationStar,
  RequestStar,
  SkyDataResponse,
  SourceScanReport,
  UpdateApplyResult,
  UpdateCheckResult,
} from '../types/sky';
import type { DataTransport } from '../services/transport';
import {
  detectSystemLocale,
  getCurrentLocale,
  parseLocaleTag,
  resetHostLocale,
  setHostLocale,
  useI18n,
} from '../i18n';
import { getDisplayTitle } from '../logic/filters';
import { buildSubagentClusters, computeStarPositions } from '../logic/starLayout';
import {
  computeFitCamera,
  exportSkyPng,
  worldToScreen,
  type CameraState,
} from '../components/sky/StarCanvas';
import { DetailDrawer } from '../components/sky/DetailDrawer';
import { App } from '../App';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CJK_REGEX = /[\u4e00-\u9fff]/;

function assertNoCjk(rootEl: HTMLElement): void {
  expect(rootEl.textContent ?? '').not.toMatch(CJK_REGEX);
  const attrs = ['aria-label', 'title', 'placeholder', 'alt'] as const;
  for (const el of rootEl.querySelectorAll('*')) {
    for (const attr of attrs) {
      const value = el.getAttribute(attr);
      if (value) {
        expect(value).not.toMatch(CJK_REGEX);
      }
    }
  }
}

function makeEnglishRequest(overrides: Partial<RequestStar> = {}): RequestStar {
  return {
    id: 'conv-en-1:0',
    conversation_id: 'conv-en-1',
    session_id: 'conv-en-1',
    step_index: 0,
    turn_index: 1,
    created_at: '2026-06-15T09:00:00Z',
    local_date: '2026-06-15',
    model: 'gemini-2.5-pro',
    input_tokens: 1200,
    cache_read_tokens: 3600,
    output_tokens: 600,
    total_tokens: 5400,
    non_cache_tokens: 1800,
    tool_calls_count: 2,
    subagent_calls_count: 1,
    status: 'COMPLETED',
    is_subagent: false,
    subagent_role: '',
    celestial_type: 'binary',
    celestial_reason: '',
    ...overrides,
  };
}

function makeEnglishStar(overrides: Partial<ConversationStar> = {}): ConversationStar {
  const input = overrides.input_tokens ?? 1700;
  const cache = overrides.cache_read_tokens ?? 5100;
  const output = overrides.output_tokens ?? 900;
  const primaryModel = overrides.primary_model ?? 'gemini-2.5-pro';
  return {
    id: 'conv-en-1',
    source: 'antigravity',
    title: 'Quantum Starfield Architecture',
    started_at: '2026-06-15T09:00:00Z',
    ended_at: '2026-06-15T09:12:00Z',
    local_date: '2026-06-15',
    primary_model: primaryModel,
    models: overrides.models ?? [
      {
        model: primaryModel,
        input_tokens: input,
        cache_read_tokens: cache,
        output_tokens: output,
        total_tokens: input + cache + output,
        steps: 2,
      },
    ],
    input_tokens: input,
    cache_read_tokens: cache,
    output_tokens: output,
    total_tokens: overrides.total_tokens ?? input + cache + output,
    non_cache_tokens: overrides.non_cache_tokens ?? input + output,
    user_turns: 2,
    model_steps_count: 2,
    tool_calls_count: 7,
    subagent_calls_count: 1,
    subagents: [],
    is_orphan_subagent: false,
    error_steps_count: 0,
    last_status: 'COMPLETED',
    celestial_type: 'binary',
    celestial_reason: '',
    ...overrides,
  };
}

function makeEnglishSource(overrides: Partial<SourceScanReport> = {}): SourceScanReport {
  return {
    source: 'antigravity',
    directory: 'C:/Users/demo/.gemini/antigravity/brain',
    exists: true,
    scanned_files: 2,
    parsed_conversations: 2,
    skipped_files: 0,
    warnings: [],
    ...overrides,
  };
}

function makeEnglishSkyResponse(
  conversations: ConversationStar[],
  overrides: Partial<SkyDataResponse> = {},
): SkyDataResponse {
  return {
    schema_version: '1.0',
    generated_at: '2026-06-16T12:34:56Z',
    scan_duration_ms: 24,
    sources: [makeEnglishSource({ parsed_conversations: conversations.length })],
    conversations,
    ...overrides,
  };
}

function makeEnglishConversations(): ConversationStar[] {
  const conv1 = makeEnglishStar({
    id: 'conv-en-1',
    title: 'Quantum Starfield Architecture',
    started_at: '2026-06-15T09:00:00Z',
    ended_at: '2026-06-15T09:12:00Z',
    local_date: '2026-06-15',
    primary_model: 'gemini-2.5-pro',
    models: [
      {
        model: 'gemini-2.5-pro',
        input_tokens: 1200,
        cache_read_tokens: 3600,
        output_tokens: 600,
        total_tokens: 5400,
        steps: 1,
      },
      {
        model: 'gemini-2.5-flash',
        input_tokens: 500,
        cache_read_tokens: 1500,
        output_tokens: 300,
        total_tokens: 2300,
        steps: 1,
      },
    ],
    input_tokens: 1700,
    cache_read_tokens: 5100,
    output_tokens: 900,
    total_tokens: 7700,
    non_cache_tokens: 2600,
    user_turns: 2,
    model_steps_count: 2,
    tool_calls_count: 7,
    subagent_calls_count: 1,
    celestial_type: 'binary',
    celestial_reason: '',
    requests: [
      makeEnglishRequest({
        id: 'conv-en-1:0',
        conversation_id: 'conv-en-1',
        session_id: 'conv-en-1',
        step_index: 0,
        turn_index: 1,
        created_at: '2026-06-15T09:00:00Z',
        local_date: '2026-06-15',
        model: 'gemini-2.5-pro',
        celestial_type: 'binary',
        celestial_reason: '',
      }),
      makeEnglishRequest({
        id: 'sub-en-1:0',
        conversation_id: 'conv-en-1',
        session_id: 'sub-en-1',
        step_index: 0,
        turn_index: 1,
        created_at: '2026-06-15T09:05:00Z',
        local_date: '2026-06-15',
        model: 'gemini-2.5-flash',
        input_tokens: 500,
        cache_read_tokens: 1500,
        output_tokens: 300,
        total_tokens: 2300,
        non_cache_tokens: 800,
        tool_calls_count: 5,
        subagent_calls_count: 0,
        is_subagent: true,
        subagent_role: 'Researcher',
        parent_session_id: 'conv-en-1',
        parent_request_id: 'conv-en-1:0',
        celestial_type: 'pulsar',
        celestial_reason: 'Parallel codebase indexing',
      }),
    ],
    subagents: [
      {
        id: 'sub-en-1',
        role: 'Researcher',
        type_name: 'search',
        primary_model: 'gemini-2.5-flash',
        input_tokens: 500,
        cache_read_tokens: 1500,
        output_tokens: 300,
        total_tokens: 2300,
        non_cache_tokens: 800,
        last_status: 'COMPLETED',
        parent_session_id: 'conv-en-1',
        parent_request_id: 'conv-en-1:0',
        request_count: 1,
      },
    ],
  });

  const conv2 = makeEnglishStar({
    id: 'conv-en-2',
    title: 'Quick Token Sanity Check',
    started_at: '2026-06-16T11:00:00Z',
    ended_at: '2026-06-16T11:02:00Z',
    local_date: '2026-06-16',
    primary_model: 'gemini-2.5-flash',
    models: [
      {
        model: 'gemini-2.5-flash',
        input_tokens: 300,
        cache_read_tokens: 0,
        output_tokens: 150,
        total_tokens: 450,
        steps: 1,
      },
    ],
    input_tokens: 300,
    cache_read_tokens: 0,
    output_tokens: 150,
    total_tokens: 450,
    non_cache_tokens: 450,
    user_turns: 1,
    model_steps_count: 1,
    tool_calls_count: 0,
    subagent_calls_count: 0,
    subagents: [],
    celestial_type: 'comet',
    celestial_reason: 'Fast diagnostic Q&A',
    requests: [
      makeEnglishRequest({
        id: 'conv-en-2:0',
        conversation_id: 'conv-en-2',
        session_id: 'conv-en-2',
        step_index: 0,
        turn_index: 1,
        created_at: '2026-06-16T11:00:00Z',
        local_date: '2026-06-16',
        model: 'gemini-2.5-flash',
        input_tokens: 300,
        cache_read_tokens: 0,
        output_tokens: 150,
        total_tokens: 450,
        non_cache_tokens: 450,
        tool_calls_count: 0,
        subagent_calls_count: 0,
        celestial_type: 'comet',
        celestial_reason: 'Fast diagnostic Q&A',
      }),
    ],
  });

  return [conv1, conv2];
}

function makeMockCanvasContext() {
  const gradientStub = { addColorStop: vi.fn() };
  return {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    setTransform: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn(() => ({ width: 80 })),
    createRadialGradient: vi.fn(() => gradientStub),
    createLinearGradient: vi.fn(() => gradientStub),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };
}

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find((b) =>
    b.textContent?.includes(text),
  );
}

function LocaleProbe() {
  const { locale, isZh, tr } = useI18n();
  return (
    <div data-testid="locale-probe">
      {`${locale}|${String(isZh)}|${tr('中文标题', 'English Title')}`}
    </div>
  );
}

describe('i18n core, locale detection & reactivity', () => {
  let originalUrl: string;
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    originalUrl = window.location.href;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    window.history.pushState({}, '', originalUrl);
    vi.restoreAllMocks();
    resetHostLocale();
  });

  it('parses BCP-47 tags accurately across Chinese, English, other languages, and empty inputs', () => {
    expect(parseLocaleTag('zh')).toBe('zh');
    expect(parseLocaleTag('zh-CN')).toBe('zh');
    expect(parseLocaleTag('zh-TW')).toBe('zh');
    expect(parseLocaleTag('ZH-HANS')).toBe('zh');
    expect(parseLocaleTag('  zh-HK  ')).toBe('zh');

    expect(parseLocaleTag('en')).toBe('en');
    expect(parseLocaleTag('en-US')).toBe('en');
    expect(parseLocaleTag('ja-JP')).toBe('en');
    expect(parseLocaleTag('fr-FR')).toBe('en');

    expect(parseLocaleTag('')).toBeNull();
    expect(parseLocaleTag('   ')).toBeNull();
    expect(parseLocaleTag(null)).toBeNull();
    expect(parseLocaleTag(undefined)).toBeNull();
  });

  it('resolves detectSystemLocale priority: ?lang query > setHostLocale > navigator.languages / language', () => {
    const langSpy = vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    const langsSpy = vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
    expect(detectSystemLocale()).toBe('en');

    // Non-Chinese navigator locales default to 'en'
    langSpy.mockReturnValue('ja-JP');
    langsSpy.mockReturnValue(['ja-JP', 'zh-CN']);
    expect(detectSystemLocale()).toBe('en');

    langSpy.mockReturnValue('fr-FR');
    langsSpy.mockReturnValue(['fr-FR']);
    expect(detectSystemLocale()).toBe('en');

    // navigator.languages[0] takes precedence over navigator.language
    langSpy.mockReturnValue('en-US');
    langsSpy.mockReturnValue(['zh-TW', 'en-US']);
    expect(detectSystemLocale()).toBe('zh');

    // Empty navigator.languages falls back to navigator.language
    langSpy.mockReturnValue('zh-CN');
    langsSpy.mockReturnValue([]);
    expect(detectSystemLocale()).toBe('zh');

    // setHostLocale overrides navigator
    setHostLocale('en-US');
    expect(detectSystemLocale()).toBe('en');

    langSpy.mockReturnValue('en-US');
    langsSpy.mockReturnValue(['en-US']);
    setHostLocale('zh-CN');
    expect(detectSystemLocale()).toBe('zh');

    // ?lang=en overrides both setHostLocale('zh-CN') and navigator='zh-CN'
    langSpy.mockReturnValue('zh-CN');
    langsSpy.mockReturnValue(['zh-CN']);
    window.history.pushState({}, '', '?lang=en');
    expect(detectSystemLocale()).toBe('en');

    // ?lang=zh overrides both setHostLocale('en-US') and navigator='en-US'
    setHostLocale('en-US');
    langSpy.mockReturnValue('en-US');
    langsSpy.mockReturnValue(['en-US']);
    window.history.pushState({}, '', '?lang=zh');
    expect(detectSystemLocale()).toBe('zh');
  });

  it('reacts to browser languagechange and setHostLocale while synchronizing document.documentElement.lang', () => {
    const langSpy = vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    const langsSpy = vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);

    act(() => {
      root.render(<LocaleProbe />);
    });
    expect(container.textContent).toBe('en|false|English Title');
    expect(document.documentElement.lang).toBe('en');

    // Browser languagechange switches React tree + <html lang> to zh-CN
    langSpy.mockReturnValue('zh-CN');
    langsSpy.mockReturnValue(['zh-CN']);
    act(() => {
      window.dispatchEvent(new Event('languagechange'));
    });
    expect(container.textContent).toBe('zh|true|中文标题');
    expect(document.documentElement.lang).toBe('zh-CN');

    // MCP host context override updates React tree + <html lang>
    act(() => {
      setHostLocale('fr-FR');
    });
    expect(container.textContent).toBe('en|false|English Title');
    expect(document.documentElement.lang).toBe('en');

    act(() => {
      setHostLocale('zh-HK');
    });
    expect(container.textContent).toBe('zh|true|中文标题');
    expect(document.documentElement.lang).toBe('zh-CN');

    // Resetting host locale falls back to navigator ('zh-CN')
    act(() => {
      resetHostLocale();
    });
    expect(container.textContent).toBe('zh|true|中文标题');
    expect(document.documentElement.lang).toBe('zh-CN');
  });
});

describe('filters.getDisplayTitle & DetailDrawer localization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHostLocale();
  });

  it('masks privacy titles as 星体 #001 in zh and Star #001 in en', () => {
    const star = makeEnglishStar({ title: 'Secret Constellation' });

    expect(getDisplayTitle(star, 0, false, 'zh')).toBe('Secret Constellation');
    expect(getDisplayTitle(star, 0, false, 'en')).toBe('Secret Constellation');
    expect(getDisplayTitle(star, 0, true, 'zh')).toBe('星体 #001');
    expect(getDisplayTitle(star, 0, true, 'en')).toBe('Star #001');
    expect(getDisplayTitle(star, 999, true, 'zh')).toBe('星体 #1000');
    expect(getDisplayTitle(star, 999, true, 'en')).toBe('Star #1000');

    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
    expect(getDisplayTitle(star, 0, true)).toBe('Star #001');

    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('zh-CN');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['zh-CN']);
    expect(getDisplayTitle(star, 0, true)).toBe('星体 #001');
  });

  it('localizes known Chinese backend reasons and strips untranslatable CJK in English DetailDrawer', () => {
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);

    const star = makeEnglishStar({
      title: '子代理任务 Research Alpha',
      is_orphan_subagent: true,
      requests: [
        makeEnglishRequest({
          celestial_type: 'star',
          celestial_reason: '常规深度对话（3 轮交互）',
        }),
      ],
    });
    const nodes = computeStarPositions([star], 'total');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(
          <DetailDrawer
            node={nodes[0]}
            tokenMode="total"
            privacyMode={false}
            onClose={vi.fn()}
            onJumpToStats={vi.fn()}
          />,
        );
      });
      expect(container.textContent).toContain('Subagent Task Research Alpha');
      expect(container.textContent).toContain('Standard deep conversation (3 turns)');
      assertNoCjk(container);
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});

describe('Full English UI integration via App (navigator.language = en-US)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => makeMockCanvasContext() as unknown as RenderingContext,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
      () => 'data:image/png;base64,ZmFrZQ==',
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHostLocale();
  });

  it('renders TopBar, SkyTab, DetailDrawer, and PlaybackBar cleanly in English with zero CJK leaks', async () => {
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1200,
      height: 720,
      right: 1200,
      bottom: 720,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const conversations = makeEnglishConversations();
    const refresh = vi
      .fn<() => Promise<SkyDataResponse>>()
      .mockResolvedValue(makeEnglishSkyResponse(conversations));
    const transport: DataTransport = {
      mode: 'http',
      getSkyData: vi.fn().mockResolvedValue(makeEnglishSkyResponse(conversations)),
      refresh,
      checkUpdate: vi.fn(),
      applyUpdate: vi.fn(),
      dispose: vi.fn(),
    };

    await act(async () => {
      root.render(<App transportFactory={vi.fn().mockResolvedValue(transport)} pollIntervalMs={0} />);
    });

    // TopBar assertions
    expect(document.documentElement.lang).toBe('en');
    expect(container.textContent).toContain('✦ Sky');
    expect(container.textContent).toContain('◈ Stats');
    expect(container.textContent).toContain('With Cache');
    expect(container.textContent).toContain('New Only');
    expect(container.textContent).toContain('Privacy');
    expect(container.textContent).toContain('Updated');
    expect(container.textContent).toContain('Refresh');
    expect(container.textContent).toContain('Updates');
    assertNoCjk(container);

    // Refresh action works in English mode
    await act(async () => {
      findButtonByText(container, 'Refresh')?.click();
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    assertNoCjk(container);

    // SkyTab filter drawer & HUD buttons
    expect(container.textContent).toContain('▾ Hide Filters');
    expect(container.textContent).toContain('3 Stars · 2 Constellations');
    expect(container.textContent).toContain('Reset View');
    expect(container.textContent).toContain('Grid');
    expect(container.textContent).toContain('Lines');
    expect(container.textContent).toContain('Nebulae');
    expect(container.textContent).toContain('Subagents: Clusters');

    const searchInput = container.querySelector('input[type="search"]') as HTMLInputElement | null;
    expect(searchInput?.getAttribute('placeholder')).toBe('Search title, model, or date...');
    expect(searchInput?.getAttribute('aria-label')).toBe('Search stars');

    // Export dropdown menu
    const exportBtn = findButtonByText(container, 'Export PNG');
    expect(exportBtn).toBeDefined();
    act(() => {
      exportBtn!.click();
    });
    const wallpaperItem = findButtonByText(container, '2x Wallpaper PNG');
    const cardItem = findButtonByText(container, '2x Commemorative Card PNG');
    expect(wallpaperItem).toBeDefined();
    expect(cardItem).toBeDefined();
    assertNoCjk(container);

    act(() => {
      cardItem!.click();
    });
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Download started: tokenstar-card-2x.png');
    assertNoCjk(container);

    // Legend popover
    const legendBtn = findButtonByText(container, 'Legend');
    expect(legendBtn).toBeDefined();
    act(() => {
      legendBtn!.click();
    });
    expect(container.textContent).toContain('Request Celestial Types (one star per request)');
    expect(container.textContent).toContain('Model Spectral Colors');
    assertNoCjk(container);

    // Close legend & test companion cluster hover + star click -> English DetailDrawer
    act(() => {
      legendBtn!.click();
    });

    const nodes = computeStarPositions(conversations, 'total');
    const clusters = buildSubagentClusters(nodes, 'total');
    const cluster = clusters[0];
    const mainNode = nodes.find((n) => n.id === 'conv-en-1:0')!;
    const fitCam = computeFitCamera(nodes, 1200, 720);

    const canvas = container.querySelector(
      'canvas[aria-label="TokenStar Interactive Starry-Sky Canvas"]',
    ) as HTMLCanvasElement | null;
    expect(canvas).not.toBeNull();

    // Let opening camera dolly finish, then zoom out past AUTO_COLLAPSE_ZOOM to hover Companion Cluster
    act(() => {
      vi.advanceTimersByTime(6000);
      canvas!.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          clientX: 600,
          clientY: 360,
          deltaY: 950,
        }),
      );
      vi.advanceTimersByTime(900);
    });

    const zoomedOutZoom = Math.max(0.08, fitCam.zoom * Math.exp(-950 * 0.0012));
    const curCam: CameraState = { x: fitCam.x, y: fitCam.y, zoom: zoomedOutZoom };
    const clusterScreen = worldToScreen(cluster.anchorX, cluster.anchorY, curCam, 1200, 720);
    act(() => {
      canvas!.dispatchEvent(
        Object.assign(
          new MouseEvent('pointermove', {
            bubbles: true,
            cancelable: true,
            clientX: clusterScreen.x,
            clientY: clusterScreen.y,
          }),
          { pointerId: 11 },
        ),
      );
    });

    const clusterTooltip = container.querySelector('[role="tooltip"]');
    expect(clusterTooltip).not.toBeNull();
    expect(clusterTooltip!.textContent).toContain('Companion Cluster');
    expect(clusterTooltip!.textContent).toContain('Researcher');
    expect(clusterTooltip!.textContent).toContain('1 step');
    expect(clusterTooltip!.textContent).toContain('Click to expand subagent orbit');
    assertNoCjk(container);

    // Click main star to open English DetailDrawer + Companion Subagents Breakdown
    const mainScreen = worldToScreen(mainNode.x, mainNode.y, curCam, 1200, 720);
    act(() => {
      canvas!.dispatchEvent(
        Object.assign(
          new MouseEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            button: 0,
            clientX: mainScreen.x,
            clientY: mainScreen.y,
          }),
          { pointerId: 12 },
        ),
      );
      canvas!.dispatchEvent(
        Object.assign(
          new MouseEvent('pointerup', {
            bubbles: true,
            cancelable: true,
            button: 0,
            clientX: mainScreen.x,
            clientY: mainScreen.y,
          }),
          { pointerId: 12 },
        ),
      );
    });

    const drawer = container.querySelector('aside[aria-label="Star detail drawer"]') as HTMLElement | null;
    expect(drawer).not.toBeNull();
    expect(drawer!.textContent).toContain('Quantum Starfield Architecture');
    expect(drawer!.textContent).toContain('Request 1 / 2');
    expect(drawer!.textContent).toContain('Classification: Subagent collaborative exploration');
    expect(drawer!.textContent).toContain('This Request (With Cache)');
    expect(drawer!.textContent).toContain('Conversation Constellation');
    expect(drawer!.textContent).toContain('Companion Subagents Breakdown');
    expect(drawer!.textContent).toContain('Researcher');
    expect(drawer!.textContent).toContain('Expand Orbit');
    expect(drawer!.textContent).toContain('View in Stats List');
    assertNoCjk(container);

    // Toggle Privacy mode & New Only in TopBar and verify DetailDrawer reacts in English
    act(() => {
      findButtonByText(container, 'Privacy')?.click();
      findButtonByText(container, 'New Only')?.click();
    });
    expect(drawer!.textContent).toContain('Star #001');
    expect(drawer!.textContent).not.toContain('Quantum Starfield Architecture');
    expect(drawer!.textContent).toContain('This Request (New Only)');
    assertNoCjk(container);

    // Click Play to enter English PlaybackBar
    const playBtn = container.querySelector('button[aria-label="Play Timeline"]') as HTMLButtonElement | null;
    expect(playBtn).not.toBeNull();
    act(() => {
      playBtn!.click();
    });
    const playbackBar = container.querySelector(
      '[aria-label="Starfield timeline playback controls"]',
    ) as HTMLElement | null;
    expect(playbackBar).not.toBeNull();
    expect(playbackBar!.textContent).toContain('Pause');
    expect(playbackBar!.textContent).toContain('1x');
    expect(playbackBar!.textContent).toContain('Exit Playback');
    assertNoCjk(container);

    act(() => {
      findButtonByText(container, 'Exit Playback')?.click();
    });
    expect(container.textContent).toContain('Play');
    assertNoCjk(container);
  });

  it('renders StatsTab, StarHeatmap, UsageTables, and diagnostics cleanly in English with zero CJK leaks', async () => {
    const conversations = makeEnglishConversations();
    const transport: DataTransport = {
      mode: 'http',
      getSkyData: vi.fn().mockResolvedValue(makeEnglishSkyResponse(conversations)),
      refresh: vi.fn().mockResolvedValue(makeEnglishSkyResponse(conversations)),
      checkUpdate: vi.fn(),
      applyUpdate: vi.fn(),
      dispose: vi.fn(),
    };

    await act(async () => {
      root.render(<App transportFactory={vi.fn().mockResolvedValue(transport)} pollIntervalMs={0} />);
    });

    // Switch to Stats tab
    act(() => {
      findButtonByText(container, '◈ Stats')?.click();
    });

    // KPI Cards
    expect(container.textContent).toContain('Total Tokens');
    expect(container.textContent).toContain('Token Breakdown & Cache Hit Rate');
    expect(container.textContent).toContain('Lit Celestial Bodies');
    expect(container.textContent).toContain('stars · 2 constellations');
    expect(container.textContent).toContain('Activity Cadence');
    expect(container.textContent).toContain('Longest streak 2 days');
    expect(container.textContent).toContain('active days');
    expect(container.textContent).toContain('Latest active:');

    // Heatmap English weekdays & Less / More legend
    expect(container.textContent).toContain('Annual Starlight Contributions');
    const weekdayLabels = Array.from(container.querySelectorAll('.ts-heatmap-weekday-label'))
      .map((el) => el.textContent?.trim())
      .filter(Boolean);
    expect(weekdayLabels).toEqual(['Mon', 'Wed', 'Fri']);
    expect(container.textContent).toContain('Intensity');
    expect(container.textContent).toContain('Less');
    expect(container.textContent).toContain('More');
    assertNoCjk(container);

    // UsageTables sub-tabs
    const convTab = findButtonByText(container, 'By Conversation (2)');
    const reqTab = findButtonByText(container, 'By Request (3)');
    const dailyTab = findButtonByText(container, 'By Day (2)');
    const modelsTab = findButtonByText(container, 'By Model (2)');
    expect(convTab).toBeDefined();
    expect(reqTab).toBeDefined();
    expect(dailyTab).toBeDefined();
    expect(modelsTab).toBeDefined();

    // Conversations view locate button
    expect(findButtonByText(container, 'Locate in Sky')).toBeDefined();

    // Requests view
    act(() => {
      reqTab!.click();
    });
    expect(container.textContent).toContain('Subagent · Researcher');
    expect(findButtonByText(container, 'Locate in Sky')).toBeDefined();
    assertNoCjk(container);

    // Daily view
    act(() => {
      dailyTab!.click();
    });
    expect(container.textContent).toContain('Conversations / Requests');
    expect(container.textContent).toContain('Daily Effective Tokens');
    expect(findButtonByText(container, 'Highlight in Sky')).toBeDefined();
    assertNoCjk(container);

    // Models view
    act(() => {
      modelsTab!.click();
    });
    expect(container.textContent).toContain('Effective Tokens & Share');
    expect(container.textContent).toContain('gemini-2.5-pro');
    expect(container.textContent).toContain('gemini-2.5-flash');
    assertNoCjk(container);

    // Diagnostics footer
    expect(container.textContent).toContain('Read-only local scan');
    expect(container.textContent).toContain('Parsed 2 conversations · 24 ms');
    const showDiagBtn = findButtonByText(container, 'Show Diagnostics');
    expect(showDiagBtn).toBeDefined();
    act(() => {
      showDiagBtn!.click();
    });
    expect(container.textContent).toContain('Hide Diagnostics');
    expect(container.textContent).toContain('Status: Found · Scanned 2 · Parsed 2 · Skipped 0');
    assertNoCjk(container);

    // Locate in Sky from Conversations tab switches back to Sky and opens DetailDrawer
    act(() => {
      convTab!.click();
    });
    const locateConvBtn = container.querySelector('[data-star-id="conv-en-2"] button') as HTMLButtonElement | null;
    expect(locateConvBtn).not.toBeNull();
    act(() => {
      locateConvBtn!.click();
    });
    expect(container.querySelector('aside[aria-label="Star detail drawer"]')).not.toBeNull();
    expect(container.textContent).toContain('Quick Token Sanity Check');
    assertNoCjk(container);
  });

  it('renders UpdateModal in English for restart-required updates with zero CJK leaks', async () => {
    const checkResult: UpdateCheckResult = {
      status: 'ok',
      current_version: '0.1.3',
      latest_version: '0.2.0',
      tag_name: 'v0.2.0',
      has_update: true,
      can_self_update: true,
      has_bundle_asset: true,
      release_url: 'https://github.com/ivvan3016/gemini-tokenstar-plugin/releases/tag/v0.2.0',
      published_at: '2026-11-27T10:00:00Z',
      release_notes: '- Full bilingual support',
      error: null,
    };
    const applyResult: UpdateApplyResult = {
      status: 'updated',
      previous_version: '0.1.3',
      updated_version: '0.2.0',
      backend_changed: true,
      restart_required: true,
      sync_deferred: true,
      message: '后端中文提示应当被英文界面替换',
    };

    const transport: DataTransport = {
      mode: 'mcp',
      getSkyData: vi.fn().mockResolvedValue(makeEnglishSkyResponse(makeEnglishConversations())),
      refresh: vi.fn().mockResolvedValue(makeEnglishSkyResponse(makeEnglishConversations())),
      checkUpdate: vi.fn().mockResolvedValue(checkResult),
      applyUpdate: vi.fn().mockResolvedValue(applyResult),
      openExternalUrl: vi.fn().mockResolvedValue(undefined),
      dispose: vi.fn(),
    };

    await act(async () => {
      root.render(<App transportFactory={vi.fn().mockResolvedValue(transport)} pollIntervalMs={0} />);
    });

    await act(async () => {
      findButtonByText(container, 'Updates')?.click();
    });

    expect(container.textContent).toContain('Version & Updates');
    expect(container.textContent).toContain('New version v0.2.0 available');
    expect(container.textContent).toContain('Release Notes');
    expect(container.textContent).toContain('Update Now');
    assertNoCjk(container);

    await act(async () => {
      findButtonByText(container, 'Update Now')?.click();
    });

    expect(container.textContent).toContain('Updated to v0.2.0 (restart required)');
    expect(container.textContent).toContain('close and reopen Antigravity');
    expect(container.textContent).toContain('Done');
    assertNoCjk(container);
  });

  it('renders UpdateModal in English for frontend-only updates with zero CJK leaks', async () => {
    const checkResult: UpdateCheckResult = {
      status: 'ok',
      current_version: '0.1.3',
      latest_version: '0.2.1',
      tag_name: 'v0.2.1',
      has_update: true,
      can_self_update: true,
      has_bundle_asset: true,
      release_url: 'https://github.com/ivvan3016/gemini-tokenstar-plugin/releases/tag/v0.2.1',
      published_at: '2026-11-28T10:00:00Z',
      release_notes: '- Frontend polish',
      error: null,
    };
    const applyResult: UpdateApplyResult = {
      status: 'updated',
      previous_version: '0.1.3',
      updated_version: '0.2.1',
      backend_changed: false,
      restart_required: false,
      sync_deferred: false,
      message: '前端中文提示应当被英文界面替换',
    };

    const transport: DataTransport = {
      mode: 'mcp',
      getSkyData: vi.fn().mockResolvedValue(makeEnglishSkyResponse(makeEnglishConversations())),
      refresh: vi.fn().mockResolvedValue(makeEnglishSkyResponse(makeEnglishConversations())),
      checkUpdate: vi.fn().mockResolvedValue(checkResult),
      applyUpdate: vi.fn().mockResolvedValue(applyResult),
      openExternalUrl: vi.fn().mockResolvedValue(undefined),
      dispose: vi.fn(),
    };

    await act(async () => {
      root.render(<App transportFactory={vi.fn().mockResolvedValue(transport)} pollIntervalMs={0} />);
    });

    await act(async () => {
      findButtonByText(container, 'Updates')?.click();
    });
    assertNoCjk(container);

    await act(async () => {
      findButtonByText(container, 'Update Now')?.click();
    });

    expect(container.textContent).toContain('Updated frontend UI to v0.2.1; reopen TokenStar to apply.');
    expect(container.textContent).toContain('Done');
    assertNoCjk(container);
  });
});

describe('exportSkyPng English card mode', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHostLocale();
  });

  it('draws English card metadata with explicit locale=en and when falling back to en-US navigator locale', () => {
    const stars = makeEnglishConversations();
    const nodes = computeStarPositions(stars, 'total');
    const camera = computeFitCamera(nodes, 1000, 600);

    const createdCanvases: Array<{
      width: number;
      height: number;
      ctx: ReturnType<typeof makeMockCanvasContext>;
    }> = [];
    const origCreateElement = document.createElement.bind(document);
    const clickMock = vi.fn();

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName.toLowerCase() === 'canvas') {
        const ctx = makeMockCanvasContext();
        const canvasObj = {
          width: 0,
          height: 0,
          getContext: vi.fn(() => ctx),
          toDataURL: vi.fn(() => 'data:image/png;base64,ZmFrZQ=='),
          toBlob: undefined,
        };
        createdCanvases.push({
          get width() {
            return canvasObj.width;
          },
          get height() {
            return canvasObj.height;
          },
          ctx,
        });
        return canvasObj as unknown as HTMLElement;
      }
      if (tagName.toLowerCase() === 'a') {
        const el = origCreateElement('a');
        el.click = clickMock;
        return el;
      }
      return origCreateElement(tagName);
    });

    // Explicit locale: 'en' (even if navigator happens to be zh-CN)
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('zh-CN');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['zh-CN']);

    exportSkyPng(nodes, {
      mode: 'card',
      width: 1000,
      height: 600,
      camera,
      tokenMode: 'total',
      privacyMode: false,
      totalTokens: 8150,
      dateRange: '2026-06-15 ~ 2026-06-16',
      conversationCount: 2,
      locale: 'en',
    });

    const explicitCard = createdCanvases.find((c) => c.width === 2000 && c.height === 1200);
    expect(explicitCard).toBeDefined();
    const explicitTexts = explicitCard!.ctx.fillText.mock.calls.map((c) => String(c[0]));
    expect(explicitTexts.some((t) => t.includes('TokenStar · With Cache Total'))).toBe(true);
    expect(explicitTexts.some((t) => t.includes('3 Stars (2 Constellations)'))).toBe(true);
    expect(explicitTexts.some((t) => t.includes('2026-06-15 ~ 2026-06-16'))).toBe(true);
    expect(explicitTexts.some((t) => t.includes('Quantum Starfield Architecture'))).toBe(false);
    for (const line of explicitTexts) {
      expect(line).not.toMatch(CJK_REGEX);
    }

    // Fallback to getCurrentLocale() when navigator.language = 'en-US' and locale option is omitted
    createdCanvases.length = 0;
    clickMock.mockClear();
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
    expect(getCurrentLocale()).toBe('en');

    const singleStar = [stars[1]];
    const singleNodes = computeStarPositions(singleStar, 'non_cache');
    exportSkyPng(singleNodes, {
      mode: 'card',
      width: 1000,
      height: 600,
      camera: computeFitCamera(singleNodes, 1000, 600),
      tokenMode: 'non_cache',
      privacyMode: false,
      totalTokens: 450,
      dateRange: '2026-06-16',
      conversationCount: 1,
    });

    const fallbackCard = createdCanvases.find((c) => c.width === 2000 && c.height === 1200);
    expect(fallbackCard).toBeDefined();
    const fallbackTexts = fallbackCard!.ctx.fillText.mock.calls.map((c) => String(c[0]));
    expect(fallbackTexts.some((t) => t.includes('TokenStar · New Tokens Only'))).toBe(true);
    expect(fallbackTexts.some((t) => t.includes('1 Star (1 Constellation)'))).toBe(true);
    for (const line of fallbackTexts) {
      expect(line).not.toMatch(CJK_REGEX);
    }
    expect(clickMock).toHaveBeenCalledTimes(1);
  });
});
