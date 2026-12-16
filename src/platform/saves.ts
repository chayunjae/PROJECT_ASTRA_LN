import { jobs } from '../data/survivors.ts'
import { stages } from '../data/districts.ts'
import { weaponIds } from '../data/weapons.ts'
import type { RunState } from '../core/state.ts'
import { recoverParking } from '../core/parking.ts'
import { freshState } from '../core/state.ts'

export const slotNames = ['자동 저장 · 무한 생존', '자동 저장 · 거점 방어', '저장 1', '저장 2', '저장 3']

export interface Snapshot {
  slot: number
  savedAt: number
  state: RunState
}

let opening: Promise<IDBDatabase> | undefined
const storeName = 'runs'

function connect() {
  if (opening) return opening
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('afterline', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'slot' })
    request.onerror = () => { opening = undefined; reject(request.error) }
    request.onblocked = () => { opening = undefined; reject(new Error('저장소가 다른 창에서 사용 중입니다.')) }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); opening = undefined }
      resolve(db)
    }
  })
  return opening
}

async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await connect()
  return new Promise<T>((resolve,reject) => {
    const tx = db.transaction(storeName, mode)
    const request = action(tx.objectStore(storeName))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error ?? new Error('저장 작업 중단'))
    tx.onerror = () => reject(tx.error)
  })
}

export async function readSlots() {
  const all: Snapshot[] = await transaction('readonly', store => store.getAll())
  return all.filter(save => save && Number.isInteger(save.slot) && save.slot >= 0 && save.slot < slotNames.length
    && typeof save.savedAt === 'number' && save.state?.version === 1 && Object.hasOwn(jobs, save.state.job))
    .sort((a,b) => b.savedAt - a.savedAt)
}

export async function saveSlot(slot: number, state: RunState) {
  if (!Number.isInteger(slot) || !slotNames[slot] || state.status !== 'playing') throw new Error('현재 저장할 수 없습니다.')
  const snapshot: Snapshot = { slot, savedAt: Date.now(), state: structuredClone(state) }
  await transaction('readwrite', store => store.put(snapshot))
  return snapshot
}

export function restore(save: Snapshot): RunState {
  const s = structuredClone(save.state)
  if (!s || s.version !== 1 || !Object.hasOwn(jobs, s.job) || !stages[s.stage] ||
      !['infinity', 'defense'].includes(s.mode) || !s.player || !s.look || !s.player.pack ||
      !Number.isFinite(s.player.x) || !Number.isFinite(s.player.z) || !Number.isFinite(s.time) ||
      !weaponIds.includes(s.player.weapon) || !Array.isArray(s.enemies) || !Array.isArray(s.structures) ||
      (s.mode === 'defense' && !s.defense)) throw new Error('저장 데이터의 형식을 확인할 수 없습니다.')
  const base = freshState({ mode: s.mode, seed: s.seed, stage: s.stage, job: s.job, look: s.look })
  const state: RunState = {
    ...base, ...s,
    // Keep existing rooms traversable for saves made before solid furniture shipped.
    roomLayout: s.roomLayout === 1 ? 1 : 0,
    // Do not move a parked prop onto an old character or an existing wall.
    parkingLayout: s.parkingLayout === 1 ? 1 : 0,
    player: {
      ...base.player, ...s.player,
      loaded: { ...base.player.loaded, ...s.player.loaded },
      pack: { ...base.player.pack, ...s.player.pack },
    },
  }
  recoverParking(state)
  return state
}
