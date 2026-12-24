import { expectTypeOf, it } from 'vitest';
import type * as source from '../../src';
import type { RepoSnapshot } from '../../src/data/types';
import type * as published from '../../types';

// npm 包的类型声明是手写的，这里让 pnpm typecheck 盯着它和源码一致。
it('npm 包的类型声明和源码一致', () => {
  expectTypeOf<keyof typeof published>().toEqualTypeOf<keyof typeof source>();
  expectTypeOf<source.RepoCardElement>().toExtend<published.RepoCardElement>();
  expectTypeOf<source.RepoDeckElement>().toExtend<published.RepoDeckElement>();
  expectTypeOf<published.RepoSnapshot>().toEqualTypeOf<RepoSnapshot>();
});
