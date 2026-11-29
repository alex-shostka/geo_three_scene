import type { Object3D } from 'three';

export interface UserDataEntry {
  name: string;
  userData: Record<string, unknown>;
}

export function collectUserData(root: Object3D): UserDataEntry[] {
  const seen = new Set<string>();
  const usedNames = new Set<string>();
  const result: UserDataEntry[] = [];

  root.traverse((object) => {
    if (!Object.keys(object.userData).length) {
      return;
    }

    const dedupeKey = JSON.stringify(object.userData);

    if (seen.has(dedupeKey)) {
      return;
    }

    const name = object.name && !usedNames.has(object.name) ? object.name : object.uuid;

    seen.add(dedupeKey);
    usedNames.add(name);
    result.push({ name, userData: object.userData });
  });

  return result;
}
