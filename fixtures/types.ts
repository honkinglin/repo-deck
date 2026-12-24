/** 模拟接口的原始返回。故意用 unknown：清洗逻辑（M1）要自己校验。 */
export interface Fixture {
  id: string;
  label: string;
  /** "owner/repo" */
  repo: string;
  response: {
    status: number;
    headers?: Record<string, string>;
    body: unknown;
  };
}
