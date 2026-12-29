import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { softenShadows } from '../src/soften.js';

test('shadow edges are blurred with more samples than three.js takes by itself', () => {
  const chunks = { ...THREE.ShaderChunk };
  assert.ok(chunks.shadowmap_pars_fragment.includes('vogelDiskSample( 4, 5, phi )'), 'three.js has changed its shadow code');
  assert.equal(softenShadows(chunks), true);
  const code = chunks.shadowmap_pars_fragment;
  assert.ok(!code.includes('vogelDiskSample( 4, 5, phi )'));
  assert.match(code, /for \( int i = 0; i < 8; i \+\+ \)/);
  assert.match(code, /shadow \/= 8\.0;/);
  assert.equal(softenShadows(chunks), true);
  assert.equal(chunks.shadowmap_pars_fragment, code, 'patched twice');
});

test('if three.js changes its shadow code the game keeps the ordinary shadows', () => {
  const chunks = { shadowmap_pars_fragment: 'something else entirely' };
  assert.equal(softenShadows(chunks), false);
  assert.equal(chunks.shadowmap_pars_fragment, 'something else entirely');
});
