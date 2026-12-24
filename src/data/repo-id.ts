export interface RepoId {
  owner: string;
  name: string;
}

/** 用户名或组织名。 */
export function parseUser(input: string | null | undefined): string | null {
  const user = input?.trim() ?? '';
  return /^[A-Za-z0-9-]+$/.test(user) ? user : null;
}

/** 解析 "owner/repo"。只接受 GitHub 允许的字符，避免拼出别的接口路径。 */
export function parseRepoId(input: string | null | undefined): RepoId | null {
  const match = /^([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)$/.exec(input?.trim() ?? '');
  if (!match) return null;
  const [, owner = '', name = ''] = match;
  return name === '.' || name === '..' ? null : { owner, name };
}
