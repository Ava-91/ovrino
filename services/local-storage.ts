import * as FileSystem from 'expo-file-system/legacy';

type Validator<T> = (value: unknown) => T | null;

const directory = `${FileSystem.documentDirectory}ovrino/`;
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(operation, operation);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

function filePath(name: string): string {
  return `${directory}${name}.json`;
}

async function ensureDirectory(): Promise<void> {
  const info = await FileSystem.getInfoAsync(directory);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  }
}

async function removeIfPresent(path: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(path);
  if (info.exists) await FileSystem.deleteAsync(path, { idempotent: true });
}

async function readValidated<T>(path: string, validate: Validator<T>): Promise<T> {
  const raw = await FileSystem.readAsStringAsync(path);
  const parsed: unknown = JSON.parse(raw);
  const value = validate(parsed);
  if (value === null) throw new Error('Stored data does not match its schema.');
  return value;
}

async function quarantine(path: string): Promise<void> {
  const suffix = new Date().toISOString().replace(/[:.]/g, '-');
  try {
    await FileSystem.moveAsync({ from: path, to: `${path}.corrupt-${suffix}` });
  } catch {
    // Keep the original file in place if the platform cannot rename it.
  }
}

async function readUnlocked<T>(name: string, fallback: T, validate: Validator<T>): Promise<T> {
  await ensureDirectory();
  const path = filePath(name);
  const backup = `${path}.bak`;
  const primaryInfo = await FileSystem.getInfoAsync(path);

  if (primaryInfo.exists) {
    try {
      return await readValidated(path, validate);
    } catch (error) {
      if (error instanceof SyntaxError || (error instanceof Error && error.message === 'Stored data does not match its schema.')) {
        await quarantine(path);
      } else {
        throw error;
      }
    }
  }

  const backupInfo = await FileSystem.getInfoAsync(backup);
  if (!backupInfo.exists) return fallback;

  try {
    const recovered = await readValidated(backup, validate);
    const currentInfo = await FileSystem.getInfoAsync(path);
    if (!currentInfo.exists) {
      await FileSystem.copyAsync({ from: backup, to: path });
    }
    return recovered;
  } catch (error) {
    if (error instanceof SyntaxError || (error instanceof Error && error.message === 'Stored data does not match its schema.')) {
      return fallback;
    }
    throw error;
  }
}

async function writeUnlocked<T>(name: string, value: T): Promise<void> {
  await ensureDirectory();
  const path = filePath(name);
  const temporary = `${path}.tmp`;
  const backup = `${path}.bak`;
  await removeIfPresent(temporary);
  await FileSystem.writeAsStringAsync(temporary, JSON.stringify(value));

  const currentInfo = await FileSystem.getInfoAsync(path);
  if (currentInfo.exists) {
    await removeIfPresent(backup);
    await FileSystem.moveAsync({ from: path, to: backup });
  }

  try {
    await FileSystem.moveAsync({ from: temporary, to: path });
  } catch (error) {
    const backupInfo = await FileSystem.getInfoAsync(backup);
    const destinationInfo = await FileSystem.getInfoAsync(path);
    if (backupInfo.exists && !destinationInfo.exists) {
      await FileSystem.moveAsync({ from: backup, to: path });
    }
    throw error;
  }
}

export async function readJsonFile<T>(
  name: string,
  fallback: T,
  validate: Validator<T>,
): Promise<T> {
  await writeQueue;
  return readUnlocked(name, fallback, validate);
}

export function writeJsonFile<T>(name: string, value: T): Promise<void> {
  return enqueue(() => writeUnlocked(name, value));
}

export function updateJsonFile<T>(
  name: string,
  fallback: T,
  validate: Validator<T>,
  update: (current: T) => T,
): Promise<T> {
  return enqueue(async () => {
    const current = await readUnlocked(name, fallback, validate);
    const next = update(current);
    await writeUnlocked(name, next);
    return next;
  });
}
