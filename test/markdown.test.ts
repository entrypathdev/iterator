import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esc, inline } from '../src/runtime/markdown.ts';

test('bold, italic and code', () => {
  assert.equal(inline('Click **Awaiting dispatch**.'), 'Click <b>Awaiting dispatch</b>.');
  assert.equal(inline('Gains `?status=awaiting-dispatch`.'), 'Gains <code>?status=awaiting-dispatch</code>.');
  assert.equal(inline('It *should* work'), 'It <em>should</em> work');
});

test('HTML in step text is shown, never run', () => {
  assert.equal(inline('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(inline('**<b>hi</b>**'), '<b>&lt;b&gt;hi&lt;/b&gt;</b>');
  assert.equal(esc(`"'&`), '&quot;&#39;&amp;');
});

test('code spans stay literal', () => {
  assert.equal(inline('`**not bold**` and `<b>`'), '<code>**not bold**</code> and <code>&lt;b&gt;</code>');
});

test('stray asterisks are left alone', () => {
  assert.equal(inline('2 * 3 * 4'), '2 * 3 * 4');
  assert.equal(inline('a**b'), 'a**b');
});
