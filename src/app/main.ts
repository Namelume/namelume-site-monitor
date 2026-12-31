import { existsSync } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { IpcMainInvokeEvent } from 'electron';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  Notification,
  powerMonitor,
  session,
  shell,
} from 'electron';
import { RegistryDirectory } from '../engine/bootstrap.ts';
import { fileCache } from '../engine/fileCache.ts';
import { realNetwork } from '../engine/network.ts';
import type { AppState, ExportReply, ImportReply, SiteInput } from './api.ts';
import { CsvProblem, decodeText } from './csv.ts';
import { calendarDay } from './schedule.ts';
import type { Alert } from './service.ts';
import { SiteService } from './service.ts';
import { SiteStore } from './store.ts';

app.setName('Namelume Site Monitor');
// Windows shows notifications only for apps that say who they are. The installer registers this
// name in the Start menu. A copy that was not installed uses its own file instead.
const installed = existsSync(
  join(dirname(process.execPath), 'Uninstall Namelume Site Monitor.exe'),
);
app.setAppUserModelId(installed ? 'in.namelume.sitemonitor' : process.execPath);

const DUE_CHECK_MS = 10 * 60 * 1000;
const WAKE_UP_MS = 30 * 1000;
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const CSV_FILES = [{ name: 'CSV files', extensions: ['csv'] }];

let mainWindow: BrowserWindow | undefined;

const text = (value: unknown): string => {
  if (typeof value !== 'string' || value.length > 5_000) throw new Error('Unexpected value');
  return value;
};

const siteInput = (value: unknown): SiteInput => {
  const input = value as Partial<Record<keyof SiteInput, unknown>> | null;
  return { address: text(input?.address), label: text(input?.label), note: text(input?.note) };
};

/** Answers a request, but only when it comes from our own window. */
function handle(channel: string, action: (...args: unknown[]) => unknown): void {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!mainWindow || event.senderFrame !== mainWindow.webContents.mainFrame) {
      throw new Error('Unknown sender');
    }
    return action(...args);
  });
}

function showWindow(): void {
  if (mainWindow?.isMinimized()) mainWindow.restore();
  mainWindow?.show();
  mainWindow?.focus();
}

/** Kept here while they are on the screen. Otherwise a click on them could be lost. */
const openNotifications = new Set<Notification>();

function notify({ title, body }: Alert): void {
  if (!Notification.isSupported()) return;
  const notification = new Notification({ title, body });
  openNotifications.add(notification);
  notification.on('click', () => {
    openNotifications.delete(notification);
    showWindow();
  });
  notification.on('close', () => openNotifications.delete(notification));
  notification.on('failed', (_event, error) => {
    openNotifications.delete(notification);
    console.error('Windows did not show a notification:', error);
  });
  notification.show();
}

async function importSites(service: SiteService): Promise<ImportReply> {
  if (!mainWindow) return { kind: 'cancelled' };
  const { filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Import websites',
    properties: ['openFile'],
    filters: CSV_FILES,
  });
  const [path] = filePaths;
  if (!path) return { kind: 'cancelled' };
  let bytes: Buffer;
  try {
    if ((await stat(path)).size > MAX_IMPORT_BYTES) {
      return { kind: 'failed', reason: 'This file is too large to be a list of websites.' };
    }
    bytes = await readFile(path);
  } catch {
    return {
      kind: 'failed',
      reason: 'The file could not be opened. If it is open in Excel, close it there and try again.',
    };
  }
  try {
    return { kind: 'done', ...(await service.importCsv(decodeText(bytes))) };
  } catch (error) {
    if (error instanceof CsvProblem) return { kind: 'failed', reason: error.message };
    throw error;
  }
}

async function exportSites(service: SiteService): Promise<ExportReply> {
  if (!mainWindow) return { kind: 'cancelled' };
  const { filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export websites',
    defaultPath: join(
      app.getPath('documents'),
      `namelume-site-monitor-${calendarDay(new Date())}.csv`,
    ),
    filters: CSV_FILES,
  });
  if (!filePath) return { kind: 'cancelled' };
  try {
    await writeFile(filePath, service.exportCsv());
    return { kind: 'done', path: filePath };
  } catch {
    return {
      kind: 'failed',
      reason: 'The file could not be saved. If it is open in Excel, close it there and try again.',
    };
  }
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1240,
    height: 780,
    minWidth: 900,
    minHeight: 560,
    show: false,
    backgroundColor: '#F6F5F1',
    title: 'Namelume Site Monitor',
    icon: join(import.meta.dirname, 'icon.png'),
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow = window;
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => (mainWindow = undefined));
  // The window shows only our own page. It never opens or moves to a website.
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  void window.loadFile(join(import.meta.dirname, 'window', 'index.html'));
}

async function start(): Promise<void> {
  await app.whenReady();
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) =>
    answer(false),
  );

  const folder = app.getPath('userData');
  const store = new SiteStore(join(folder, 'sites.json'));
  const service = new SiteService({
    store,
    network: realNetwork,
    directory: new RegistryDirectory(realNetwork, fileCache(join(folder, 'registry-list.json'))),
    onChange: (state: AppState) => mainWindow?.webContents.send('state', state),
    onAlert: notify,
  });
  await service.load();

  handle('getState', () => service.state());
  handle('addSite', (input) => service.add(siteInput(input)));
  handle('editSite', (id, input) => service.edit(text(id), siteInput(input)));
  handle('deleteSite', (id) => service.delete(text(id)));
  handle('checkAll', () => service.checkAll());
  handle('checkSite', (id) => service.checkOne(text(id)));
  handle('importSites', () => importSites(service));
  handle('exportSites', () => exportSites(service));
  handle('dismissNotice', () => service.dismissNotice());
  handle('openNamelume', () => shell.openExternal('https://namelume.in'));
  handle('getVersion', () => app.getVersion());

  createWindow();
  setInterval(() => service.checkDue(), DUE_CHECK_MS);
  // After sleep, give the internet connection a moment to come back.
  powerMonitor.on('resume', () => setTimeout(() => service.checkDue(), WAKE_UP_MS));
  app.on('second-instance', showWindow);
  app.on('window-all-closed', () => {
    void store.settled().then(() => app.quit());
  });
}

// Two copies of the app could overwrite each other's list.
if (app.requestSingleInstanceLock()) {
  start().catch((error: unknown) => {
    dialog.showErrorBox(
      'Namelume Site Monitor could not start',
      error instanceof Error ? error.message : String(error),
    );
    app.exit(1);
  });
} else {
  app.quit();
}
