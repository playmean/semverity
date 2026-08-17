import detectIndent from 'detect-indent';
import { readFile, writeFile } from 'fs/promises';
import { SemVer } from 'semver';
import { set as shvlSet } from 'shvl';

import { AppArguments, getFileWithOptions } from '@/arguments';
import { commitChanges } from '@/git';
import { checkFileAccessible, parseJsonOrNull } from '@/helpers';
import { bumpVersion, getInputVersion, getShaFromVersion } from '@/version';

export async function commandPatch(args: AppArguments) {
    const semver = await getInputVersion(args.from, args.semver);
    const hash = getShaFromVersion(semver);
    const newVersion = await bumpVersion(semver, hash, args.raise, args.tidy);

    const outputfiles = args.files.map((outputFile) =>
        getFileWithOptions(outputFile, 'version')
    );

    let patchedCount = 0;

    for (const { filePath, objectPaths } of outputfiles) {
        const fileAccessible = await checkFileAccessible(filePath);

        if (!fileAccessible) continue;

        const patchResult = await patchVersion(filePath, objectPaths, semver, newVersion);

        patchedCount += patchResult ? 1 : 0;
    }

    process.stdout.write(`${patchedCount} file(s) patched to version ${newVersion}\n`);

    if (args.commit) {
        await commitChanges(
            outputfiles.map((file) => file.filePath),
            args.commit,
            newVersion.raw
        );
    }
}

async function patchVersion(
    filePath: string,
    objectPaths: string[],
    version: SemVer,
    newVersion: SemVer
) {
    const fileBody = await readFile(filePath, 'utf8');
    const parsedBody = parseJsonOrNull(fileBody);

    let patchedBody = fileBody;

    if (objectPaths[0] === '' || parsedBody === null) {
        patchedBody = fileBody.replaceAll(version.raw, newVersion.raw);
    } else {
        const indent = detectIndent(fileBody).indent;
        const modifiedBody = objectPaths.reduce(
            (result, objectPath) => shvlSet(result, objectPath, newVersion.raw),
            parsedBody
        );

        patchedBody = JSON.stringify(modifiedBody, null, indent) + '\n';
    }

    await writeFile(filePath, patchedBody);

    return fileBody !== patchedBody;
}
