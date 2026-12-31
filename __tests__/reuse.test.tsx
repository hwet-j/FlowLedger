/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock 이후에 불러오려고 require 를 쓴다 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { reuseTables } from '../src/lib/reuse';

let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));

test('내용이 그대로인 표는 이전 배열을 쓰고, 바뀐 표만 새 배열이 된다', () => {
  const prev = { a: [{ id: '1', n: 1 }], b: [{ id: 'x', n: null }], c: [] as object[] };
  const next = { a: [{ id: '1', n: 1 }], b: [{ id: 'x', n: 0 }], c: [{ id: 'new' }] };
  const r = reuseTables(prev as object, next) as typeof next;
  expect(r.a).toBe(prev.a);
  expect(r.b).toBe(next.b); // null 과 0 은 다르다
  expect(r.c).toBe(next.c);
  expect(r).toEqual(next);
});

test('보이지 않는 동안에는 마지막 값을 쓰고, 다시 보이면 바로 최신 값이 된다', async () => {
  const { useWhileFocused } = require('../src/components/useWhileFocused');
  const seen: number[] = [];
  const Probe = ({ v }: { v: { n: number } }) => { seen.push(useWhileFocused(v).n); return null; };
  const show = async (focused: boolean, n: number) => { mockFocused = focused; const el = <Probe v={{ n }} />; await act(async () => { if (root) root.update(el); else root = renderer.create(el); }); return seen[seen.length - 1]; };
  let root: renderer.ReactTestRenderer | null = null;
  expect(await show(true, 1)).toBe(1);
  expect(await show(false, 2)).toBe(1);
  expect(await show(false, 3)).toBe(1);
  expect(await show(true, 3)).toBe(3);
  expect(await show(true, 4)).toBe(4);
});
