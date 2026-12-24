import { describe, expect, it } from 'vitest';
import { zh } from '../../site/i18n';
import html from '../../site/index.html?raw';
import { embedCode, parseTarget, readState, writeState } from '../../site/state';

describe('输入解析', () => {
  it('识别仓库、用户名和 GitHub 网址', () => {
    const card = { kind: 'card', target: 'vitejs/vite' };
    for (const input of ['vitejs/vite', ' vitejs/vite/ ', 'https://github.com/vitejs/vite', 'github.com/vitejs/vite/tree/main?x=1', 'https://github.com/vitejs/vite.git']) {
      expect(parseTarget(input)).toEqual(card);
    }
    for (const input of ['vitejs', '@vitejs', 'https://github.com/vitejs/']) {
      expect(parseTarget(input)).toEqual({ kind: 'deck', target: 'vitejs' });
    }
    for (const input of ['', 'a b', '../x', 'https://example.com/a/b', '"><script>']) expect(parseTarget(input)).toBeNull();
  });
});

describe('URL 状态', () => {
  it('写出再读回保持不变', () => {
    for (const search of ['?q=vitejs/vite&theme=pixel&mode=2d', '?q=vitejs&theme=relic&sort=name&limit=5&snapshot=1', '?q=a/b&layout=tall', '?q=a/b&lang=zh', '']) {
      expect(writeState(readState(search))).toBe(search);
    }
  });

  it('不认识的值退回默认', () => {
    expect(readState('?q=%22%3E&theme=x&mode=y&limit=-3&sort=z&lang=fr')).toEqual({
      lang: 'en', kind: 'card', target: '', theme: 'holo', wide: true, mode: 'auto', sort: 'stars', limit: 12, snapshot: false,
    });
  });
});

describe('嵌入代码', () => {
  it('单卡和展示墙', () => {
    expect(embedCode(readState('?q=a/b&theme=relic&layout=tall'), 'https://x.dev/repo-card.js')).toBe(
      '<script type="module" src="https://x.dev/repo-card.js"></script>\n<repo-card repo="a/b" theme="relic" layout="tall"></repo-card>',
    );
    expect(embedCode(readState('?q=a&limit=6&snapshot=1'), 'u')).toContain(
      '<repo-deck user="a" theme="holo" limit="6" data-src="./deck.json"></repo-deck>',
    );
  });

  it('单卡和展示墙都默认横版，竖版才写出来', () => {
    expect(writeState(readState('?q=a/b&layout=wide'))).toBe('?q=a/b');
    expect(embedCode(readState('?q=a/b'), 'u')).toContain('<repo-card repo="a/b" theme="holo"></repo-card>');
    expect(embedCode(readState('?q=a'), 'u')).not.toContain('layout');
    expect(embedCode(readState('?q=a&layout=tall'), 'u')).toContain('<repo-deck user="a" theme="holo" layout="tall"></repo-deck>');
    expect(writeState(readState('?q=a&layout=tall'))).toBe('?q=a&layout=tall');
  });
});

describe('中文文案', () => {
  it('和页面上的标记一一对应', () => {
    const keys = [...html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)].map((m) => m[1]!);
    expect(keys.sort()).toEqual(Object.keys(zh).sort());
  });
});
