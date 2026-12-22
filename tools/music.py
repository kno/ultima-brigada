"""Build looping music tracks from AI-generated audio (assets/raw/audio/, not committed).

For each track in tools/music_map.json the intro is kept, and the loop region
[loopStart, loopEnd] gets its tail crossfaded into its head, so the game can loop it
seamlessly with AudioBufferSourceNode.loopStart. Output: assets/music/<name>.mp3 + manifest.
Usage: python3 tools/music.py
"""
import json
import os
import subprocess
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'assets', 'raw', 'audio')
OUT = os.path.join(ROOT, 'assets', 'music')


def build(name, spec):
    """final = src[0 : a+d] + (src[a+d : b] whose last d seconds are crossfaded with src[a : a+d])."""
    a, b, d = spec['loopStart'], spec['loopEnd'], spec['xfade']
    src = os.path.join(RAW, spec['src'])
    dst = os.path.join(OUT, f'{name}.mp3')
    graph = (
        f'[0:a]atrim=0:{a + d},asetpts=N/SR/TB[intro];'
        f'[0:a]atrim={a + d}:{b},asetpts=N/SR/TB[body];'
        f'[0:a]atrim={a}:{a + d},asetpts=N/SR/TB[head];'
        f'[body][head]acrossfade=d={d}:c1=tri:c2=tri[loop];'
        '[intro][loop]concat=n=2:v=0:a=1[out]'
    )
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', src, '-filter_complex', graph, '-map', '[out]',
           '-ac', '2', '-ar', '44100', '-b:a', '128k', dst]
    if subprocess.run(cmd, check=False).returncode != 0:  # noqa: S603
        return None
    return {'file': f'{name}.mp3', 'loopStart': round(a + d, 4), 'gain': spec['gain']}


def main():
    try:
        with open(os.path.join(ROOT, 'tools', 'music_map.json'), encoding='utf8') as f:
            mapping = {k: v for k, v in json.load(f).items() if not k.startswith('_')}
        os.makedirs(OUT, exist_ok=True)
    except (OSError, ValueError) as exc:
        sys.exit(f'Cannot read tools/music_map.json: {exc}')
    manifest = {}
    for name, spec in mapping.items():
        track = build(name, spec)
        print('ok' if track else 'FAIL', name)
        if track:
            manifest[name] = track
    try:
        with open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf8') as f:
            json.dump(manifest, f, indent=1)
    except OSError as exc:
        sys.exit(f'Cannot write the music manifest: {exc}')


if __name__ == '__main__':
    main()
