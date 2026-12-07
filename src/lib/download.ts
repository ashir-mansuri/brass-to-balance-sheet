// Browser download & clipboard helpers.
// On GitHub Pages / a local file a normal Blob download is used. When the page
// is opened inside a host that offers a `downloads` capability (e.g. a claude.ai
// artifact preview), the file is offered through that host instead.

type HostDownloads = { save(r: { filename: string; data: string }): Promise<{ status: string }> };

declare global {
  interface Window {
    /** set only when the page runs inside a host such as a claude.ai artifact preview */
    claude?: { use(name: 'downloads'): Promise<HostDownloads | null> };
  }
}

let hostPromise: Promise<HostDownloads | null> | null = null;

function hostDownloads(): Promise<HostDownloads | null> | null {
  const host = window.claude;

  if (!host?.use) return null;

  // a host that is not what we expect (use missing, failing or rejecting) ends in null: the normal Blob download
  if (!hostPromise) hostPromise = Promise.resolve().then(() => host.use('downloads')).catch(() => null);

  return hostPromise;
}

if (typeof window !== 'undefined') window.setTimeout(() => void hostDownloads(), 0);

export async function downloadText(filename: string, text: string, mime: string): Promise<boolean> {
  const viaHost = hostDownloads();

  if (viaHost) {
    const dl = await viaHost;

    if (dl) {
      try {
        await dl.save({ filename, data: text });

        return true;
      } catch {
        return false;
      }
    }
  }

  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);

    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);

    return true;
  } catch {
    return false;
  }
}
