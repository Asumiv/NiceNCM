import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MAX_COMMITS = 50;

function runGit(args) {
  try {
    const out = execFileSync(
      'git',
      ['-c', 'core.quotepath=false', '-c', 'i18n.logOutputEncoding=utf-8', ...args],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    return { ok: true, stdout: out.replace(/\r\n/g, '\n').trim() };
  } catch {
    return { ok: false, stdout: '' };
  }
}

function getGitLines(args) {
  const res = runGit(args);
  if (!res.ok || !res.stdout) return [];
  return res.stdout.split('\n').filter(Boolean);
}

function formatBeijingTime(date = new Date()) {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const pad = n => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ` +
    `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())} UTC+8`;
}

function collectRangeCommits(rangeSpec) {
  let lines = getGitLines([
    'log',
    '--no-merges',
    `--max-count=${MAX_COMMITS}`,
    '--pretty=format:- %s (`%h`)',
    rangeSpec
  ]);
  let countArgs = ['rev-list', '--no-merges', '--count', rangeSpec];
  if (lines.length === 0) {
    lines = getGitLines([
      'log',
      `--max-count=${MAX_COMMITS}`,
      '--pretty=format:- %s (`%h`)',
      rangeSpec
    ]);
    countArgs = ['rev-list', '--count', rangeSpec];
  }
  const totalRes = runGit(countArgs);
  const total = totalRes.ok && /^\d+$/.test(totalRes.stdout) ? Number(totalRes.stdout) : lines.length;
  return { lines, total };
}

function main() {
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  const serverUrl = (process.env.GITHUB_SERVER_URL || 'https://github.com').replace(/\/+$/, '');
  const repository = process.env.GITHUB_REPOSITORY || 'Asumiv/NiceNCM';
  const repoUrl = `${serverUrl}/${repository}`;
  const runId = (process.env.GITHUB_RUN_ID || '').trim();
  const runUrl = runId ? `${repoUrl}/actions/runs/${runId}` : `${repoUrl}/actions`;
  const headSha = (process.env.GITHUB_SHA || runGit(['rev-parse', 'HEAD']).stdout).trim();
  if (!headSha) {
    throw new Error('Unable to resolve target commit SHA.');
  }
  const shortSha = (process.env.SHORT_SHA || headSha.slice(0, 7)).trim();
  const prevSha = (process.env.PREVIOUS_SHA || '').trim();
  const refName = (process.env.GITHUB_REF_NAME || 'main').trim();
  const baseVersion = (process.env.BASE_VERSION || pkg.version || '').trim();
  const buildTime = (process.env.BUILD_TIME || formatBeijingTime()).trim();
  const eventName = (process.env.EVENT_NAME || 'schedule').trim();
  const checksumsPath = path.resolve(process.env.CHECKSUMS_PATH || 'build/SHA256SUMS.txt');
  const outputPath = path.resolve(process.env.OUTPUT_PATH || 'build/nightly-notes.md');

  const triggerLabel = eventName === 'schedule'
    ? '每日定时构建（schedule）'
    : `手动触发（${eventName}）`;

  const hasValidPrev = Boolean(
    prevSha &&
    prevSha !== headSha &&
    runGit(['cat-file', '-e', `${prevSha}^{commit}`]).ok &&
    runGit(['merge-base', '--is-ancestor', prevSha, headSha]).ok
  );

  let changesHeading = '### 最近提交';
  let commitLines = [];
  let compareLine = '';

  if (hasValidPrev) {
    const prevShort = prevSha.slice(0, 7);
    const { lines, total } = collectRangeCommits(`${prevSha}..${headSha}`);
    changesHeading = `### 自上次 Nightly（\`${prevShort}\`）以来的变更`;
    commitLines = lines;
    compareLine = `[查看完整对比（\`${prevShort}...${shortSha}\`）](${repoUrl}/compare/${prevSha}...${headSha})`;
    if (total > MAX_COMMITS) {
      commitLines.push(`- ……共 ${total} 个提交，仅展示最近 ${MAX_COMMITS} 条，完整记录请查看下方对比链接。`);
    }
  } else {
    const stableRes = runGit(['describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*.[0-9]*.[0-9]*']);
    const latestStable = stableRes.ok ? stableRes.stdout : '';
    const stableCommit = latestStable ? runGit(['rev-parse', `${latestStable}^{commit}`]).stdout : '';
    if (latestStable && stableCommit && stableCommit !== headSha) {
      const { lines, total } = collectRangeCommits(`${latestStable}..${headSha}`);
      changesHeading = `### 自正式版 ${latestStable} 以来的变更`;
      commitLines = lines;
      compareLine = `[查看自 ${latestStable} 以来的完整对比](${repoUrl}/compare/${latestStable}...${headSha})`;
      if (total > MAX_COMMITS) {
        commitLines.push(`- ……共 ${total} 个提交，仅展示最近 ${MAX_COMMITS} 条，完整记录请查看下方对比链接。`);
      }
    } else {
      commitLines = getGitLines(['log', '--no-merges', '-n', '20', '--pretty=format:- %s (`%h`)', headSha]);
    }
  }

  const checksums = fs.readFileSync(checksumsPath, 'utf8').replace(/\r\n/g, '\n').trim();

  const bodyLines = [
    '> [!WARNING]',
    '> 本版本是基于 `main` 分支自动构建的 **每日 CI 预发布版本（Nightly）**，用于抢先体验最新改动；如需稳定版本，请下载标记为 `Latest` 的正式 Release。本预发布版本不会触发正式版客户端的应用内更新提示。',
    '',
    '### 构建信息',
    '',
    `- **基准版本**：\`v${baseVersion}\``,
    `- **构建时间**：${buildTime}`,
    `- **目标提交**：[\`${shortSha}\`](${repoUrl}/commit/${headSha})（分支：\`${refName}\`）`,
    `- **触发方式**：${triggerLabel}`,
    `- **构建日志**：${runId ? `[GitHub Actions Run #${runId}](${runUrl})` : `[GitHub Actions](${runUrl})`}`,
    ''
  ];

  if (prevSha && prevSha === headSha) {
    bodyLines.push(`> 本次为针对提交 \`${shortSha}\` 的手动重新构建。`, '');
  }

  if (commitLines.length > 0) {
    bodyLines.push(changesHeading, '', ...commitLines);
    if (compareLine) {
      bodyLines.push('', compareLine);
    }
    bodyLines.push('');
  }

  bodyLines.push(
    '### 附件说明',
    '',
    '- `NiceNCM-Nightly-Installer.exe`：Windows x64 安装器（内嵌最新构建的 `msimg32.dll`）',
    '- `msimg32.dll`：独立代理 DLL，适合手动替换测试',
    '- `SHA256SUMS.txt`：上述文件的 SHA-256 校验值',
    '',
    '### 校验和（SHA-256）',
    '',
    '```text',
    checksums,
    '```',
    ''
  );

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, bodyLines.join('\n'), 'utf8');
}

main();
