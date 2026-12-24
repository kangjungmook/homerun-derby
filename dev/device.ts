// 이 브라우저에 만들어 둔 자동 로그인 열쇠를 넣고 꺼낸다. 열쇠 자체는 아무 코드도 읽을 수 없고, 서명에만 쓰인다
export interface Device { id: string; key: CryptoKey }
const at = <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, no) => {
  const open = indexedDB.open("derby-dev", 1);
  open.onupgradeneeded = () => void open.result.createObjectStore("device");
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const db = open.result, t = db.transaction("device", mode), r = f(t.objectStore("device"));
    t.oncomplete = () => { db.close(); ok(r.result); };
    t.onerror = t.onabort = () => { db.close(); no(t.error); };
  };
});
// 저장소를 막아 둔 브라우저에서는 자동 로그인만 되지 않는다
export const saved = () => at<Device | undefined>("readonly", (s) => s.get("me")).catch(() => undefined);
export const keep = (d: Device) => at("readwrite", (s) => s.put(d, "me")).then(() => true, () => false);
export const forget = () => at("readwrite", (s) => s.delete("me")).catch(() => {});
