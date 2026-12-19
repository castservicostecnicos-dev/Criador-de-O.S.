import type { Condominio, Empresa, MembroEquipe, Relatorio } from '../shared/types';

const DB_NAME = 'alvo_tecnico_offline_v1';
const DB_VERSION = 2;

export type SyncOpType =
  | 'create_relatorio'
  | 'delete_relatorio'
  | 'upsert_condominio'
  | 'patch_acompanhante'
  | 'upsert_equipe'
  | 'upsert_empresa';

export interface OutboxOp {
  opId: string;
  type: SyncOpType;
  payload: Record<string, unknown>;
  createdAt: string;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('empresas')) {
        db.createObjectStore('empresas', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('condominios')) {
        db.createObjectStore('condominios', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('equipe')) {
        db.createObjectStore('equipe', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('relatorios')) {
        db.createObjectStore('relatorios', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'opId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erro ao abrir banco offline.'));
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDB();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function replaceAllInStore<T>(storeName: string, items: T[]): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage errors gracefully
  }
}

async function putInStore<T>(storeName: string, item: T): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export const offlineDb = {
  getEmpresas: () => getAllFromStore<Empresa>('empresas'),
  saveEmpresas: (items: Empresa[]) => replaceAllInStore('empresas', items),
  putEmpresa: (item: Empresa) => putInStore('empresas', item),
  deleteEmpresa: (id: string) => deleteFromStore('empresas', id),

  getCondominios: () => getAllFromStore<Condominio>('condominios'),
  saveCondominios: (items: Condominio[]) => replaceAllInStore('condominios', items),
  putCondominio: (item: Condominio) => putInStore('condominios', item),
  deleteCondominio: (id: string) => deleteFromStore('condominios', id),

  getEquipe: () => getAllFromStore<MembroEquipe>('equipe'),
  saveEquipe: (items: MembroEquipe[]) => replaceAllInStore('equipe', items),
  putMembro: (item: MembroEquipe) => putInStore('equipe', item),
  deleteMembro: (id: string) => deleteFromStore('equipe', id),

  getRelatorios: () => getAllFromStore<Relatorio>('relatorios'),
  saveRelatorios: (items: Relatorio[]) => replaceAllInStore('relatorios', items),
  putRelatorio: (item: Relatorio) => putInStore('relatorios', item),
  deleteRelatorio: (id: string) => deleteFromStore('relatorios', id),

  getOutbox: () => getAllFromStore<OutboxOp>('outbox'),
  addOutboxOp: (op: OutboxOp) => putInStore('outbox', op),
  removeOutboxOp: (opId: string) => deleteFromStore('outbox', opId),
};
