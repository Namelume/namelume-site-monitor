import { contextBridge, ipcRenderer } from 'electron';
import type { AppApi, AppState } from './api.ts';

const call =
  <T extends unknown[], R>(channel: string) =>
  (...args: T): Promise<R> =>
    ipcRenderer.invoke(channel, ...args) as Promise<R>;

/** The only bridge between the window and the rest of the app. */
const api: AppApi = {
  getState: call('getState'),
  onState(listener) {
    const forward = (_event: unknown, state: AppState) => listener(state);
    ipcRenderer.on('state', forward);
    return () => ipcRenderer.off('state', forward);
  },
  addSite: call('addSite'),
  editSite: call('editSite'),
  deleteSite: call('deleteSite'),
  checkAll: call('checkAll'),
  checkSite: call('checkSite'),
  importSites: call('importSites'),
  exportSites: call('exportSites'),
  dismissNotice: call('dismissNotice'),
  openNamelume: call('openNamelume'),
  getVersion: call('getVersion'),
};

contextBridge.exposeInMainWorld('siteMonitor', api);
