interface Window {
  /** 로딩 화면 (index.html) */
  boot?: { (v: number): void; tick(): number };
}
