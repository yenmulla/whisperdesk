import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  session,
  shell,
  systemPreferences,
  Tray,
} from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import {
  generateMeetingSummary,
  streamAiAnswer,
  streamScreenAnalysis,
  testGeminiConnection,
  transcribeAudioChunk,
} from './gemini';
import {
  activateLicenseKey,
  fetchEntitlement,
  proxyStreamAnswer,
  proxyStreamScreen,
  proxySummarize,
  proxyTranscribe,
  recordUsageHeartbeat,
  sendAnalyticsPing,
  startPaystackCheckout,
} from './billing';
import {
  AppSettings,
  deleteSession,
  exportSessionMarkdown,
  loadSessions,
  loadSettings,
  MeetingSession,
  PlanId,
  saveSession,
  saveSettings,
} from './storage';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isClickThrough = false;
let isQuitting = false;
let analyticsTimer: NodeJS.Timeout | null = null;

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
const isMac = process.platform === 'darwin';

// Enable native macOS CoreAudio Process Tap / ScreenCaptureKit system audio loopback
// so getDisplayMedia({ audio: true }) captures call audio without virtual audio cables.
if (isMac) {
  app.commandLine.appendSwitch(
    'enable-features',
    'MacCatapLoopbackAudioForScreenShare,MacLoopbackAudioForScreenShare,MacSckSystemAudioLoopbackOverride'
  );
}

// Load the bespoke WhisperDesk sculptural W icon for Windows taskbar & tray
function createAppIcon(size = 64): Electron.NativeImage {
  const candidates = [
    path.join(__dirname, '../dist/icon.png'),
    path.join(__dirname, '../public/icon.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) {
        return img.resize({ width: size, height: size, quality: 'best' });
      }
    }
  }
  return nativeImage.createEmpty();
}

function createTrayIcon(): Electron.NativeImage {
  return createAppIcon(16);
}

function applyWindowSettings(win: BrowserWindow, settings: AppSettings) {
  win.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver');
  const clampedOpacity = Math.min(1, Math.max(0.35, settings.opacity));
  win.setOpacity(clampedOpacity);
  win.setBackgroundColor(settings.theme === 'dark' ? '#0a0a0a' : '#ffffff');
  // Stealth Mode: WDA_EXCLUDEFROMCAPTURE (Windows) / NSWindowSharingNone (macOS) hides the window
  // from screen shares/recordings; skipTaskbar / dock.hide() hides it from taskbar/Dock.
  win.setContentProtection(settings.stealthMode);
  win.setSkipTaskbar(settings.stealthMode);
  if (isMac) {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setHiddenInMissionControl(settings.stealthMode);
    if (app.dock) {
      if (settings.stealthMode) {
        app.dock.hide();
      } else {
        app.dock.show();
      }
    }
  }
}

function createWindow() {
  const settings = loadSettings();
  const primaryDisplay = screen.getPrimaryDisplay();
  const { x: workX, y: workY, width: workW } = primaryDisplay.workArea;

  mainWindow = new BrowserWindow({
    width: 460,
    height: 680,
    minWidth: 360,
    minHeight: 420,
    x: workX + Math.max(20, workW - 500),
    y: workY + 60,
    frame: false,
    transparent: false,
    hasShadow: true,
    resizable: true,
    show: true,
    alwaysOnTop: settings.alwaysOnTop,
    skipTaskbar: settings.stealthMode,
    hiddenInMissionControl: isMac ? settings.stealthMode : undefined,
    icon: createAppIcon(64),
    backgroundColor: settings.theme === 'dark' ? '#0a0a0a' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  applyWindowSettings(mainWindow, settings);

  mainWindow.once('ready-to-show', () => {
    console.log('[NoteMotion] Window ready-to-show, displaying now.');
    mainWindow?.show();
    mainWindow?.focus();
    const current = loadSettings();
    if (mainWindow) applyWindowSettings(mainWindow, current);
  });

  mainWindow.on('show', () => {
    const current = loadSettings();
    if (mainWindow) applyWindowSettings(mainWindow, current);
  });

  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error('[NoteMotion] Failed to load UI:', code, desc);
  });

  // Grant microphone & display-capture media permissions cleanly in Electron
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media' || permission === 'display-capture') {
      callback(true);
    } else {
      callback(false);
    }
  });

  // Enable native Windows WASAPI / macOS ScreenCaptureKit & CoreAudio system audio loopback
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      if (sources.length > 0) {
        callback({ video: sources[0], audio: 'loopback' });
      } else {
        callback({});
      }
    } catch (err) {
      console.error('Display media handler error:', err);
      callback({});
    }
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function toggleWindowVisibility() {
  if (!mainWindow) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
}

function toggleClickThrough() {
  if (!mainWindow) return;
  isClickThrough = !isClickThrough;
  mainWindow.setIgnoreMouseEvents(isClickThrough, { forward: true });
  mainWindow.webContents.send('overlay:click-through-changed', isClickThrough);
}

function setupTray() {
  const icon = createTrayIcon();
  const modKey = isMac ? 'Cmd' : 'Ctrl';
  tray = new Tray(icon);
  tray.setToolTip(`WhisperDesk (${modKey}+Shift+H to toggle)`);

  const rebuildMenu = () => {
    const settings = loadSettings();
    const contextMenu = Menu.buildFromTemplate([
      {
        label: `Show / Hide Overlay (${modKey}+Shift+H)`,
        click: () => toggleWindowVisibility(),
      },
      {
        label: `Stealth Mode (Hide from Screen Share): ${settings.stealthMode ? 'ON' : 'OFF'}`,
        click: () => {
          const updated = saveSettings({ stealthMode: !settings.stealthMode });
          if (mainWindow) {
            applyWindowSettings(mainWindow, updated);
            mainWindow.webContents.send('settings:updated', updated);
          }
          rebuildMenu();
        },
      },
      {
        label: `Click-Through Mode: ${isClickThrough ? 'ON' : 'OFF'}`,
        click: () => {
          toggleClickThrough();
          rebuildMenu();
        },
      },
      { type: 'separator' },
      {
        label: 'Quit WhisperDesk',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray?.setContextMenu(contextMenu);
  };

  rebuildMenu();
  if (!isMac) {
    tray.on('click', () => toggleWindowVisibility());
  }
}

function registerShortcuts() {
  globalShortcut.register('CommandOrControl+Shift+H', () => {
    toggleWindowVisibility();
  });

  globalShortcut.register('CommandOrControl+Shift+Space', () => {
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.showInactive();
    }
    mainWindow?.webContents.send('hotkey:triggered', 'quick-answer');
  });

  globalShortcut.register('CommandOrControl+Shift+S', () => {
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.showInactive();
    }
    mainWindow?.webContents.send('hotkey:triggered', 'analyze-screen');
  });

  globalShortcut.register('CommandOrControl+Shift+M', () => {
    mainWindow?.webContents.send('hotkey:triggered', 'toggle-audio');
  });

  globalShortcut.register('CommandOrControl+Shift+X', () => {
    toggleClickThrough();
  });
}

function registerIpcHandlers() {
  // Window & Overlay Controls
  ipcMain.handle('window:hide', () => mainWindow?.hide());
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:quit', () => {
    isQuitting = true;
    app.quit();
  });
  ipcMain.handle('window:set-opacity', (_e, opacity: number) => {
    const clamped = Math.min(1, Math.max(0.35, opacity));
    mainWindow?.setOpacity(clamped);
    saveSettings({ opacity: clamped });
    return clamped;
  });
  ipcMain.handle('window:set-stealth', (_e, enabled: boolean) => {
    const updated = saveSettings({ stealthMode: enabled });
    if (mainWindow) applyWindowSettings(mainWindow, updated);
    return updated;
  });
  ipcMain.handle('window:toggle-click-through', () => {
    toggleClickThrough();
    return isClickThrough;
  });

  // Settings
  ipcMain.handle('settings:get', () => loadSettings());
  ipcMain.handle('settings:save', (_e, partial: Partial<AppSettings>) => {
    const updated = saveSettings(partial);
    if (mainWindow) applyWindowSettings(mainWindow, updated);
    return updated;
  });

  // Sessions & History
  ipcMain.handle('sessions:list', () => loadSessions());
  ipcMain.handle('sessions:save', (_e, sessionData: MeetingSession) => saveSession(sessionData));
  ipcMain.handle('sessions:delete', (_e, sessionId: string) => deleteSession(sessionId));
  ipcMain.handle('sessions:export-md', (_e, sessionData: MeetingSession) =>
    exportSessionMarkdown(sessionData)
  );

  // Screen Capture (1280x720 JPEG is ~10x smaller than 1080p PNG for instant AI vision)
  ipcMain.handle('screen:capture', async () => {
    if (isMac) {
      const screenStatus = systemPreferences.getMediaAccessStatus('screen');
      if (screenStatus === 'denied' || screenStatus === 'restricted') {
        void shell.openExternal(
          'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'
        );
        throw new Error(
          'Screen Recording permission is required on macOS. Enable WhisperDesk in System Settings → Privacy & Security → Screen & System Audio Recording, then restart.'
        );
      }
    }
    const primary = screen.getPrimaryDisplay();
    const aspect = primary.size.width / Math.max(1, primary.size.height);
    const width = Math.min(1280, primary.size.width);
    const height = Math.round(width / aspect);

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width, height },
    });

    if (!sources.length) {
      throw new Error('No screen source available to capture.');
    }

    const jpegBuffer = sources[0].thumbnail.toJPEG(80);
    return jpegBuffer.toString('base64');
  });

  // Billing & Entitlement (Paystack + 5 min/day Free Quota)
  ipcMain.handle('billing:get-entitlement', () => fetchEntitlement());
  ipcMain.handle('billing:activate-license', (_e, key: string) => activateLicenseKey(key));
  ipcMain.handle('billing:heartbeat', (_e, seconds: number) => recordUsageHeartbeat(seconds));
  ipcMain.handle(
    'billing:start-checkout',
    async (_e, payload: { email: string; plan: PlanId; referralCode?: string }) => {
      const res = await startPaystackCheckout(payload.email, payload.plan, payload.referralCode);
      if (res.ok && res.authorizationUrl) {
        await shell.openExternal(res.authorizationUrl);
      }
      return res;
    }
  );

  // Gemini: Transcribe audio chunk (Managed Proxy when backendUrl is set, else local key + quota gate)
  ipcMain.handle(
    'ai:transcribe',
    async (_e, payload: { base64Audio: string; mimeType: string }) => {
      const settings = loadSettings();
      if (settings.backendUrl.trim()) {
        return proxyTranscribe(payload.base64Audio, payload.mimeType);
      }
      const ent = await fetchEntitlement();
      if (!ent.allowed) throw new Error('FREE_LIMIT_REACHED');
      return transcribeAudioChunk(
        settings.apiKey,
        settings.model,
        payload.base64Audio,
        payload.mimeType
      );
    }
  );

  // Gemini: Streaming AI Answer
  ipcMain.handle(
    'ai:stream-answer',
    async (
      event,
      payload: {
        requestId: string;
        action: 'answer' | 'followups' | 'recap' | 'custom';
        userPrompt?: string;
        transcript: MeetingSession['transcript'];
        customContext?: string;
        preset?: AppSettings['preset'];
      }
    ) => {
      const settings = loadSettings();
      const sendChunk = (chunkText: string) => {
        event.sender.send('ai:stream-chunk', {
          requestId: payload.requestId,
          chunk: chunkText,
        });
      };
      if (settings.backendUrl.trim()) {
        return proxyStreamAnswer(payload, sendChunk);
      }
      const ent = await fetchEntitlement();
      if (!ent.allowed) throw new Error('FREE_LIMIT_REACHED');
      return streamAiAnswer(
        {
          apiKey: settings.apiKey,
          model: settings.model,
          preset: payload.preset || settings.preset,
          customContext: payload.customContext ?? settings.customContext,
          transcript: payload.transcript,
          action: payload.action,
          userPrompt: payload.userPrompt,
        },
        sendChunk
      );
    }
  );

  // Gemini: Streaming Screen Analysis
  ipcMain.handle(
    'ai:stream-screen',
    async (
      event,
      payload: {
        requestId: string;
        base64Png: string;
        userPrompt?: string;
        transcript: MeetingSession['transcript'];
        customContext?: string;
        preset?: AppSettings['preset'];
      }
    ) => {
      const settings = loadSettings();
      const sendChunk = (chunkText: string) => {
        event.sender.send('ai:stream-chunk', {
          requestId: payload.requestId,
          chunk: chunkText,
        });
      };
      if (settings.backendUrl.trim()) {
        return proxyStreamScreen(payload, sendChunk);
      }
      const ent = await fetchEntitlement();
      if (!ent.allowed) throw new Error('FREE_LIMIT_REACHED');
      return streamScreenAnalysis(
        {
          apiKey: settings.apiKey,
          model: settings.model,
          preset: payload.preset || settings.preset,
          customContext: payload.customContext ?? settings.customContext,
          transcript: payload.transcript,
          base64Png: payload.base64Png,
          userPrompt: payload.userPrompt,
        },
        sendChunk
      );
    }
  );

  // Gemini: Generate full meeting summary
  ipcMain.handle(
    'ai:summarize',
    async (
      _e,
      payload: { transcript: MeetingSession['transcript']; customContext?: string }
    ) => {
      const settings = loadSettings();
      if (settings.backendUrl.trim()) {
        return proxySummarize(payload);
      }
      const ent = await fetchEntitlement();
      if (!ent.allowed) throw new Error('FREE_LIMIT_REACHED');
      return generateMeetingSummary(
        settings.apiKey,
        settings.model,
        payload.transcript,
        payload.customContext ?? settings.customContext
      );
    }
  );

  // Gemini: Test API Key connection
  ipcMain.handle(
    'ai:test-connection',
    async (_e, payload: { apiKey: string; model: string }) => {
      return testGeminiConnection(payload.apiKey, payload.model);
    }
  );

  // Save full-screen recording (.webm)
  ipcMain.handle('screen:save-recording', async (_e, bytes: Uint8Array) => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const result = await dialog.showSaveDialog({
      title: 'Save Screen Recording',
      defaultPath: `WhisperDesk-Recording-${timestamp}.webm`,
      filters: [
        { name: 'WebM Video', extensions: ['webm'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    fs.writeFileSync(result.filePath, Buffer.from(bytes));
    return { canceled: false, filePath: result.filePath };
  });

  // Ensure macOS Microphone & Screen Recording permissions before starting audio/screen capture
  ipcMain.handle('system:ensure-mac-permissions', async () => {
    if (!isMac) return { mic: 'granted', screen: 'granted' };
    let mic = systemPreferences.getMediaAccessStatus('microphone');
    if (mic === 'not-determined') {
      const granted = await systemPreferences.askForMediaAccess('microphone');
      mic = granted ? 'granted' : 'denied';
    }
    const screenStatus = systemPreferences.getMediaAccessStatus('screen');
    return { mic, screen: screenStatus };
  });

  // Open external links safely (e.g. Google AI Studio)
  ipcMain.handle('shell:open-external', async (_e, url: string) => {
    if (url.startsWith('https://') || (isMac && url.startsWith('x-apple.systempreferences:'))) {
      await shell.openExternal(url);
    }
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();
  setupTray();
  registerShortcuts();

  // Report active user & heartbeat so online/DAU/total user counts stay live
  void sendAnalyticsPing('app_open');
  analyticsTimer = setInterval(() => {
    void sendAnalyticsPing('heartbeat');
  }, 5 * 60 * 1000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

app.on('will-quit', () => {
  if (analyticsTimer) {
    clearInterval(analyticsTimer);
    analyticsTimer = null;
  }
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
