import { Group, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { collectUserData } from './collectUserData';

describe('collectUserData', () => {
  it('returns each object with userData under its name', () => {
    const root = new Group();
    const roof = new Mesh();
    const wall = new Mesh();

    roof.name = 'roof';
    roof.userData = { height: 12 };
    wall.name = 'wall';
    wall.userData = { height: 8 };
    root.add(roof, wall);

    expect(collectUserData(root)).toEqual([
      { name: 'roof', userData: { height: 12 } },
      { name: 'wall', userData: { height: 8 } },
    ]);
  });

  it('falls back to the uuid for an unnamed object', () => {
    const root = new Group();
    const mesh = new Mesh();

    mesh.userData = { height: 12 };
    root.add(mesh);

    expect(collectUserData(root)).toEqual([{ name: mesh.uuid, userData: { height: 12 } }]);
  });

  it('falls back to the uuid when the name is already taken', () => {
    const root = new Group();
    const first = new Mesh();
    const second = new Mesh();

    first.name = 'roof';
    first.userData = { height: 12 };
    second.name = 'roof';
    second.userData = { height: 8 };
    root.add(first, second);

    expect(collectUserData(root)).toEqual([
      { name: 'roof', userData: { height: 12 } },
      { name: second.uuid, userData: { height: 8 } },
    ]);
  });

  it('skips objects without userData and repeats of the same userData', () => {
    const root = new Group();
    const first = new Mesh();
    const repeat = new Mesh();
    const empty = new Mesh();

    first.name = 'first';
    first.userData = { kind: 'building' };
    repeat.name = 'repeat';
    repeat.userData = { kind: 'building' };
    empty.name = 'empty';
    root.add(first, repeat, empty);

    expect(collectUserData(root)).toEqual([{ name: 'first', userData: { kind: 'building' } }]);
  });
});
