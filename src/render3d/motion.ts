/** 临界阻尼附近的弹簧：松手后带一点惯性地回正。 */
export interface Spring {
  value: number;
  velocity: number;
  target: number;
}

export const spring = (value = 0): Spring => ({ value, velocity: 0, target: value });

/** 推进 dt 秒；返回 true 表示还在动。 */
export function step(s: Spring, dt: number): boolean {
  // 掉帧时拆小步，避免发散。
  for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
    const h = Math.min(left, 1 / 120);
    s.velocity += ((s.target - s.value) * 120 - s.velocity * 16) * h;
    s.value += s.velocity * h;
  }
  if (Math.abs(s.target - s.value) < 0.0008 && Math.abs(s.velocity) < 0.008) {
    s.value = s.target;
    s.velocity = 0;
    return false;
  }
  return true;
}
