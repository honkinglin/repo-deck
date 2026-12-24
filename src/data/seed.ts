/** FNV-1a。GitHub 的仓库名不区分大小写，所以先转小写。 */
export function seedOf(owner: string, name: string): number {
  let hash = 0x811c9dc5;
  for (const char of `${owner}/${name}`.toLowerCase()) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  }
  return hash >>> 0;
}
