"""Build game sound effects from the Kenney CC0 packs (assets/raw/audio/, not committed).

Each game sound maps to a pool of samples (tools/sfx_map.json). Every sample is trimmed of
leading silence, cut to a max length with a short fade-out, peak-normalized and encoded as
mono MP3 (decodable by every browser, Safari included) into assets/sfx/, plus a manifest.
Usage: python3 tools/sfx.py
"""
import glob
import json
import os
import subprocess
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'assets', 'raw', 'audio')
OUT = os.path.join(ROOT, 'assets', 'sfx')


def encode(src, dst, max_len):
    fade = min(0.08, max_len / 3)
    chain = (
        'silenceremove=start_periods=1:start_threshold=-50dB,'
        f'atrim=0:{max_len},afade=t=out:st={max_len - fade}:d={fade},'
        'dynaudnorm=p=0.9:m=4'
    )
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', chain, '-ac', '1', '-ar', '44100', '-b:a', '96k', dst]
    return subprocess.run(cmd, check=False).returncode == 0  # noqa: S603


def main():
    try:
        with open(os.path.join(ROOT, 'tools', 'sfx_map.json'), encoding='utf8') as f:
            mapping = {k: v for k, v in json.load(f).items() if not k.startswith('_')}
        os.makedirs(OUT, exist_ok=True)
    except (OSError, ValueError) as exc:
        sys.exit(f'Cannot read tools/sfx_map.json: {exc}')
    manifest = {}
    for name, spec in mapping.items():
        files = sorted(glob.glob(os.path.join(RAW, spec['src'])))
        if not files:
            print('MISSING', name, spec['src'])
            continue
        out = []
        for i, src in enumerate(files):
            dst_name = f'{name}_{i}.mp3'
            if encode(src, os.path.join(OUT, dst_name), spec['max']):
                out.append(dst_name)
        manifest[name] = {'files': out, 'gain': spec['gain']}
        print('ok', name, len(out))
    try:
        with open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf8') as f:
            json.dump(manifest, f, indent=1)
    except OSError as exc:
        sys.exit(f'Cannot write the sound manifest: {exc}')
    print('manifest', len(manifest))


if __name__ == '__main__':
    main()
