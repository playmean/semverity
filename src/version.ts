import { readFile } from 'fs/promises';
import { SemVer } from 'semver';
import parseSemver from 'semver/functions/parse';
import { get as shvlGet } from 'shvl';

import { getFileWithOptions } from './arguments';
import { parseCommit } from './commit';
import { getCommitMessages, getLastCommitHash } from './git';

declare type VersionRaise = 'patch' | 'minor' | 'major';

function getBumpLevelWeight(level?: VersionRaise) {
    if (level === 'major') return 3;
    if (level === 'minor') return 2;
    if (level === 'patch') return 1;

    return 0;
}

function getMaxBumpLevel(left?: VersionRaise, right?: VersionRaise) {
    return getBumpLevelWeight(left) >= getBumpLevelWeight(right) ? left : right;
}

export async function getVersionFromJsonFile(filePath: string, objectPaths: string[]) {
    const fileBody = await readFile(filePath, 'utf8');

    const object = JSON.parse(fileBody);

    const foundPath = objectPaths.find(
        (objectPath) => typeof shvlGet(object, objectPath) === 'string'
    );

    if (!foundPath) return '';

    return shvlGet(object, foundPath) as string;
}

export async function makeVersionFromHistory(
    semver: SemVer,
    fromHash?: string,
    raise?: VersionRaise
) {
    semver = parseSemver(semver.version)!;

    const log = await getCommitMessages(fromHash);

    let level: VersionRaise | undefined;

    for (const message of log) {
        try {
            const commit = parseCommit(message);

            if (commit.isBreaking) {
                level = getMaxBumpLevel(level, 'major');

                continue;
            }

            if (commit.type === 'feat') {
                level = getMaxBumpLevel(level, 'minor');

                continue;
            }

            if (commit.type === 'fix') level = getMaxBumpLevel(level, 'patch');
        } catch {}
    }

    level = getMaxBumpLevel(level, raise);

    if (level) return semver.inc(level);

    return semver;
}

export function getShaFromVersion(semver: SemVer) {
    const [, hash = undefined] = semver.raw.match(/sha\.(\w+)/i) || [];

    return hash;
}

export async function getInputVersion(fromPath: string, inputVersion?: string) {
    let semver: SemVer | null;

    if (inputVersion) {
        semver = parseSemver(inputVersion);
    } else {
        const { filePath, objectPaths } = getFileWithOptions(fromPath, 'version');

        const version = await getVersionFromJsonFile(filePath, objectPaths);

        semver = parseSemver(version);
    }

    if (semver === null) {
        throw new Error('invalid semver passed');
    }

    return semver;
}

export async function bumpVersion(
    semver: SemVer,
    fromHash?: string,
    raise?: VersionRaise,
    tidy = false
) {
    const lastCommitHash = await getLastCommitHash().catch(() => {
        throw new Error('not enough commits to build version');
    });
    const lastSemver = await makeVersionFromHistory(semver, fromHash, raise);
    const shaPart = `sha.${lastCommitHash.substring(0, 8)}`;

    if (tidy) {
        return parseSemver(lastSemver.version)!;
    }

    return parseSemver(`${lastSemver.version}+${shaPart}`)!;
}
