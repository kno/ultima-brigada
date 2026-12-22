"""Generate game art with Pollinations (key read from ../pollinations.txt, never committed).

Usage: python3 tools/gen.py tools/assets.json assets/raw [name-filter]
Requests run one at a time (the free tier rejects parallel calls) and retry with backoff.
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
API = 'https://gen.pollinations.ai/image/'


def read_key():
    try:
        with open(os.path.join(ROOT, '..', 'pollinations.txt'), encoding='utf8') as f:
            return f.read().split()[0]
    except (OSError, IndexError):
        sys.exit('Missing Pollinations key: put it in pollinations.txt at the repo root.')


def fetch(job, key):
    query = {'model': job['model'], 'width': job['w'], 'height': job['h'], 'seed': job['seed'], 'nologo': 'true'}
    url = API + urllib.parse.quote(job['prompt']) + '?' + urllib.parse.urlencode(query)
    if not url.startswith('https://'):
        raise ValueError('only https is allowed')
    req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + key})  # noqa: S310
    with urllib.request.urlopen(req, timeout=300) as resp:  # noqa: S310  # nosec
        return resp.read()


def main():
    jobs_path, out = sys.argv[1], sys.argv[2]
    only = sys.argv[3] if len(sys.argv) > 3 else ''
    try:
        with open(jobs_path, encoding='utf8') as f:
            jobs = json.load(f)
        os.makedirs(out, exist_ok=True)
    except (OSError, ValueError) as exc:
        sys.exit(f'Cannot read jobs or create output folder: {exc}')
    key = read_key()
    for job in jobs:
        path = os.path.join(out, job['name'] + '.png')
        if os.path.exists(path) or only not in job['name']:
            continue
        error = ''
        for wait in (0, 20, 40, 80, 120):
            time.sleep(wait)
            try:
                data = fetch(job, key)
                if data[:1] == b'{':
                    raise ValueError(data[:200].decode('utf8', 'replace'))
                with open(path, 'wb') as f:
                    f.write(data)
                print('OK', job['name'], len(data), flush=True)
                error = ''
                break
            except Exception as exc:  # network or quota error: back off and retry
                error = str(exc)[:200]
        if error:
            print('FAIL', job['name'], error, flush=True)
    print('DONE', flush=True)


if __name__ == '__main__':
    main()
