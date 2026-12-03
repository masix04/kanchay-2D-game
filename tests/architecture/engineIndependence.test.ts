import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Guards the 3D-portability boundary: gameplay rules, config and pure input
 * logic must never depend on the rendering engine (Phaser) or the physics
 * engine (Matter.js). Only adapters may import them.
 */
const SRC = fileURLToPath(new URL('../../src', import.meta.url));

const filesIn = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesIn(full) : full.endsWith('.ts') ? [full] : [];
  });

const importsOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);

const violations = (files: string[], forbidden: RegExp): string[] =>
  files.flatMap((f) =>
    importsOf(f)
      .filter((spec) => forbidden.test(spec))
      .map((spec) => `${relative(SRC, f)} imports "${spec}"`),
  );

describe('engine independence', () => {
  it('core/ and config/ import neither Phaser nor Matter.js nor the presentation layer', () => {
    const files = [...filesIn(join(SRC, 'core')), ...filesIn(join(SRC, 'config'))];
    expect(files.length).toBeGreaterThan(0);
    expect(violations(files, /^phaser|^matter-js|presentation\//)).toEqual([]);
  });

  it('simulation/ never imports Phaser (only the Matter adapter may import Matter.js)', () => {
    const files = filesIn(join(SRC, 'simulation'));
    expect(violations(files, /^phaser|presentation\//)).toEqual([]);
    const matterUsers = files.filter((f) => importsOf(f).includes('matter-js'));
    expect(matterUsers.map((f) => relative(SRC, f))).toEqual([join('simulation', 'MatterPhysicsWorld.ts')]);
  });

  it('gesture logic (AimModel, StrikerControl) is engine-free', () => {
    const files = ['AimModel.ts', 'StrikerControl.ts'].map((f) => join(SRC, 'input', f));
    expect(violations(files, /^phaser|^matter-js|presentation\//)).toEqual([]);
  });

  it('the computer player uses no engine and no screen code, so a 3D build can reuse it', () => {
    const files = filesIn(join(SRC, 'ai'));
    expect(files.length).toBeGreaterThan(0);
    expect(violations(files, /^phaser|^matter-js|presentation\/|ui\/|MatterPhysicsWorld/)).toEqual([]);
  });

  it('procedural art painters use plain Canvas 2D only (no Phaser), so any renderer can reuse them', () => {
    const files = filesIn(join(SRC, 'presentation', 'art'));
    expect(files.length).toBeGreaterThan(0);
    expect(violations(files, /^phaser|^matter-js/)).toEqual([]);
  });

  it('the HTML UI never imports Phaser or Matter.js (it talks to the game only through GameUiPort)', () => {
    const files = filesIn(join(SRC, 'ui'));
    expect(files.length).toBeGreaterThan(0);
    expect(violations(files, /^phaser|^matter-js|scenes\/|simulation\//)).toEqual([]);
  });

  it('audio uses plain Web Audio only (no Phaser, no game layers), so a 3D build can reuse it', () => {
    const files = filesIn(join(SRC, 'audio'));
    expect(files.length).toBeGreaterThan(0);
    expect(violations(files, /^phaser|^matter-js|presentation\/|simulation\/|ui\//)).toEqual([]);
  });

  it('core/ never reaches into simulation/ or input/', () => {
    expect(violations(filesIn(join(SRC, 'core')), /simulation\/|input\//)).toEqual([]);
  });
});
